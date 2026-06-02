# LLM Wiki

A self-hosted, LLM-powered knowledge base. Drop in PDFs, web pages, or notes and an LLM organises them into a tidy, cross-linked Obsidian vault. Browse pages in-app, ask questions in chat (answers cite `[[wikilinks]]`), and watch every API call in the usage log.

> Inspired by Andrej Karpathy's note **["Building a personal LLM-powered wiki"](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)** — this project is a working implementation of the workflow he sketches there.

```
Source files ──► LLM ──► Obsidian wiki (Markdown + [[wikilinks]])
                              │
                              └──► browse · chat · lint · stats
```

## Features

- **Multi-provider LLM support** — Anthropic, OpenAI, Google, Groq, Mistral, xAI, DeepSeek, OpenRouter, plus local **LM Studio** and **Ollama** (no API key, runs on your machine).
- **Live model lists** — pulled from each provider's API; one-click refresh.
- **Per-provider rate limiting** — requests/min and max concurrency, with an in-memory queue.
- **Source ingest** — upload PDFs, Markdown, plain text, or import a URL (article extraction via Readability). Preview the planned wiki edits before applying.
- **Auto-linked vault** — generated pages live in your Obsidian vault: `wiki/topics/<slug>.md`, `wiki/sources/<slug>.md`, with `[[wikilinks]]` between them.
- **Chat over your wiki** — keyword-scored retrieval feeds context to the model; replies render `[[Page Name]]` as live links. Conversations are saved with auto-generated titles; rename or delete from the chat sidebar.
- **Activity log** — timeline of ingests, queries, and lint passes; per-entry topics + keywords (clickable).
- **LLM usage log** — every API call recorded: provider, model, input/output tokens, latency, errors.
- **Wiki health** — orphan pages, broken links, link density.
- **Categories + keywords** — group sources, browse accumulated keywords by category. Click any keyword to see every wiki page that references it (with snippet + mention count).

---

## Prerequisites

You need a working **Node.js** toolchain and **one** LLM provider (local or cloud).

### 1. System dependencies

| Tool                | Why                                                                    | Install (macOS)                                          | Install (Linux)                            |
| ------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------ |
| **Node.js 20+**     | Next.js 16 runtime. Node 22 LTS recommended.                           | `brew install node` or [nodejs.org](https://nodejs.org)  | Use [nvm](https://github.com/nvm-sh/nvm)   |
| **npm**             | Comes with Node. pnpm/yarn/bun also work.                              | bundled                                                  | bundled                                    |
| **Xcode CLT**       | `better-sqlite3` builds a native binding from source on first install. | `xcode-select --install`                                 | n/a                                        |
| **build-essential** | Same — native binding compiler.                                        | n/a                                                      | `sudo apt install build-essential python3` |
| **Git**             | Clone the repo.                                                        | `brew install git`                                       | `sudo apt install git`                     |

> **Windows:** use **WSL2 + Ubuntu** and follow the Linux column. Native Windows is untested.

### 2. Pick at least one LLM provider

| Option                                    | Cost          | API key | Setup                                                                                                                   |
| ----------------------------------------- | ------------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| **LM Studio** (recommended for first try) | Free          | None    | Install [lmstudio.ai](https://lmstudio.ai), download a model (e.g. Llama 3.1 8B), click **Start Server** (port `1234`). |
| **Ollama**                                | Free          | None    | `brew install ollama`, then `ollama pull llama3.1` and `ollama serve` (runs on port `11434`).                           |
| **Anthropic** (Claude)                    | Paid          | Yes     | [console.anthropic.com](https://console.anthropic.com) → API keys.                                                      |
| **OpenAI**                                | Paid          | Yes     | [platform.openai.com](https://platform.openai.com)                                                                      |
| **Google Gemini**                         | Free tier     | Yes     | [aistudio.google.com](https://aistudio.google.com/apikey)                                                               |
| **Groq**                                  | Free tier     | Yes     | [console.groq.com](https://console.groq.com)                                                                            |
| **Mistral**                               | Paid          | Yes     | [console.mistral.ai](https://console.mistral.ai)                                                                        |
| **xAI** (Grok)                            | Paid          | Yes     | [console.x.ai](https://console.x.ai)                                                                                    |
| **DeepSeek**                              | Paid          | Yes     | [platform.deepseek.com](https://platform.deepseek.com)                                                                  |
| **OpenRouter**                            | Pay-as-you-go | Yes     | [openrouter.ai](https://openrouter.ai)                                                                                  |

You can configure several and swap the active one any time in **Settings**.

### 3. Optional but recommended

- **[Obsidian](https://obsidian.md)** — point it at your vault folder to read the generated wiki with proper graph view, backlinks, etc. The app works without it; it just writes Markdown files.

---

## Install & first run

```bash
# 1. Clone
git clone <your-repo-url> llm-wiki
cd llm-wiki

# 2. Install dependencies (compiles better-sqlite3 — takes ~30s)
npm install

# 3. Start the dev server
npm run dev
```

Open <http://localhost:3000>, go to **Settings**, and set your **Vault location** — the folder where the app will keep `raw/`, `wiki/`, and `schema/`. Defaults to `~/Documents/LLMWiki`. (You can also pin it via the `VAULT_PATH` env var; see [Configuration](#configuration).)

On first request the app will:

1. Create `~/.llmwiki/state.db` (SQLite — settings, sources, keywords, LLM call log).
2. Create the vault skeleton at the configured path:

   ```
   <vault>/
   ├── raw/        ← uploaded PDFs/text live here
   ├── wiki/       ← generated Markdown (this is what Obsidian opens)
   │   ├── topics/
   │   ├── sources/
   │   ├── index.md
   │   └── log.md
   └── schema/     ← prompt + style guide for the LLM
   ```

### Configure your first provider

1. Go to **Settings** in the sidebar.
2. Pick a provider card.
3. **For LM Studio / Ollama:** leave the API key blank, set the base URL if it isn't already (`http://localhost:1234/v1` or `http://localhost:11434`), pick a model from the live list, click **Save** then **Test connection** — you should see `pong`.
4. **For cloud providers:** paste the API key, click **Save**, pick a model, click **Test connection**.
5. Click the radio button on the card to make that provider **active**. (Active = the one used for ingest and chat.)
6. (Optional) Set **Requests/min** and **Max concurrency** per provider. `0` = unlimited.

### Add your first source

1. **Sources → Add Source** — drop in a PDF, `.md`, or `.txt`, or paste a URL.
2. Pick a **category** (or create one).
3. Click **Ingest** on the row.
4. Review the **preview** (each operation shows the proposed file path and content).
5. **Apply** → the wiki pages are written; topics & `[[keywords]]` show up in the **Log**.

### Chat with your wiki

Open **Chat**, ask a question. The system retrieves the most relevant pages (keyword scoring), feeds them as context, and the model answers using only that content. Any `[[Page Name]]` in the reply renders as a clickable link to **Wiki → Browse**.

---

## Configuration

Most configuration lives in the **Settings** page (`/settings`):

- **Vault location** — where `raw/`, `wiki/`, `schema/` are kept. Persisted in `~/.llmwiki/state.db`. Defaults to `~/Documents/LLMWiki`.
- **LLM providers** — API keys, base URLs, active provider/model, per-provider rate limits.

The following env vars override or extend the UI:

| Var          | Default                | What it does                                                                                                                          |
| ------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `VAULT_PATH` | *(unset)*              | If set, **locks** the vault location to this path — the Settings UI shows it as read-only. Useful for shared dev boxes or CI.         |
| `PORT`       | `3000`                 | Dev server port (`PORT=3001 npm run dev`).                                                                                            |

API keys and the vault path are stored in plaintext inside `~/.llmwiki/state.db`. Don't put that file in source control.

### File locations

| Path                       | What                                                                |
| -------------------------- | ------------------------------------------------------------------- |
| `~/.llmwiki/state.db`      | SQLite: vault path, provider keys, sources, categories, keywords, chat threads, LLM call log. |
| `<vault>/wiki/`            | The actual wiki — open this folder in Obsidian.                     |
| `<vault>/raw/`             | Original uploaded files.                                            |
| `<vault>/schema/CLAUDE.md` | The prompt/style guide the LLM follows. Edit to taste.              |

To **reset everything**: stop the server, delete `~/.llmwiki/` and your vault folder, restart.

---

## Production build

```bash
npm run build
npm start            # serves on $PORT (default 3000)
```

The dev server runs Next.js in **webpack** mode (`next dev --webpack`) with hot reload. Turbopack is intentionally disabled — it currently leaks async-hook entries and crashes with `RangeError: Map maximum size exceeded` after ~30 min of editing. Production builds (`npm run build`) are unaffected.

---

## Troubleshooting

- **`Error: Could not locate the bindings file` for better-sqlite3** — you don't have a C/C++ toolchain. Install Xcode CLT (macOS) or `build-essential python3` (Linux), then `npm rebuild better-sqlite3`.
- **`No API key for X`** in chat/ingest — open Settings, save a key for the active provider (or activate a local one like LM Studio).
- **Test connection hangs** — your rate-limit slots may have leaked from a prior failing call. Restart the dev server.
- **LM Studio / Ollama: connection refused** — make sure the server is actually running (LM Studio: click **Start Server**; Ollama: `ollama serve`).
- **PDF text extraction is empty** — the PDF is image-only. Run OCR first (e.g. `ocrmypdf in.pdf out.pdf`).
- **Stale build errors after upgrading** — `rm -rf .next node_modules && npm install`.

---

## Tech stack

- **Next.js 16** App Router (webpack dev mode — see Production build note)
- **React 19** with `use(params)` for promise-based route params
- **AI SDK v6** (`ai`, `@ai-sdk/*`) for unified provider access + streaming; `@ai-sdk/react` `useChat` for the chat UI
- **better-sqlite3** for local state
- **Tailwind CSS v4** + **lucide-react** + **react-markdown** for UI
- **@mozilla/readability** + **jsdom** + **pdf-parse** for source extraction

See [package.json](package.json) for the full list.

## Project layout

```
src/
├── app/
│   ├── api/               ← route handlers (chat, ingest, settings, log, …)
│   ├── chat/              ← chat UI
│   ├── settings/          ← provider config UI
│   ├── sources/           ← upload + ingest UI
│   ├── wiki/browse/       ← in-app wiki reader
│   ├── log/               ← activity + LLM usage log
│   ├── categories/        ← category management
│   └── keywords/          ← keyword index + per-term backlinks page
├── components/            ← shared React components
└── lib/
    ├── db.ts              ← SQLite schema + migrations (incl. chat threads/messages)
    ├── chats.ts           ← chat thread + message persistence
    ├── vault.ts           ← filesystem layout
    ├── ingest.ts          ← LLM-driven source → wiki pipeline
    ├── wiki.ts            ← page parsing + health checks
    ├── settings.ts        ← provider key + active state
    ├── rate-limit.ts      ← per-provider RPM + concurrency limiter
    ├── llm-log.ts         ← LLM call recorder
    └── providers/         ← AI SDK provider registry + factory
```

## Credits

The core idea — using an LLM to maintain a personal, append-only Markdown wiki with `[[wikilinks]]`, reviewed by a human, and queried back in chat — comes from Andrej Karpathy's gist **[Building a personal LLM-powered wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)**. This repo is one concrete take on that workflow with a UI, multi-provider support, and observability bolted on.

## License

Personal project — no license granted. Ask before redistributing.
