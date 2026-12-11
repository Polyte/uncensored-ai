# Zeu IDE

Zeu IDE is an Eclipse Theia application with its own name, settings, Electron identity, and a custom AI extension. Theia supplies the editor workbench and its standard developer tools; Zeu adds an AI chat agent, a Groq-compatible language model, web search/page tools, and optional MultiOn browser automation.

## Requirements

- Node.js 24 or newer
- Yarn Classic 1.22
- Linux desktop with X11 or Wayland for Electron; a modern browser for browser mode

From the repository root:

```sh
cd ide
yarn install
yarn build
yarn start:browser
```

Open `http://localhost:4321`. To run the Electron application, use `yarn start`. The default `yarn package` command builds the x86_64 Debian installer; use `yarn package:appimage` for an AppImage.

To build the 64-bit Debian installer, run `yarn package:deb` on an x86_64 Linux host. Install the generated package with:

```sh
sudo apt install ./app/dist/zeu-ide-0.1.1-amd64.deb
```

The package installs **Zeu IDE** in the desktop application menu. On first launch, set `GROQ_API_KEY` or configure another OpenAI-compatible provider in the IDE environment settings to enable the Zeu AI agent.

## Self-host with Docker

Docker Compose builds the production Theia bundle and runs it in a container. From `ide/`:

```sh
cp .env.example .env
# Add GROQ_API_KEY (or configure an OpenAI-compatible endpoint) in .env.
docker compose up --build
```

Open `http://localhost:4321`, then use **File → Open Workspace** and select `/workspace`. The default bind mount maps `ide/workspace/` on the host to `/workspace` in the container. Set `ZEU_WORKSPACE` to use another host directory and `ZEU_IDE_PORT` to change the local port. Theia settings and installed plugins persist in the `zeu-settings` volume.

The port binds to `127.0.0.1` by default. To use the IDE remotely, put it behind an authenticated TLS reverse proxy and configure its external URL; this container does not provide user accounts or remote authentication. Compose reads the supported AI keys from the ignored `ide/.env` file and forwards them only to the backend container. `.env.example` lists the supported variables.

## AI configuration

By default, set `GROQ_API_KEY` in the environment of the IDE backend to enable Zeu with Groq's `openai/gpt-oss-120b`. Additional keys named `GROQ_API_KEY_2`, `GROQ_API_KEY_3`, and so on are used for key rotation. To use another OpenAI-compatible chat-completions endpoint, set `ZEU_AI_BASE_URL`, `ZEU_AI_MODEL`, and `ZEU_AI_API_KEY`; add `_2`, `_3`, etc. to the key variable for rotation. An explicit endpoint can omit its API key for local servers such as Ollama. Optional `ZEU_AI_NAME`, `ZEU_AI_MAX_INPUT_TOKENS`, and `ZEU_AI_MAX_OUTPUT_TOKENS` configure the model's display name and token limits. `MULTION_API_KEY` enables browser automation. `TAVILY_API_KEY` and `BRAVE_API_KEY` enable those optional web search providers. Keys are read by backend services and must not be placed in frontend source or committed to Git.

The custom Zeu agent uses the configured OpenAI-compatible endpoint, which supports providers offering the OpenAI chat-completions API, including Groq, DeepSeek, and Ollama. The app also bundles Theia's separate OpenAI, Anthropic, Google, and Ollama integrations, which are configured through Theia's AI settings.

## Included workbench

The Theia application bundles Monaco editing, workspace and file management, terminal, Git/SCM, search, debugging, tasks, tests, notebooks, plugin support, and Theia AI features. Actual language intelligence and debugging depend on the relevant language servers, SDKs, debug adapters, and extensions being installed and configured for the workspace. The application does not bundle every language toolchain.

Use **Help → Check Installed Development Toolchains** to see which supported SDKs, compilers, package managers, and shells are available on the IDE host. The check runs fixed version commands and reports missing executables; it does not claim that a language server or debugger is configured.

The custom `zeu-ai` extension registers the Zeu chat agent and configurable OpenAI-compatible model. Zeu can inspect workspace files, search, view diagnostics, and propose edits through Theia's reviewable change sets, alongside `web_search`, `fetch_url`, and `browse_web`. It does not receive direct file-write or terminal-execution tools. Web search and page fetching use browser requests in browser mode; MultiOn automation runs through the backend and requires its API key. The separate built-in Theia Coder agent provides Theia's agent mode and its own permission flow.

## Project layout

- `zeu-ai/` — Theia frontend/backend extension and AI services
- `app/` — Theia application, feature selection, branding, and Electron packaging

The `electron-react-vite/` directory is an ignored local prototype. It is not included in the Theia build, Docker image, or supported IDE release.

## Build commands

```sh
yarn build:extension   # compile the Zeu extension
yarn build:app         # bundle the Theia application
yarn build             # both steps
yarn build:prod        # production bundle
yarn test:extension    # provider configuration tests
```

Electron packaging targets 64-bit Debian packages, with an optional Linux AppImage build. Cloud accounts/workspaces, database management, and Windows/macOS installers are not implemented in this workspace yet.
