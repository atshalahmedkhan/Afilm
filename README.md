# Afim

> Local-first memory for AI coding sessions across Claude and ChatGPT.

[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?style=flat&logo=googlechrome&logoColor=white)](#)
[![Status](https://img.shields.io/badge/Status-Building%20in%20Public-6affcc?style=flat)](#)
[![X](https://img.shields.io/badge/X-@AtshalA62982-000000?style=flat&logo=x&logoColor=white)](https://x.com/AtshalA62982)
[![License: MIT](https://img.shields.io/badge/License-MIT-7c6aff?style=flat)](LICENSE)

Afim helps developers carry context from one AI chat to the next. It captures coding conversations, summarizes them into searchable memory, and lets you reuse that context in future Claude or ChatGPT sessions.

## Why Afim?

AI coding tools are powerful, but every new chat starts cold.

Afim gives your assistant memory of:

- what you were building
- bugs you already debugged
- architecture decisions you made
- useful explanations from past sessions
- context you do not want to repeat again

## Features

| Feature | Description |
|---|---|
| Smart summaries | Turns AI coding chats into reusable memory blocks |
| Local-first storage | Stores memory in your browser, not on a remote server |
| Claude + ChatGPT support | Works across the AI tools developers already use |
| Context reuse | Copy relevant past summaries into new sessions |
| Built for developers | Designed around debugging, project context, and coding workflows |

## Install

### Chrome extension

The Chrome Web Store release is coming soon.

To run locally:

```bash
git clone https://github.com/atshalahmedkhan/Afim.git
cd Afim/film-extension
```

Then:

1. Open `chrome://extensions`
2. Turn on Developer mode
3. Click **Load unpacked**
4. Select the `film-extension` folder

For full extension setup, API key setup, and troubleshooting, see:

```txt
film-extension/README.md
```

### Landing page

The repo also includes a Next.js landing page.

```bash
git clone https://github.com/atshalahmedkhan/Afim.git
cd Afim
npm install
npm run dev
```

## Tech stack

- Chrome Extension, Manifest V3
- JavaScript, HTML, CSS
- Chrome local storage
- Next.js
- React
- TypeScript
- Tailwind CSS

## Roadmap

- [x] Chrome extension MVP
- [x] Local session summaries
- [ ] Better recall and search
- [ ] Local embeddings and vector search
- [ ] Dataset pipeline for real debugging conversations
- [ ] Fine-tuned bug-focused coding model
- [ ] Afim API
- [ ] VS Code extension

## Vision

Afim starts as a memory layer for AI coding chats.

Long term, the goal is to turn real debugging conversations into a high-quality dataset for training better developer tools, including a bug-focused coding model and IDE integrations.

```txt
AI chats -> Afim memory -> Dataset -> Fine-tuned model -> API -> IDE plugin
```

## Contributing

Afim is early and built in public.

Try it, break it, and open an issue with what feels confusing, broken, or missing.

- [Open an issue](https://github.com/atshalahmedkhan/Afim/issues)
- [Follow on X](https://x.com/AtshalA62982)

## About

Built by [Atshal Ahmed](https://x.com/AtshalA62982) & [Tejas Govind](https://x.com/TejasGovin17982).


## License

MIT
