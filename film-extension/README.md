# Afim – AI Memory (Chrome Extension)

Afim reads your ChatGPT or Claude coding chats, summarizes them with your selected AI provider, and stores summaries locally so you can reuse context in new sessions.

## Add your Groq API key (via Settings)

Afim now stores your API key in extension storage from the popup Settings screen.

1. Open the Afim popup.
2. Click the gear icon (top-right) to open **Settings**.
3. Keep provider as **Groq** (or choose another provider if needed).
4. Paste your Groq key in **Your Groq API Key (free)**.
5. Click **Save**.
6. You should see `API key saved!`.

Get your free Groq key at [console.groq.com](https://console.groq.com).

**Security:** Your key is stored locally in your browser (`chrome.storage.local`). Never commit keys to source files or screenshots.

## Troubleshooting: Groq request errors

If Save/Analyze fails due to API/network errors:

1. **Confirm key format**: Groq keys should start with `gsk_`.
2. **Open Settings again** and re-save the key to avoid hidden whitespace or stale values.
3. **Reload the extension** on `chrome://extensions` after code or manifest changes.
4. Open `https://api.groq.com` in a normal browser tab. A simple response/error still confirms DNS/HTTPS reachability.
5. If Chrome is managed by your organization, ask IT to allow extension access to **`api.groq.com`**.
6. Open **Afim → service worker** in DevTools and check `[Afim background]` logs for the exact API error text.

## Icons (optional)

Chrome will use a default puzzle icon until you add artwork.

- Create a folder `icons` next to `manifest.json` if you want to organize assets.
- Add a **48×48** PNG named **`icon48.png`** (any simple purple square is fine for testing).
- To use it in the manifest, add an `"icons"` block and/or `"action": { "default_icon": ... }` pointing at `icons/icon48.png`, then reload the extension.

The extension runs without custom icons; this step is only for a polished toolbar appearance.

## Load the extension in Chrome

1. Open Google Chrome.
2. Go to **`chrome://extensions`**.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked**.
5. Select the **`film-extension`** folder (the directory that contains `manifest.json`).
6. Pin the extension if you like: puzzle icon → pin **Afim – AI Memory**.

## Reload after code changes

Whenever you edit `manifest.json`, `background.js`, `content.js`, or other files:

1. Open **`chrome://extensions`**.
2. Click **Reload** on Afim.

Content scripts: **refresh the ChatGPT or Claude tab** (F5) after reloading the extension so the latest `content.js` injects. If you skip this, Chrome may show **Extension context invalidated** in the extension errors page — refreshing the chat tab fixes it.

## Debug with DevTools

- **Popup:** Right-click the Afim toolbar icon → **Inspect popup**. Console shows `[Afim popup]` logs.
- **Background service worker:** On `chrome://extensions`, under Afim, click **service worker** (or “Inspect views: service worker”). Console shows `[Afim background]` logs.
- **Page (content script):** On ChatGPT or Claude, press **F12** → **Console**. Look for `[Afim content]` logs.

## Usage

1. Open **https://chatgpt.com** or **https://claude.ai** and have a conversation.
2. Click the Afim icon → **Save This Session**.
3. After a short wait, the summary appears in the list. Use **Copy** to paste into a new chat.

## File layout

| File           | Role                                      |
|----------------|-------------------------------------------|
| `manifest.json`| Extension config (MV3)                    |
| `background.js`| Provider routing + `chrome.storage.local` |
| `content.js`   | DOM scraping + `MutationObserver`         |
| `popup.html`   | Popup markup                              |
| `popup.css`    | Popup styles                              |
| `popup.js`     | UI logic                                  |
