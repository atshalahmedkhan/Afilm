/**
 * Afim – content script for ChatGPT and Claude
 * Scrapes chat messages, watches for DOM changes (debounced), and syncs with the extension.
 *
 * If selectors break after a site redesign:
 * - Open DevTools (F12) → Elements (Inspector).
 * - Click the picker tool and select a single user message bubble, then an assistant bubble.
 * - In the DOM tree, look for stable attributes: data-* hooks, roles, or class patterns.
 * - Update the selectors below and reload the extension (chrome://extensions → Reload).
 *
 * Claude.ai note: the UI has used both legacy testids (human-turn / ai-turn) and newer
 * hooks (user-message, div[data-test-render-count], .font-claude-response). This file
 * tries several strategies in order.
 */

const DEBOUNCE_MS = 2000;

let debounceTimer = null;
let lastSerialized = '';
/** After extension Reload, old content scripts lose chrome.runtime — stop observer noise. */
let tornDown = false;
let domObserver = null;

function extensionContextAlive() {
  try {
    return Boolean(chrome.runtime && chrome.runtime.id);
  } catch {
    return false;
  }
}

function shutdownAfterInvalidation() {
  if (tornDown) return;
  tornDown = true;
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (domObserver) {
    try {
      domObserver.disconnect();
    } catch (_) {}
    domObserver = null;
  }
  console.log(
    '[Afim content] Extension was reloaded; this tab is using a stale script. Refresh the page (F5) to reconnect Afim.'
  );
}

function detectPlatform() {
  const host = window.location.hostname || '';
  if (host.includes('claude.ai') || host.includes('claude.com')) return 'claude';
  if (host.includes('chatgpt.com')) return 'chatgpt';
  return 'unknown';
}

/**
 * Read all messages from ChatGPT DOM.
 * Selector: elements with [data-message-author-role] — role is "user" | "assistant" | etc.
 */
function scrapeChatGptMessages() {
  const nodes = document.querySelectorAll('[data-message-author-role]');
  const out = [];
  nodes.forEach((el) => {
    const role = el.getAttribute('data-message-author-role') || 'unknown';
    const text = (el.innerText || '').trim();
    if (!text) return;
    out.push({ role, text });
  });
  console.log('[Afim content] ChatGPT scrape:', out.length, 'messages');
  return out;
}

function sortTaggedByDocumentOrder(tagged) {
  tagged.sort((a, b) => {
    if (a.el === b.el) return 0;
    const pos = a.el.compareDocumentPosition(b.el);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
    return 0;
  });
}

function taggedToMessages(tagged) {
  sortTaggedByDocumentOrder(tagged);
  const out = [];
  const seen = new Set();
  tagged.forEach(({ el, role }) => {
    if (seen.has(el)) return;
    seen.add(el);
    const text = (el.innerText || '').trim();
    if (!text) return;
    out.push({ role, text });
  });
  return out;
}

function claudeTextFromAssistantTurn(turn) {
  const testIdAsst = turn.querySelector('[data-testid="assistant-message"]');
  if (testIdAsst) {
    const t = (testIdAsst.innerText || '').trim();
    if (t) return t;
  }
  const parts = turn.querySelectorAll('.font-claude-response');
  if (parts.length) {
    return [...parts]
      .map((p) => (p.innerText || '').trim())
      .filter(Boolean)
      .join('\n\n');
  }
  return '';
}

/**
 * Append one Claude "turn" container (user bubble or assistant block) to `out`.
 */
function pushClaudeTurnMessages(turn, out) {
  const userEl = turn.querySelector('[data-testid="user-message"]');
  if (userEl) {
    const text = (userEl.innerText || '').trim();
    if (text) out.push({ role: 'human', text });
    return;
  }
  const text = claudeTextFromAssistantTurn(turn);
  if (text) out.push({ role: 'assistant', text });
}

function scrapeClaudeFromRenderCountTurns() {
  const out = [];
  document.querySelectorAll('div[data-test-render-count]').forEach((turn) => {
    pushClaudeTurnMessages(turn, out);
  });
  return out;
}

function scrapeClaudeFromMessageGroups() {
  const out = [];
  document.querySelectorAll('.group.relative').forEach((g) => {
    pushClaudeTurnMessages(g, out);
  });
  return out;
}

/**
 * Legacy Claude testids (older builds).
 */
function scrapeClaudeLegacyTurnTestIds() {
  const humanNodes = Array.from(document.querySelectorAll('[data-testid="human-turn"]'));
  const aiNodes = Array.from(document.querySelectorAll('[data-testid="ai-turn"]'));
  if (!humanNodes.length && !aiNodes.length) return [];
  const tagged = [
    ...humanNodes.map((el) => ({ el, role: 'human' })),
    ...aiNodes.map((el) => ({ el, role: 'assistant' })),
  ];
  return taggedToMessages(tagged);
}

/**
 * Flat fallback: every user-message node + nearest assistant container per .font-claude-response.
 */
function scrapeClaudeFlatFallback() {
  const userNodes = Array.from(document.querySelectorAll('[data-testid="user-message"]'));
  const assistantRoots = new Set();
  document.querySelectorAll('.font-claude-response').forEach((el) => {
    const root =
      el.closest('div[data-test-render-count]') ||
      el.closest('.group.relative') ||
      el.closest('[role="article"]') ||
      el;
    assistantRoots.add(root);
  });
  const tagged = [
    ...userNodes.map((el) => ({ el, role: 'human' })),
    ...[...assistantRoots].map((el) => ({ el, role: 'assistant' })),
  ];
  return taggedToMessages(tagged);
}

function scrapeClaudeMessages() {
  let out = scrapeClaudeLegacyTurnTestIds();
  if (out.length) {
    console.log('[Afim content] Claude scrape (human-turn / ai-turn):', out.length);
    return out;
  }

  out = scrapeClaudeFromRenderCountTurns();
  if (out.length) {
    console.log('[Afim content] Claude scrape (data-test-render-count):', out.length);
    return out;
  }

  out = scrapeClaudeFromMessageGroups();
  if (out.length) {
    console.log('[Afim content] Claude scrape (.group.relative):', out.length);
    return out;
  }

  out = scrapeClaudeFlatFallback();
  if (out.length) {
    console.log('[Afim content] Claude scrape (flat user-message + font-claude-response):', out.length);
    return out;
  }

  console.warn(
    '[Afim content] Claude scrape: 0 messages. Open Inspector on a message bubble and update selectors in content.js.'
  );
  return [];
}

function extractMessages() {
  const platform = detectPlatform();
  if (platform === 'claude') return scrapeClaudeMessages();
  if (platform === 'chatgpt') return scrapeChatGptMessages();
  console.warn('[Afim content] Unknown platform:', platform);
  return [];
}

function serializeMessages(messages) {
  return JSON.stringify(messages.map((m) => ({ role: m.role, text: m.text })));
}

function notifyBackground(messages) {
  if (tornDown) return;
  if (!extensionContextAlive()) {
    shutdownAfterInvalidation();
    return;
  }
  const serialized = serializeMessages(messages);
  if (serialized === lastSerialized) {
    console.log('[Afim content] No message content change; skip MESSAGES_UPDATED');
    return;
  }
  lastSerialized = serialized;
  console.log('[Afim content] Sending MESSAGES_UPDATED, count:', messages.length);
  try {
    chrome.runtime.sendMessage({
      type: 'MESSAGES_UPDATED',
      payload: messages.map((m) => ({ role: m.role, text: m.text })),
      platform: detectPlatform(),
    });
  } catch (e) {
    const msg = e && e.message ? String(e.message) : String(e);
    if (/Extension context invalidated|context invalidated/i.test(msg)) {
      shutdownAfterInvalidation();
      return;
    }
    console.warn('[Afim content] sendMessage failed:', e);
  }
}

function scheduleExtractAndNotify() {
  if (tornDown) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    if (tornDown) return;
    const messages = extractMessages();
    notifyBackground(messages);
  }, DEBOUNCE_MS);
}

(function initialSync() {
  const messages = extractMessages();
  lastSerialized = serializeMessages(messages);
  console.log('[Afim content] Initial messages:', messages.length, 'hostname:', location.hostname);
})();

domObserver = new MutationObserver(() => {
  scheduleExtractAndNotify();
});

domObserver.observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true,
});

console.log('[Afim content] MutationObserver active, debounce:', DEBOUNCE_MS, 'ms, platform:', detectPlatform());

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'GET_CURRENT_MESSAGES') {
    return;
  }
  const messages = extractMessages();
  const payload = messages.map((m) => ({ role: m.role, text: m.text }));
  console.log('[Afim content] GET_CURRENT_MESSAGES →', payload.length, 'items');
  sendResponse({ messages: payload, platform: detectPlatform() });
});
