# 🧠 Afim – AI Memory

> Save and recall your AI coding conversations across Claude and ChatGPT.  
> The memory layer your AI tools are missing.

[![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?style=flat&logo=googlechrome&logoColor=white)](YOUR_CHROME_STORE_LINK)
[![Twitter](https://img.shields.io/badge/Twitter-@AtshalA62982-000000?style=flat&logo=x&logoColor=white)](https://x.com/AtshalA62982)
[![License](https://img.shields.io/badge/License-MIT-7c6aff?style=flat)](LICENSE)
[![Status](https://img.shields.io/badge/Status-Building%20in%20Public-6affcc?style=flat)]()

---

## 🚀 What is Afim?

Every time you start a new session on Claude or ChatGPT, you start from scratch.

**Afim fixes that.**

It captures, summarizes, and retrieves your past coding conversations — so your AI assistant actually remembers what you've been working on. Cross-platform, local-first, and built for developers.

---

## ✨ Features

| Feature | Description |
|---|---|
| 🧠 **Smart Summaries** | Auto-summarizes AI conversations into searchable memory blocks |
| ⚡ **Instant Recall** | RAG-powered retrieval injects relevant past context into new sessions |
| 🔒 **Local First** | Everything stored in your browser — no server, no data leaving your machine |
| 🌐 **Cross Platform** | Works on both Claude and ChatGPT |

---

## 📦 Install

👉 [Install from Chrome Web Store](YOUR_CHROME_STORE_LINK)

Or clone and load unpacked:

```bash
git clone https://github.com/YOUR_USERNAME/afim
cd afim
# Load unpacked in chrome://extensions
```

---

## 🗺️ Roadmap

- [x] Chrome Extension v1 — save & recall AI chat summaries
- [ ] RAG implementation — local embeddings + vector search *(in progress)*
- [ ] Dataset collection pipeline — GitHub Issues, PRs, Stack Overflow bugs
- [ ] Qwen2.5-Coder fine-tune v1 — bug-specialized model on H100
- [ ] Afim Model API + VS Code Extension — compete with Cursor

---

## 🧱 Tech Stack

- Chrome Extension (Manifest V3)
- IndexedDB (local storage, no server)
- RAG / Local Embeddings (`nomic-embed-text` via transformers.js)
- Qwen2.5-Coder (base model for fine-tuning)
- Python / HuggingFace Transformers
- H100 GPU for training

---

## 🔭 The Bigger Vision

The extension is the **data flywheel**.

Users save real bug conversations → that becomes training data → fine-tuned open source LLM specialized for bug detection → better than any general-purpose model at this specific task.

```
User chats → Afim captures → Dataset → Fine-tune Qwen → Bug LLM → API → IDE plugin
```

Building this open source. All of it.

---

## 🤝 Contributing

Week 1. 4 users. Building in public.

If you're a developer who uses Claude or ChatGPT daily — install it, break it, tell me what's wrong. That's the whole point right now.

- 🐛 [Open an issue](https://github.com/YOUR_USERNAME/afim/issues)
- 💬 [DM on Twitter](https://x.com/AtshalA62982)

---

## 👤 About

Built by **Atshal Ahmed** — F-1 international student at SUNY Buffalo.  
Building in public from Buffalo, NY.  
Follow the journey on [X @AtshalA62982](https://x.com/AtshalA62982)

---

## 📄 License

MIT — use it, fork it, build on it.
