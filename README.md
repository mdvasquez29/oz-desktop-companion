# Oz · a local-first desktop companion

An animated macOS companion built with Electron, React and SQLite. Oz can remember explicit facts, learn phrases, organize tasks, keep editable notes and surface reminders without a model or an account. The engineering question: which requests benefit from generation, and which should produce predictable changes in a database?

## Architecture

React UI → restricted preload bridge → validated Electron IPC → deterministic routing → local SQLite stores or explicitly requested model inference. See [the architecture guide](docs/ARCHITECTURE.md).

## Run from source

Use a Mac with a graphical login. Target: Apple silicon, Node **24** (tested with 24.15.0), npm 11. Use Node 24 for both installation and startup; Node 26 left the Electron runtime incomplete in a local trial. From the project root:

```sh
node -v
npm ci --no-audit --no-fund
npm run demo
```

Installation needs network access and Electron's install script. If your npm blocks that script, review the locked Electron dependency, then run `node node_modules/electron/install.js` under Node 24. No dev server, account, API key, or .env file is needed. Quit via the Oz menu-bar icon or Cmd-Q with Oz focused. Closing a window is not quitting.

## A one-minute demo

The video demonstration can be reproduced with:

| Command | Result |
| --- | --- |
| Hi Oz | Greets the configured profile name (Alex in a fresh demo) |
| Check connections | Explains simulated services and active local tools |
| Check my inbox | Shows one fictional email from Jordan at Example Studio |
| Suggest a reply to email 1 | Shows a labeled preset draft, not an AI-generated reply |
| Oz dance | Plays the dance animation |

The inbox and draft are deterministic fixtures, not Gmail access. “Send it” sends nothing. Names come from the local profile; use “My name is Taylor” to change yours. No recording user's profile is distributed.

On first launch in each profile, Oz introduces its abilities. Type **help** or **What can you do?** anytime, or use Settings → **What can Oz do?**. Settings also explains the original prototype and the public edition's boundaries.

1. Type **Brief me**. The gallery calendar and studio email are labeled fictional fixtures. Tasks come from the actual database.
2. Complete a task and repeat the brief. Add a note using Notes.
3. Type **Remember that the kiosk is purple**, then **What do you remember about the kiosk?**
4. Type **If I say opening night, say Welcome**. Then try **opening night**.
5. Type **Oz dance**, then **Remind me in one minute to check the proof**. Leave Oz running. The demo reminder appears in the app.

Demo seeds Alex's exhibition workspace once per profile; changes persist. No live accounts or model calls. It uses actual rules, not canned responses presented as AI. A new day can have no due tasks. See [manual checks](docs/TESTING.md).

## Local mode and models

`npm start` opens a separate, initially empty profile. Without an explicit prefix, messages stay in the local router. Optional single-turn questions:

- `/local Explain parallax` calls a separately running Ollama service on loopback port 11434. Default model: gemma3:1b. Install the model separately.
- `/gemini Explain parallax` sends that question and the Oz persona to Google. Supply GEMINI_API_KEY in the launching process environment. GEMINI_MODEL overrides gemini-2.5-flash. Availability, pricing and quotas depend on the provider. Never paste a key into chat or commit it. The example file lists names only; no automatic .env loading.

Both model paths are text-only. No automatic fallback, tools, shared history, or implicit cloud retrieval. Intent recognition is approximate; check created dates. No Gmail, live calendar, browser automation, permanent deletion guarantee or model training.

## Developer checks

```sh
npm test
npm run lint
npm run build
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron . --smoke
env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/electron . --demo --smoke
```

The smoke checks run real windows in separate temporary profiles. This release is source-only. Installer tooling was removed to avoid vulnerable optional build dependencies. No notarized installer is provided.

[Architecture and animations](docs/ARCHITECTURE.md) · [Privacy](PRIVACY.md) · [Asset provenance and rights](ASSETS.md) · [Dependency notices](THIRD_PARTY_NOTICES.md)

Software: [MIT](LICENSE). The blue character was generated with ChatGPT; artwork is separately documented in [ASSETS.md](ASSETS.md), not covered by a claim of exclusive ownership.
