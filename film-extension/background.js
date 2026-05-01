/**
 * Afim – background service worker
 * Multi-provider AI summarization + bug analysis; persists sessions to chrome.storage.local.
 */

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'llama-3.3-70b-versatile';
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';
const OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const OPENAI_MODEL = 'gpt-4o-mini';

const SUMMARY_SYSTEM_PROMPT =
  'You are summarizing a software engineering debugging session. Given this chat history between a developer and an AI assistant, write a concise summary with these sections:\n' +
  '**Bug:** One sentence describing the problem they were trying to fix.\n' +
  '**What was tried:** Bullet points of approaches attempted.\n' +
  '**What worked:** What actually fixed it (or \'Not resolved\' if nothing worked).\n' +
  '**Key changes:** Specific files, functions, or code patterns that were modified.\n' +
  '**Still open:** Any remaining issues or follow-up needed.\n' +
  'Keep each section brief. Be technical and specific.';

function formatMessagesForApi(messages) {
  return messages
    .map((m) => {
      const role = (m.role || 'unknown').toLowerCase();
      const label = role === 'user' || role === 'human' ? 'Developer' : 'Assistant';
      const text = (m.text || '').trim();
      return `${label}:\n${text}`;
    })
    .join('\n\n---\n\n');
}

function titleFromFirstUserMessage(messages) {
  const firstUser = messages.find((m) => {
    const r = (m.role || '').toLowerCase();
    return r === 'user' || r === 'human';
  });
  const raw =
    firstUser && firstUser.text ? firstUser.text.replace(/\s+/g, ' ').trim() : 'Untitled session';
  if (raw.length <= 60) return raw;
  return raw.slice(0, 57) + '...';
}

const AGENT_A_SYSTEM_PROMPT =
  'You are a senior software engineer with 10 years of experience debugging complex systems. A developer has come to you with a bug. You also have context from their past debugging sessions. Analyze the bug and suggest a specific, concrete fix. Think step by step. Be technical and precise. Keep your response under 150 words. Format your response as: \n' +
  'DIAGNOSIS: [one sentence about root cause]\n' +
  'FIX: [specific steps to fix it]\n' +
  'CODE: [code snippet if relevant, otherwise skip]';

const AGENT_B_SYSTEM_PROMPT =
  'You are a creative software engineer who always looks for unconventional solutions. A developer has come to you with a bug. Do NOT suggest the obvious fix. Think about edge cases, underlying architecture issues, and alternative approaches. Keep your response under 150 words. Format your response as:\n' +
  'DIAGNOSIS: [your alternative take on the root cause]\n' +
  'FIX: [your alternative fix approach]\n' +
  'CODE: [code snippet if relevant, otherwise skip]';

const PM_AGENT_SYSTEM_PROMPT =
  'You are a technical project manager reviewing two proposed fixes from two engineers. Your job is to evaluate both fixes and either pick the better one or combine them into one final recommendation. Be decisive. Keep your response under 120 words. Format your response as:\n' +
  'WINNER: [Agent A / Agent B / Combined]\n' +
  'FINAL FIX: [the complete recommended fix in clear steps]\n' +
  'REASON: [one sentence explaining your choice]';

async function getAiSettings() {
  const stored = await chrome.storage.local.get(['ai_provider', 'ai_api_key']);
  const provider = stored.ai_provider || 'groq';
  const apiKey = stored.ai_api_key || '';
  if (!apiKey) {
    throw new Error('Please add your free Groq API key in Afim Settings.');
  }
  return { provider, apiKey };
}

function parseOpenAiStyleText(data) {
  return data &&
    data.choices &&
    data.choices[0] &&
    data.choices[0].message &&
    data.choices[0].message.content
    ? String(data.choices[0].message.content).trim()
    : '';
}

function parseGeminiText(data) {
  return data &&
    data.candidates &&
    data.candidates[0] &&
    data.candidates[0].content &&
    data.candidates[0].content.parts &&
    data.candidates[0].content.parts[0] &&
    data.candidates[0].content.parts[0].text
    ? String(data.candidates[0].content.parts[0].text).trim()
    : '';
}

async function callAIAgent(systemPrompt, userMessage) {
  const { provider, apiKey } = await getAiSettings();
  console.log('[Afim background] callAIAgent provider:', provider, 'user chars:', (userMessage || '').length);

  if (provider === 'gemini') {
    const body = {
      contents: [{ parts: [{ text: systemPrompt + '\n\n' + userMessage }] }],
    };
    const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const rawText = await res.text();
    let data;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }
    if (!res.ok) {
      const errMsg =
        (data && data.error && data.error.message) || rawText.slice(0, 500) || 'HTTP ' + res.status;
      throw new Error(errMsg);
    }
    const text = parseGeminiText(data);
    if (!text) throw new Error('Empty response from Gemini.');
    return text;
  }

  const isOpenAi = provider === 'openai';
  const endpoint = isOpenAi ? OPENAI_ENDPOINT : GROQ_ENDPOINT;
  const model = isOpenAi ? OPENAI_MODEL : GROQ_MODEL;
  const body = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    max_tokens: 500,
    temperature: 0.7,
  };
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey,
    },
    body: JSON.stringify(body),
  });
  const rawText = await res.text();
  let data;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = null;
  }
  if (!res.ok) {
    const errMsg =
      (data && data.error && data.error.message) || rawText.slice(0, 500) || 'HTTP ' + res.status;
    throw new Error(errMsg);
  }
  const text = parseOpenAiStyleText(data);
  if (!text) throw new Error(`Empty response from ${isOpenAi ? 'OpenAI' : 'Groq'}.`);
  return text;
}

function pastContextFromSessions(pastSessions) {
  if (!Array.isArray(pastSessions) || pastSessions.length === 0) {
    return 'No past debugging sessions available yet.';
  }
  const parts = pastSessions
    .map((s) => {
      if (typeof s === 'string') return s.trim();
      const title = s && s.title ? String(s.title).trim() : '';
      const summary = s && s.summary ? String(s.summary).trim() : '';
      if (!summary) return '';
      return (title ? '## ' + title + '\n' : '') + summary;
    })
    .filter(Boolean);
  if (!parts.length) {
    return 'No past debugging sessions available yet.';
  }
  return parts.join('\n\n---\n\n');
}

async function handleAnalyzeBug(message, sendResponse) {
  try {
    const bugDescription = (message.bugDescription || '').trim();
    const pastContext = pastContextFromSessions(message.pastSessions);

    const userMessageAB =
      'Current bug: ' +
      bugDescription +
      '\n\nPast debugging context from this developer:\n' +
      pastContext;

    console.log('[Afim background] ANALYZE_BUG: Agent A & B parallel');

    const [agentA, agentB] = await Promise.all([
      callAIAgent(AGENT_A_SYSTEM_PROMPT, userMessageAB),
      callAIAgent(AGENT_B_SYSTEM_PROMPT, userMessageAB),
    ]);

    console.log('[Afim background] ANALYZE_BUG: PM agent');

    const pmUserMessage =
      'Bug description: ' +
      bugDescription +
      '\n\nAgent A proposed:\n' +
      agentA +
      '\n\nAgent B proposed:\n' +
      agentB +
      '\n\nPast context:\n' +
      pastContext +
      '\n\nPick the best fix or combine them.';

    const pmAgent = await callAIAgent(PM_AGENT_SYSTEM_PROMPT, pmUserMessage);

    console.log('[Afim background] ANALYZE_BUG: complete');
    sendResponse({ success: true, agentA, agentB, pmAgent });
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    console.error('[Afim background] ANALYZE_BUG failed:', e);
    sendResponse({ success: false, error: msg });
  }
}

const ACHIEVEMENTS_STORAGE_KEY = 'afim_achievements';

/**
 * Keep local achievement flags in sync after a save (popup reads the same key).
 */
async function syncAchievementsWithSessionCount() {
  try {
    const all = await chrome.storage.local.get(null);
    const count = Object.keys(all).filter((k) => k.startsWith('session_')).length;
    const r = await chrome.storage.local.get(ACHIEVEMENTS_STORAGE_KEY);
    const prev = r[ACHIEVEMENTS_STORAGE_KEY] || {};
    const next = {
      firstSave: !!prev.firstSave || count >= 1,
      bugHunter: !!prev.bugHunter || count >= 10,
      powerUser: !!prev.powerUser || count >= 50,
    };
    await chrome.storage.local.set({ [ACHIEVEMENTS_STORAGE_KEY]: next });
  } catch (e) {
    console.warn('[Afim background] syncAchievementsWithSessionCount failed:', e);
  }
}

async function handleSummarizeSession(message, sendResponse) {
  const { messages, platform } = message;

  if (!Array.isArray(messages) || messages.length === 0) {
    sendResponse({ success: false, error: 'No messages to summarize.' });
    return;
  }

  const transcript = formatMessagesForApi(messages);
  const title = titleFromFirstUserMessage(messages);
  const plat = platform === 'claude' ? 'claude' : 'chatgpt';

  const userContent = SUMMARY_SYSTEM_PROMPT + '\n\n--- CHAT HISTORY ---\n\n' + transcript;

  try {
    console.log('[Afim background] SUMMARIZE_SESSION via selected AI provider, messages:', messages.length);
    const summaryText = await callAIAgent(SUMMARY_SYSTEM_PROMPT, userContent);

    const id = 'session_' + Date.now();
    const saved = {
      id,
      title,
      summary: summaryText,
      date: new Date().toISOString(),
      messageCount: messages.length,
      platform: plat,
    };

    await chrome.storage.local.set({ [id]: saved });
    console.log('[Afim background] Saved session:', id, title);

    await syncAchievementsWithSessionCount();

    sendResponse({ success: true, saved });
  } catch (e) {
    console.error('[Afim background] Summarize failed:', e);
    let msg = e && e.message ? e.message : String(e);
    sendResponse({ success: false, error: msg });
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'MESSAGES_UPDATED') {
    const n = message.payload && message.payload.length;
    console.log('[Afim background] MESSAGES_UPDATED', message.platform || '?', 'count:', n);
    return;
  }

  if (message && message.type === 'ANALYZE_BUG') {
    handleAnalyzeBug(message, sendResponse);
    return true;
  }

  if (message && message.type === 'SUMMARIZE_SESSION') {
    handleSummarizeSession(message, sendResponse);
    return true;
  }
});
