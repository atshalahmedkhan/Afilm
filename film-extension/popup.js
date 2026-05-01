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
const exportBtn = document.getElementById('exportBtn');
const exportMenu = document.getElementById('exportMenu');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const exportMdBtn = document.getElementById('exportMdBtn');
const sortSelect = document.getElementById('sortSelect');
const dateRangeSelect = document.getElementById('dateRangeSelect');
const metricTimeSaved = document.getElementById('metricTimeSaved');
const metricWeek = document.getElementById('metricWeek');
const metricTotal = document.getElementById('metricTotal');
const metricModel = document.getElementById('metricModel');
const achievementsRow = document.getElementById('achievementsRow');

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

const ACHIEVEMENTS_STORAGE_KEY = 'afim_achievements';
const SECONDS_PER_MESSAGE_ESTIMATE = 12;

const TAG_LABELS = {
  bug: 'Bug Fix',
  feature: 'Feature',
  refactor: 'Refactor',
  learning: 'Learning',
};

const ACH_LABELS = {
  firstSave: 'First Save',
  bugHunter: 'Bug Hunter',
  powerUser: 'Power User',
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

function stripMarkdownForPreview(text) {
  if (!text) return '';
  let s = String(text);
  s = s.replace(/\*\*([^*]+)\*\*/g, '$1');
  s = s.replace(/__([^_]+)__/g, '$1');
  s = s.replace(/`([^`]+)`/g, '$1');
  s = s.replace(/\*([^*]+)\*/g, '$1');
  s = s.replace(/~~([^~]+)~~/g, '$1');
  s = s.replace(/^#{1,6}\s?/gm, '');
  s = s.replace(/^[\s>*-]{0,3}[-*+]\s+/gm, '');
  s = s.replace(/^\d+\.\s+/gm, '');
  return s.trim();
}

function inferTagsFromSummary(summary) {
  const s = (summary || '').toLowerCase();
  const raw = summary || '';
  const tags = [];
  if (/\*\*bug:\*\*|(^|\n)\s*\*\*bug:\*\*/i.test(raw) || /(^|\n)\s*bug:/i.test(raw) || /\bbug\b/.test(s)) {
    tags.push('bug');
  }
  if (/feature|implement/.test(s)) tags.push('feature');
  if (/refactor|cleanup/.test(s)) tags.push('refactor');
  if (/explain|how does|concept/.test(s)) tags.push('learning');
  return [...new Set(tags)];
}

function formatDurationFromSeconds(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function startOfLocalWeek() {
  const d = new Date();
  const day = d.getDay();
  const daysFromMonday = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - daysFromMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

function mostActivePlatform(sessions) {
  if (!sessions.length) return null;
  const counts = { chatgpt: 0, claude: 0 };
  for (const s of sessions) {
    const p = s.platform === 'claude' ? 'claude' : 'chatgpt';
    counts[p] += 1;
  }
  return counts.claude > counts.chatgpt ? 'claude' : 'chatgpt';
}

function updateStatsPanel() {
  if (!metricTimeSaved || !metricWeek || !metricTotal || !metricModel) return;

  const totalMsgs = allSessions.reduce((a, s) => a + (s.messageCount || 0), 0);
  const estSeconds = totalMsgs * SECONDS_PER_MESSAGE_ESTIMATE;
  metricTimeSaved.textContent = formatDurationFromSeconds(estSeconds);

  const weekStart = startOfLocalWeek().getTime();
  const weekCount = allSessions.filter((s) => new Date(s.date || 0).getTime() >= weekStart).length;
  metricWeek.textContent = String(weekCount);

  metricTotal.textContent = String(allSessions.length);

  const plat = mostActivePlatform(allSessions);
  if (!plat) {
    metricModel.textContent = '—';
  } else {
    metricModel.textContent = plat === 'claude' ? 'Claude' : 'ChatGPT';
  }
}

function getDateRangeCutoffMs() {
  if (!dateRangeSelect) return null;
  const v = dateRangeSelect.value;
  if (v === '7d') return Date.now() - 7 * 86400000;
  if (v === '30d') return Date.now() - 30 * 86400000;
  return null;
}

function getActiveFilterChip() {
  const active = document.querySelector('.filter-chip.is-active');
  return active && active.dataset.filter ? active.dataset.filter : 'all';
}

function sessionMatchesChip(session, chip) {
  if (chip === 'all') return true;
  if (chip === 'chatgpt') return session.platform !== 'claude';
  if (chip === 'claude') return session.platform === 'claude';
  const tags = inferTagsFromSummary(session.summary);
  if (chip === 'bug') return tags.includes('bug');
  if (chip === 'feature') return tags.includes('feature');
  if (chip === 'refactor') return tags.includes('refactor');
  if (chip === 'learning') return tags.includes('learning');
  return true;
}

function getFilteredSessions() {
  let list = allSessions.slice();
  const cutoff = getDateRangeCutoffMs();
  if (cutoff !== null) {
    list = list.filter((s) => new Date(s.date || 0).getTime() >= cutoff);
  }
  const chip = getActiveFilterChip();
  list = list.filter((s) => sessionMatchesChip(s, chip));
  const q = (searchInput.value || '').trim().toLowerCase();
  if (q) {
    list = list.filter((s) => {
      const title = (s.title || '').toLowerCase();
      const summary = (s.summary || '').toLowerCase();
      return title.includes(q) || summary.includes(q);
    });
  }
  return list;
}

function sortSessions(list) {
  const mode = sortSelect ? sortSelect.value : 'recent';
  const arr = list.slice();
  if (mode === 'longest') {
    arr.sort((a, b) => (b.messageCount || 0) - (a.messageCount || 0));
    return arr;
  }
  if (mode === 'views') {
    arr.sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
    return arr;
  }
  arr.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  return arr;
}

function getFilteredAndSortedSessions() {
  return sortSessions(getFilteredSessions());
}

function buildSessionMarkdown(session) {
  const title = session.title || 'Untitled';
  const model = session.platform === 'claude' ? 'Claude' : 'ChatGPT';
  const head = `# ${title}\n${formatDate(session.date)} · ${model}\n\n`;
  return head + (session.summary || '');
}

function downloadTextFile(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportAllAsJson() {
  const text = JSON.stringify(allSessions, null, 2);
  downloadTextFile(`afim-sessions-${Date.now()}.json`, text, 'application/json');
  showToast('Exported JSON.', 'success');
}

function exportAllAsMarkdown() {
  const blocks = allSessions.map((s) => buildSessionMarkdown(s) + '\n\n---\n\n');
  downloadTextFile(`afim-sessions-${Date.now()}.md`, blocks.join('').trim(), 'text/markdown');
  showToast('Exported Markdown.', 'success');
}

function renderSkeletonCards() {
  sessionList.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const li = document.createElement('li');
    li.className = 'card skeleton';
    li.innerHTML =
      '<div class="skeleton-line"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div>';
    sessionList.appendChild(li);
  }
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

function renderAchievementsRow(state) {
  if (!achievementsRow) return;
  achievementsRow.innerHTML = '';
  const defs = [
    { key: 'firstSave', label: 'First save' },
    { key: 'bugHunter', label: 'Bug hunter' },
    { key: 'powerUser', label: 'Power user' },
  ];
  for (const d of defs) {
    const span = document.createElement('span');
    span.className = 'achievement-badge' + (state[d.key] ? ' is-unlocked' : '');
    span.textContent = d.label;
    achievementsRow.appendChild(span);
  }
}

async function processAchievements() {
  const stored = await chrome.storage.local.get(ACHIEVEMENTS_STORAGE_KEY);
  const prev = stored[ACHIEVEMENTS_STORAGE_KEY] || {};
  const count = allSessions.length;
  const next = {
    firstSave: !!prev.firstSave || count >= 1,
    bugHunter: !!prev.bugHunter || count >= 10,
    powerUser: !!prev.powerUser || count >= 50,
  };

  for (const key of ['firstSave', 'bugHunter', 'powerUser']) {
    if (next[key] && !prev[key]) {
      showToast(`Achievement unlocked: ${ACH_LABELS[key]}`, 'success');
    }
  }

  await chrome.storage.local.set({ [ACHIEVEMENTS_STORAGE_KEY]: next });
  renderAchievementsRow(next);
}

async function bumpViewCount(sessionId) {
  const s = allSessions.find((x) => x.id === sessionId);
  if (!s) return;
  const next = (s.viewCount || 0) + 1;
  s.viewCount = next;
  try {
    await chrome.storage.local.set({ [sessionId]: { ...s, viewCount: next } });
  } catch (e) {
    log('bumpViewCount failed', e);
  }
}

function updateEmptyState() {
  const filtered = getFilteredAndSortedSessions();
  const hasAny = allSessions.length > 0;
  const showEmpty = !hasAny || filtered.length === 0;

  if (!hasAny) {
    emptyState.textContent = 'No sessions saved yet. Start a coding chat and click Save.';
  } else if (filtered.length === 0) {
    emptyState.textContent = 'No sessions match your filters.';
  }

  emptyState.classList.toggle('hidden', !showEmpty);
  sessionList.classList.toggle('hidden', !hasAny);
}

function renderSessionList() {
  sessionList.innerHTML = '';
  const rows = getFilteredAndSortedSessions();
  rows.forEach((s) => sessionList.appendChild(renderCard(s)));
  updateEmptyState();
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

  const stripped = stripMarkdownForPreview(session.summary || '');
  const lineCount = stripped.split(/\r?\n/).filter((l) => l.trim().length).length;
  const needsReadMore = lineCount > 2;

  li.innerHTML = `
    <div class="card-top">
      <h3 class="card-title"></h3>
      <div class="badges"></div>
    </div>
    <div class="card-meta"></div>
    <div class="card-preview"></div>
    <div class="card-read-more"></div>
    <div class="card-actions">
      <button type="button" class="card-action-btn btn-copy" data-action="copy">Copy</button>
      <button type="button" class="card-action-btn" data-action="copy-md">Copy MD</button>
      <button type="button" class="card-action-btn" data-action="export">Export</button>
      <button type="button" class="card-action-btn card-action-danger" data-action="delete">Delete</button>
    </div>
  `;

  li.querySelector('.card-title').textContent = session.title || 'Untitled';
  li.querySelector('.card-meta').textContent = `${formatDate(session.date)} · ${
    session.messageCount || 0
  } messages`;

  const badges = li.querySelector('.badges');
  const modelBadge = document.createElement('span');
  modelBadge.className = 'badge ' + badgeClass;
  modelBadge.textContent = badgeLabel;
  badges.appendChild(modelBadge);
  for (const tag of inferTagsFromSummary(session.summary)) {
    const chip = document.createElement('span');
    chip.className = 'tag-chip';
    chip.textContent = TAG_LABELS[tag] || tag;
    badges.appendChild(chip);
  }

  const previewEl = li.querySelector('.card-preview');
  previewEl.textContent = stripped;

  const readRow = li.querySelector('.card-read-more');
  if (needsReadMore) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'link-btn';
    btn.textContent = 'Read more';
    btn.addEventListener('click', async () => {
      previewEl.classList.toggle('card-preview-expanded');
      btn.textContent = previewEl.classList.contains('card-preview-expanded') ? 'Show less' : 'Read more';
      await bumpViewCount(session.id);
      if (sortSelect && sortSelect.value === 'views') renderSessionList();
    });
    readRow.appendChild(btn);
  } else {
    readRow.classList.add('hidden');
  }

  const copyBtn = li.querySelector('[data-action="copy"]');
  copyBtn.addEventListener('click', () =>
    copyWithFeedback(copyBtn, session.summary || '', 'Copied summary length:')
  );

  const copyMdBtn = li.querySelector('[data-action="copy-md"]');
  copyMdBtn.addEventListener('click', async () => {
    await bumpViewCount(session.id);
    copyWithFeedback(copyMdBtn, buildSessionMarkdown(session), 'Copied markdown length:');
    if (sortSelect && sortSelect.value === 'views') renderSessionList();
  });

  const exportBtnEl = li.querySelector('[data-action="export"]');
  exportBtnEl.addEventListener('click', () => {
    const safe = (session.title || 'session').replace(/[^\w\-]+/g, '-').slice(0, 48);
    downloadTextFile(`afim-${safe}-${session.id}.md`, buildSessionMarkdown(session), 'text/markdown');
    showToast('Session exported.', 'success');
  });

  const delBtn = li.querySelector('[data-action="delete"]');
  delBtn.addEventListener('click', () => onDeleteSession(session.id, li));

  return li;
}

async function onDeleteSession(id, cardEl) {
  if (!id) return;
  const ok = confirm('Delete this session?');
  if (!ok) return;

  const idx = allSessions.findIndex((s) => s.id === id);
  const removed = idx >= 0 ? allSessions[idx] : null;
  if (idx >= 0) allSessions.splice(idx, 1);
  if (cardEl && cardEl.parentNode) cardEl.remove();

  updateStatsPanel();
  updateEmptyState();

  try {
    await chrome.storage.local.remove(id);
    log('Deleted:', id);
    await processAchievements();
    showToast('Session deleted.', 'success');
  } catch (e) {
    log('Delete failed', e);
    if (removed && idx >= 0) {
      allSessions.splice(idx, 0, removed);
    }
    await refreshList();
    showToast('Could not delete session.', 'error');
  }
}

async function refreshList() {
  renderSkeletonCards();
  await loadSessionsFromStorage();
  updateStatsPanel();
  await processAchievements();
  renderSessionList();
}

function setExportMenuOpen(open) {
  if (!exportMenu) return;
  exportMenu.classList.toggle('hidden', !open);
}

function onFilterChipClick(ev) {
  const btn = ev.target.closest('.filter-chip');
  if (!btn) return;
  document.querySelectorAll('.filter-chip').forEach((b) => b.classList.remove('is-active'));
  btn.classList.add('is-active');
  renderSessionList();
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
  renderSessionList();
});

if (sortSelect) {
  sortSelect.addEventListener('change', () => renderSessionList());
}
if (dateRangeSelect) {
  dateRangeSelect.addEventListener('change', () => renderSessionList());
}

document.querySelectorAll('.filter-chip').forEach((chip) => {
  chip.addEventListener('click', onFilterChipClick);
});

if (exportBtn && exportMenu) {
  exportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = exportMenu.classList.contains('hidden');
    setExportMenuOpen(open);
  });
}

document.addEventListener('click', () => setExportMenuOpen(false));

if (exportMenu) {
  exportMenu.addEventListener('click', (e) => e.stopPropagation());
}

if (exportJsonBtn) {
  exportJsonBtn.addEventListener('click', () => {
    exportAllAsJson();
    setExportMenuOpen(false);
  });
}
if (exportMdBtn) {
  exportMdBtn.addEventListener('click', () => {
    exportAllAsMarkdown();
    setExportMenuOpen(false);
  });
}

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
    const t = e.target;
    if (t === searchInput) return;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    e.preventDefault();
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
  }
  if (e.key === 'Escape' && searchInput && document.activeElement === searchInput) {
    searchInput.value = '';
    renderSessionList();
  }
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
