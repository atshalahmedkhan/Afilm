/**
 * Afim popup — sessions, save/scan chat, Fix a Bug (Groq agents).
 */

const saveBtn = document.getElementById('saveBtn');
const scanBtn = document.getElementById('scanBtn');
const searchInput = document.getElementById('searchInput');
const sessionList = document.getElementById('sessionList');
const emptyState = document.getElementById('emptyState');
const toastHost = document.getElementById('toastHost');
const bugDescriptionEl = document.getElementById('bugDescription');
const analyzeBtn = document.getElementById('analyzeBtn');
const agentLoading = document.getElementById('agentLoading');
const agentResults = document.getElementById('agentResults');
const settingsBtn = document.getElementById('settingsBtn');
const settingsView = document.getElementById('settingsView');
const settingsBackBtn = document.getElementById('settingsBackBtn');
const settingsWelcome = document.getElementById('settingsWelcome');
const providerInputs = document.querySelectorAll('input[name="aiProvider"]');
const apiKeyLabel = document.getElementById('apiKeyLabel');
const apiKeyInput = document.getElementById('apiKeyInput');
const apiKeyLink = document.getElementById('apiKeyLink');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
const currentApiKey = document.getElementById('currentApiKey');
const appRoot = document.querySelector('.app');

/** All sessions loaded from storage (newest first after sort). */
let allSessions = [];

/** Warn before sending very long bug/code text to Groq agents (user can still submit all of it). */
const BUG_INPUT_WARN_CHARS = 8000;
const AI_PROVIDER_STORAGE_KEY = 'ai_provider';
const AI_API_KEY_STORAGE_KEY = 'ai_api_key';
const DEFAULT_PROVIDER = 'groq';
const PROVIDER_CONFIG = {
  groq: {
    label: 'Your Groq API Key (free)',
    keyUrl: 'https://console.groq.com',
    keyText: 'Get your free key at console.groq.com',
    placeholder: 'gsk_...',
  },
  gemini: {
    label: 'Your Google Gemini API Key (free tier)',
    keyUrl: 'https://aistudio.google.com',
    keyText: 'Get your free key at aistudio.google.com',
    placeholder: 'AIza...',
  },
  openai: {
    label: 'Your OpenAI API Key',
    keyUrl: 'https://platform.openai.com',
    keyText: 'Get your key at platform.openai.com',
    placeholder: 'sk-...',
  },
};

function log(...args) {
  console.log('[Afim popup]', ...args);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Promise wrapper for chrome.runtime.sendMessage (MV3 callback style).
 */
function runtimeSendMessage(payload) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(payload, (res) => {
      if (chrome.runtime.lastError) {
        log('runtime.sendMessage error:', chrome.runtime.lastError.message);
        resolve({ success: false, error: chrome.runtime.lastError.message });
        return;
      }
      resolve(res);
    });
  });
}

/**
 * Promise wrapper for chrome.tabs.sendMessage.
 */
function tabsSendMessage(tabId, payload) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, payload, (res) => {
      if (chrome.runtime.lastError) {
        log('tabs.sendMessage error:', chrome.runtime.lastError.message);
        resolve({ __error: chrome.runtime.lastError.message });
        return;
      }
      resolve(res);
    });
  });
}

/**
 * Copy text and briefly show "Copied ✓" on the button.
 */
async function copyWithFeedback(button, text, logPrefix) {
  try {
    await navigator.clipboard.writeText(text || '');
    const prev = button.textContent;
    button.textContent = 'Copied ✓';
    button.classList.add('copied');
    log(logPrefix, (text || '').length);
    setTimeout(() => {
      button.textContent = prev;
      button.classList.remove('copied');
    }, 2000);
  } catch (e) {
    log('Clipboard error:', e);
    showToast('Could not copy to clipboard.', 'error');
  }
}

/**
 * Show a toast at the bottom; auto-dismiss after 3 seconds.
 */
function showToast(message, variant) {
  const el = document.createElement('div');
  el.className = 'toast ' + (variant === 'error' ? 'toast-error' : 'toast-success');
  el.textContent = message;
  toastHost.appendChild(el);
  log('Toast:', variant, message);
  setTimeout(() => {
    el.remove();
  }, 3000);
}

function showSettingsView(showWelcome) {
  if (!appRoot) return;
  appRoot.classList.add('settings-open');
  if (settingsWelcome) {
    settingsWelcome.classList.toggle('hidden', !showWelcome);
  }
}

function showMainView() {
  if (!appRoot) return;
  appRoot.classList.remove('settings-open');
  if (settingsWelcome) {
    settingsWelcome.classList.add('hidden');
  }
}

function maskApiKey(key) {
  if (!key || typeof key !== 'string') return 'not set';
  if (key.length <= 11) return key.slice(0, 4) + '****';
  return `${key.slice(0, 4)}****...****${key.slice(-3)}`;
}

function getSelectedProviderFromUI() {
  const checked = [...providerInputs].find((input) => input.checked);
  return checked ? checked.value : DEFAULT_PROVIDER;
}

function setProviderUI(provider) {
  const normalized = PROVIDER_CONFIG[provider] ? provider : DEFAULT_PROVIDER;
  [...providerInputs].forEach((input) => {
    input.checked = input.value === normalized;
  });
  const cfg = PROVIDER_CONFIG[normalized];
  if (apiKeyLabel) apiKeyLabel.textContent = cfg.label;
  if (apiKeyLink) {
    apiKeyLink.href = cfg.keyUrl;
    apiKeyLink.textContent = cfg.keyText;
  }
  if (apiKeyInput) apiKeyInput.placeholder = cfg.placeholder;
}

function isValidApiKey(provider, key) {
  if (!key) return false;
  if (provider === 'groq') return key.startsWith('gsk_');
  if (provider === 'gemini') return key.startsWith('AIza');
  if (provider === 'openai') return key.startsWith('sk-');
  return false;
}

async function getStoredAiSettings() {
  const stored = await chrome.storage.local.get([AI_PROVIDER_STORAGE_KEY, AI_API_KEY_STORAGE_KEY]);
  const provider = PROVIDER_CONFIG[stored[AI_PROVIDER_STORAGE_KEY]]
    ? stored[AI_PROVIDER_STORAGE_KEY]
    : DEFAULT_PROVIDER;
  const apiKey = stored[AI_API_KEY_STORAGE_KEY] || '';
  return { provider, apiKey };
}

async function refreshApiKeyDisplay() {
  if (!currentApiKey) return;
  const { provider, apiKey } = await getStoredAiSettings();
  currentApiKey.textContent = 'Current key: ' + maskApiKey(apiKey);
  setProviderUI(provider);
}

async function onSaveApiKey() {
  const provider = getSelectedProviderFromUI();
  const raw = (apiKeyInput && apiKeyInput.value ? apiKeyInput.value : '').trim();
  if (!isValidApiKey(provider, raw)) {
    showToast("That doesn't look like a valid Groq key", 'error');
    return;
  }
  await chrome.storage.local.set({
    [AI_PROVIDER_STORAGE_KEY]: provider,
    [AI_API_KEY_STORAGE_KEY]: raw,
  });
  if (apiKeyInput) {
    apiKeyInput.value = '';
  }
  await refreshApiKeyDisplay();
  showToast('API key saved!', 'success');
  showMainView();
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function previewLines(summary) {
  if (!summary) return '';
  const lines = summary.split(/\r?\n/).filter((l) => l.trim().length);
  return lines.slice(0, 2).join('\n');
}

async function loadSessionsFromStorage() {
  const all = await chrome.storage.local.get(null);
  const sessions = Object.keys(all)
    .filter((k) => k.startsWith('session_'))
    .map((k) => all[k])
    .filter((s) => s && typeof s === 'object' && s.id);

  sessions.sort((a, b) => {
    const ta = new Date(a.date || 0).getTime();
    const tb = new Date(b.date || 0).getTime();
    return tb - ta;
  });

  allSessions = sessions;
  log('Loaded sessions:', allSessions.length);
  return allSessions;
}

function applySearchFilter() {
  const q = (searchInput.value || '').trim().toLowerCase();
  sessionList.querySelectorAll('.card').forEach((card) => {
    const title = (card.dataset.title || '').toLowerCase();
    const summary = (card.dataset.summary || '').toLowerCase();
    const match = !q || title.includes(q) || summary.includes(q);
    card.classList.toggle('hidden', !match);
  });
}

function updateEmptyState() {
  const visibleCards = [...sessionList.querySelectorAll('.card')].filter(
    (c) => !c.classList.contains('hidden')
  );
  const hasAny = allSessions.length > 0;
  const showEmpty = !hasAny || (searchInput.value.trim() && visibleCards.length === 0);

  if (!hasAny) {
    emptyState.textContent =
      'No sessions saved yet. Start a coding chat and click Save.';
  } else if (searchInput.value.trim() && visibleCards.length === 0) {
    emptyState.textContent = 'No sessions match your search.';
  }

  emptyState.classList.toggle('hidden', !showEmpty);
  sessionList.classList.toggle('hidden', !hasAny);
}

function renderCard(session) {
  const li = document.createElement('li');
  li.className = 'card';
  li.dataset.title = session.title || '';
  li.dataset.summary = session.summary || '';
  li.dataset.id = session.id;

  const platform = session.platform === 'claude' ? 'claude' : 'chatgpt';
  const badgeLabel = platform === 'claude' ? 'Claude' : 'ChatGPT';
  const badgeClass = platform === 'claude' ? 'badge-claude' : 'badge-chatgpt';

  li.innerHTML = `
    <div class="card-top">
      <h3 class="card-title"></h3>
      <div class="badges">
        <span class="badge ${badgeClass}">${badgeLabel}</span>
      </div>
    </div>
    <div class="card-meta"></div>
    <div class="card-preview"></div>
    <div class="card-actions">
      <button type="button" class="btn btn-secondary btn-copy" data-action="copy">Copy</button>
      <button type="button" class="btn btn-danger" data-action="delete">Delete</button>
    </div>
  `;

  li.querySelector('.card-title').textContent = session.title || 'Untitled';
  li.querySelector('.card-meta').textContent = `${formatDate(session.date)} · ${session.messageCount || 0} messages`;
  li.querySelector('.card-preview').textContent = previewLines(session.summary);

  const copyBtn = li.querySelector('[data-action="copy"]');
  copyBtn.addEventListener('click', () => copyWithFeedback(copyBtn, session.summary || '', 'Copied summary length:'));

  const delBtn = li.querySelector('[data-action="delete"]');
  delBtn.addEventListener('click', () => onDelete(session.id));

  return li;
}

async function onDelete(id) {
  if (!id) return;
  const ok = confirm('Delete this session?');
  if (!ok) return;
  await chrome.storage.local.remove(id);
  log('Deleted:', id);
  await refreshList();
  showToast('Session deleted.', 'success');
}

async function refreshList() {
  await loadSessionsFromStorage();
  sessionList.innerHTML = '';
  allSessions.forEach((s) => sessionList.appendChild(renderCard(s)));
  applySearchFilter();
  updateEmptyState();
}

function platformFromUrl(url) {
  if (!url) return 'chatgpt';
  if (url.includes('claude.ai') || url.includes('claude.com')) return 'claude';
  return 'chatgpt';
}

function isSupportedChatUrl(url) {
  if (!url || !url.startsWith('http')) return false;
  try {
    const host = new URL(url).hostname;
    return (
      host === 'chatgpt.com' ||
      host.endsWith('.chatgpt.com') ||
      host === 'claude.ai' ||
      host.endsWith('.claude.ai') ||
      host === 'claude.com' ||
      host.endsWith('.claude.com')
    );
  } catch {
    return false;
  }
}

/**
 * Injected into arbitrary pages for Scan Current Chat (visible bubbles only).
 */
function scanVisibleMessagesInPage() {
  const host = window.location.hostname || '';
  const platform =
    host.includes('claude.ai') || host.includes('claude.com')
      ? 'claude'
      : host.includes('chatgpt.com')
      ? 'chatgpt'
      : 'unknown';

  const selectors = [
    '[data-message-author-role]',
    '[data-testid="user-message"]',
    '[data-testid="assistant-message"]',
    '[data-testid="human-turn"]',
    '[data-testid="ai-turn"]',
    '.font-claude-response',
    '[role="article"]',
    'article',
  ];

  const candidates = Array.from(document.querySelectorAll(selectors.join(',')));
  const dedupe = new Set();
  const messages = [];

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return false;
    return (
      rect.bottom >= 0 &&
      rect.right >= 0 &&
      rect.top <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.left <= (window.innerWidth || document.documentElement.clientWidth)
    );
  }

  function inferRole(el) {
    const attrRole = (el.getAttribute('data-message-author-role') || '').toLowerCase();
    if (attrRole) return attrRole;

    const testid = (el.getAttribute('data-testid') || '').toLowerCase();
    if (testid.includes('user') || testid.includes('human')) return 'human';
    if (testid.includes('assistant') || testid.includes('ai')) return 'assistant';

    const className = String(el.className || '').toLowerCase();
    if (className.includes('user')) return 'human';
    if (className.includes('assistant') || className.includes('claude-response')) return 'assistant';
    return 'unknown';
  }

  for (const el of candidates) {
    if (dedupe.has(el) || !isVisible(el)) continue;
    dedupe.add(el);
    const text = (el.innerText || '').trim();
    if (!text || text.length < 2) continue;
    messages.push({ role: inferRole(el), text });
  }

  return { platform, messages };
}

async function summarizeAndSaveMessages(messages, platform) {
  const res = await runtimeSendMessage({
    type: 'SUMMARIZE_SESSION',
    messages,
    platform,
  });
  if (!res || !res.success) {
    showToast((res && res.error) || 'Unknown error', 'error');
    return false;
  }
  log('Saved session id:', res.saved && res.saved.id);
  await refreshList();
  showToast('Session saved!', 'success');
  return true;
}

async function onSaveSession() {
  const originalLabel = saveBtn.textContent;
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    const url = tab && tab.url ? tab.url : '';

    log('Active tab:', url);

    if (!isSupportedChatUrl(url)) {
      alert("No chat found on this tab. Make sure you're on ChatGPT or Claude.");
      return;
    }

    const platform = platformFromUrl(url);
    const response = await tabsSendMessage(tab.id, { type: 'GET_CURRENT_MESSAGES' });

    if (response && response.__error) {
      const isMissingReceiver = /receiving end does not exist/i.test(String(response.__error || ''));
      if (isMissingReceiver) {
        log('Save fallback: content script missing, using executeScript scan');
        const execResult = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: scanVisibleMessagesInPage,
        });
        const payload =
          execResult && execResult[0] && execResult[0].result ? execResult[0].result : null;
        const fallbackMessages = payload && Array.isArray(payload.messages) ? payload.messages : [];
        const fallbackPlatform =
          payload && payload.platform !== 'unknown' ? payload.platform : platformFromUrl(url);

        if (fallbackMessages.length > 0) {
          log('Save fallback succeeded, messages:', fallbackMessages.length);
          await summarizeAndSaveMessages(fallbackMessages, fallbackPlatform);
          return;
        }
      }

      alert(
        'Afim could not talk to this page. Try:\n\n' +
          '1. Refresh the ChatGPT/Claude tab (F5)\n' +
          '2. On chrome://extensions, click Reload on Afim\n' +
          '3. Try Save again\n\n' +
          'Technical: ' +
          response.__error
      );
      return;
    }

    if (!response || !Array.isArray(response.messages)) {
      alert("No chat found on this tab. Make sure you're on ChatGPT or Claude.");
      return;
    }

    if (response.messages.length === 0) {
      alert(
        'No chat messages were detected on this page.\n\n' +
          'Refresh the tab, open DevTools (F12) → Console on that tab, and look for [Afim content] logs. ' +
          'If you see "0 messages", Claude or ChatGPT may have changed their HTML — update selectors in content.js.'
      );
      return;
    }

    log('Messages to summarize:', response.messages.length);
    await summarizeAndSaveMessages(response.messages, response.platform || platform);
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = originalLabel;
  }
}

async function onScanCurrentChat() {
  const originalLabel = scanBtn.textContent;
  scanBtn.disabled = true;
  scanBtn.textContent = 'Scanning...';

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    const url = tab && tab.url ? tab.url : '';

    if (!tab || !tab.id || !url || !url.startsWith('http')) {
      alert('Open a chat page in an active browser tab, then click Scan Current Chat.');
      return;
    }

    const execResult = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scanVisibleMessagesInPage,
    });

    const payload = execResult && execResult[0] && execResult[0].result ? execResult[0].result : null;
    const messages = payload && Array.isArray(payload.messages) ? payload.messages : [];
    const platform = payload && payload.platform !== 'unknown' ? payload.platform : platformFromUrl(url);

    if (!messages.length) {
      alert(
        'No visible chat messages were detected.\n\n' +
          'Scroll within the conversation so messages are visible, then click Scan Current Chat again.'
      );
      return;
    }

    log('Scan Current Chat found messages:', messages.length, 'platform:', platform);
    await summarizeAndSaveMessages(messages, platform);
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    log('Scan error:', msg);
    showToast('Scan failed: ' + msg, 'error');
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = originalLabel;
  }
}

async function runStaggeredLoadingLines() {
  agentLoading.classList.remove('hidden');
  agentLoading.innerHTML = '';
  const inner = document.createElement('div');
  inner.className = 'agent-loading-inner';
  const lineTexts = [
    '🔍 Agent A analyzing your bug...',
    '🔍 Agent B finding alternative fix...',
    '⚖️ PM Agent reviewing both solutions...',
  ];
  agentLoading.appendChild(inner);

  for (let i = 0; i < lineTexts.length; i++) {
    if (i > 0) await sleep(500);
    const p = document.createElement('p');
    p.className = 'agent-loading-line';
    p.appendChild(document.createTextNode(lineTexts[i] + ' '));
    const dots = document.createElement('span');
    dots.className = 'loading-dots';
    dots.setAttribute('aria-hidden', 'true');
    p.appendChild(dots);
    inner.appendChild(p);
    log('Loading line shown:', i + 1, '/', lineTexts.length);
  }
}

function renderAgentResults(agentA, agentB, pmAgent) {
  agentResults.innerHTML = '';

  function makeCard(extraClass, title, bodyText) {
    const card = document.createElement('div');
    card.className = 'agent-card ' + extraClass;
    const head = document.createElement('div');
    head.className = 'agent-card-head';
    const h = document.createElement('span');
    h.className = 'agent-card-title';
    h.textContent = title;
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-secondary btn-agent-copy';
    copyBtn.textContent = 'Copy';
    copyBtn.addEventListener('click', () =>
      copyWithFeedback(copyBtn, bodyText, 'Copied agent response length:')
    );
    head.appendChild(h);
    head.appendChild(copyBtn);
    const body = document.createElement('div');
    body.className = 'agent-card-body';
    body.textContent = bodyText || '';
    card.appendChild(head);
    card.appendChild(body);
    return card;
  }

  agentResults.appendChild(makeCard('agent-card-a', 'Agent A — Coder A', agentA));
  agentResults.appendChild(makeCard('agent-card-b', 'Agent B — Coder B', agentB));
  agentResults.appendChild(makeCard('agent-card-pm', 'PM — Final recommendation', pmAgent));

  agentResults.classList.remove('hidden');
  log('Agent results rendered');
}

async function onAnalyzeBug() {
  if (!bugDescriptionEl || !analyzeBtn || !agentLoading || !agentResults) {
    log('Fix-a-Bug DOM missing; skip');
    return;
  }

  const bugDescription = (bugDescriptionEl.value || '').trim();
  if (!bugDescription) {
    showToast('Please describe your bug first.', 'error');
    return;
  }

  if (bugDescription.length > BUG_INPUT_WARN_CHARS) {
    const proceed = window.confirm(
      'Your code is very long. For best results, paste only the function or file where the bug is occurring.\n\n' +
        'Click OK to analyze the full text anyway, or Cancel to go back and shorten your input.'
    );
    if (!proceed) {
      log('ANALYZE_BUG: user cancelled after long-input warning, chars:', bugDescription.length);
      return;
    }
  }

  await loadSessionsFromStorage();
  const pastSessions = allSessions.slice(0, 3);
  log('ANALYZE_BUG: past session count for context:', pastSessions.length);

  analyzeBtn.disabled = true;
  agentResults.classList.add('hidden');
  agentResults.innerHTML = '';

  const loadingTask = runStaggeredLoadingLines();
  const result = await runtimeSendMessage({
    type: 'ANALYZE_BUG',
    bugDescription,
    pastSessions,
  });

  await loadingTask;
  agentLoading.classList.add('hidden');
  agentLoading.innerHTML = '';

  analyzeBtn.disabled = false;

  if (!result || !result.success) {
    const err = (result && result.error) || 'Unknown error';
    log('ANALYZE_BUG failed:', err);
    showToast(err, 'error');
    return;
  }

  renderAgentResults(result.agentA, result.agentB, result.pmAgent);
}

saveBtn.addEventListener('click', () => {
  onSaveSession();
});

if (scanBtn) {
  scanBtn.addEventListener('click', () => {
    onScanCurrentChat();
  });
}

if (analyzeBtn) {
  analyzeBtn.addEventListener('click', () => {
    onAnalyzeBug();
  });
}

if (settingsBtn) {
  settingsBtn.addEventListener('click', async () => {
    await refreshApiKeyDisplay();
    showSettingsView(false);
  });
}

if (settingsBackBtn) {
  settingsBackBtn.addEventListener('click', () => {
    showMainView();
  });
}

if (saveApiKeyBtn) {
  saveApiKeyBtn.addEventListener('click', () => {
    onSaveApiKey();
  });
}

[...providerInputs].forEach((input) => {
  input.addEventListener('change', () => {
    setProviderUI(getSelectedProviderFromUI());
  });
});

searchInput.addEventListener('input', () => {
  applySearchFilter();
  updateEmptyState();
});

async function initPopup() {
  await refreshList();
  const { provider, apiKey } = await getStoredAiSettings();
  setProviderUI(provider);
  await refreshApiKeyDisplay();
  const key = apiKey;
  const missingKey = !key;
  if (missingKey && settingsView) {
    showSettingsView(true);
  } else {
    showMainView();
  }
}

initPopup();
