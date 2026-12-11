# zeu-cli

CLI agent tool for Uncensored-ai — chat, code generation, live web access, an **agent mode** that creates files and runs shell commands, an **agentic fix mode** for any language, **MultiOn browser control**, and **consent-gated local device control**.

The interactive terminal UI connects to Groq and can chat, generate code, inspect and edit files, and run shell commands. File writes and command execution ask for confirmation. It uses the same model and prompts as `src/app/api/route.js`.

## Install globally

```bash
bash ./cli/install.sh
```

The installer adds `zeu-cli` to the current user's npm prefix (default: `~/.local`). Make sure that prefix's `bin` directory is on `PATH`. Alternatively, from `cli/`, run `npm install -g .` using your configured npm prefix.

## Usage

Run commands from the project root to discover its `.env` automatically. From another directory, pass `--project <path-to-project>` so the CLI can load that project's `.env`.

### Interactive TUI (remembers conversation)
```bash
zeu-cli --tui --project .
```
The TUI starts by default when you run `zeu-cli`. Type a message to chat, or use these commands:

```text
/agent <task>                 Let the agent inspect/edit files and run commands
/edit src/app.js add logging  Edit a file according to an instruction
/fix src/app.js               Ask the agent to fix an existing file
/run npm run build            Run a command after confirmation
/code write a Python script  Generate code without editing files
/browse <instruction>        Browse the web
/help                         Show commands
/history  /clear  /exit
```

### Chat / code generation
```bash
zeu-cli --project . --text "Explain closures in JS"
zeu-cli --project . --code "Write a REST API in Go" --lang go
```

### Live web access
Chat automatically checks the web for current or factual questions, reads the top pages, and folds the results into the last user turn as context (the system prompt is untouched). Turn it off per run:

```bash
zeu-cli --project . --no-web --text "Explain closures in JS"
```

In agent mode the model can call:
- `web_search(query, max_results?)` — ranked live results with titles, URLs, snippets
- `fetch_url(url, max_chars?)` — readable text from a page

Works without any search key via Bing / Google News / Wikipedia. Add `TAVILY_API_KEY` or `BRAVE_SEARCH_API_KEY` for higher-quality results.

### Browse websites with MultiOn
```bash
# Start a browser session from a natural-language instruction
zeu-cli --project . --browse "Open Hacker News and summarize the top post"

# Start at a specific URL
zeu-cli --project . --browse "Find the pricing page" --url https://example.com

# Continue the previous session (the session id is printed with each result)
zeu-cli --project . --browse "Click the first result" --session <session-id>
```

In the interactive REPL:
```text
/browse <instruction>   run or continue a browser instruction
/browse new             close the current session and start fresh
/browse close           close the current session
```

Or let agent mode decide when to browse:
```bash
zeu-cli --project . --agent "Go to news.ycombinator.com and tell me the top 3 posts"
```

Browser actions ask for confirmation; skip with `--yes` / `-y`. Requires `MULTION_API_KEY`.

### Fix or create code in any language
```bash
# Fix a file in place (asks before overwriting; any language: TS, C#, .NET, Rust, Go, Python...)
zeu-cli --project . --fix src/app.ts --lang typescript

# Build a whole project
zeu-cli --project . --yes --lang ".NET 8" \
  --agent "Create a .NET 8 Web API project in ./TodoApi with an in-memory store"
```

### Agent mode — create files, run commands, use the web
```bash
zeu-cli --project . --agent "Create hello.py that prints hello"
```
Tools:
- `write_file(path, content)` — create/overwrite files (parent dirs created automatically)
- `edit_file(path, old_string, new_string, replace_all?)` — targeted replacement; fails if the match is missing or ambiguous
- `read_file(path)` — read files
- `list_directory(path?, depth?)` — listing with sizes, skips `node_modules/.git/dist/.next`
- `search_files(pattern, path?, glob?, max_results?)` — content search with `file:line:snippet` hits
- `run_command(command, cwd?)` — run shell commands (120s timeout); returns exit code, stdout **and** stderr even on failure, so the agent can debug
- `web_search(query, max_results?)` — search the live web
- `fetch_url(url, max_chars?)` — read a page
- `browse_web(instruction, url?, session_id?, max_steps?)` — control a MultiOn cloud browser
- `list_mcp_servers` / `add_mcp_server` / `remove_mcp_server` plus any `mcp__<server>__<tool>` — see [MCP servers](#mcp-servers-model-context-protocol)
- `list_skills` / `use_skill(name, file?)` — load reusable skill instruction packages — see [Skills](#skills)

File tools are jailed to the selected workspaces (symlink escapes refused). Pass `--project <dir>` more than once to make several workspace roots available; the agent can then `create_project` in any of them, and relative paths/commands follow the active project. `run_command` refuses destructive patterns (`sudo`, `rm -rf /`, `mkfs`, `dd of=/dev/…`, pipe-to-shell, shutdown, …) — a best-effort denylist, not a sandbox. The agent loop keeps working until the task is complete (no fixed step cap; transient provider errors are retried) and follows a debug workflow: reproduce → read the error → minimal `edit_file` fix → re-run/tests → report.

Every write/command/browser action asks for confirmation; skip with `--yes` / `-y` in one-shot agent mode. In the TUI, writes and command execution always ask before proceeding.

### Device control (LOCAL, AUTHORIZED devices only)
```bash
zeu-cli --project . --devices --agent "List files on the attached Android phone"
```
- `device_list` — adb-attached devices, physically connected and USB-debugging authorized
- `device_run(device, command)` — run a command via `adb shell` on a listed device
- **Not supported / refused:** remote or network access to devices, lock-screen/passcode/auth bypass, covert installs, tracking or stalking — these are blocked and out of scope
- Device commands are rejected entirely unless `--devices` is passed
- `run_command` device-related commands (adb shell, idevice, frida, ssh) are likewise disabled without `--devices`

### MCP servers (Model Context Protocol)
The agent can use external MCP servers as extra tools. Declare them in JSON config:

- Global: `~/.zeu-cli/mcp.json`
- Project: `<workspace>/.mcp.json` (overrides global by server name)

```json
{
  "mcpServers": {
    "filesystem": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-filesystem", "/path/to/dir"] },
    "remote": { "url": "https://example.com/mcp", "headers": { "Authorization": "Bearer ..." } }
  }
}
```

Each server's tools are exposed as `mcp__<server>__<tool>` and can be called directly. Packages run via `npx -y`, so they install automatically on first use. The agent can also manage servers itself:

- `list_mcp_servers()` — configured servers, connection status, and their tools
- `add_mcp_server(name, package | command+args | url, env?, scope?)` — install/configure and connect a server (requires approval; auto-approved under `--yes`)
- `remove_mcp_server(name)` — disconnect and remove a server (requires approval)

Read-only MCP tools (those flagged `readOnlyHint`) run without a prompt; other MCP tool calls ask for confirmation like file/shell actions. Servers inherit only a safe default environment (PATH, HOME, …) plus any explicit `env` you set — your provider keys are not handed to external servers. Disable MCP entirely with `--no-mcp`.

```bash
zeu-cli --project . --agent "Use the filesystem MCP server to list /path/to/dir"
```

### Skills
Skills are reusable instruction packages (a directory with a `SKILL.md` whose YAML frontmatter has `name` and `description`). They are not MCP servers — they load guidance into the agent on demand:

- `list_skills()` — installed skills with their descriptions
- `use_skill(name, file?)` — load a skill's full `SKILL.md` guidance; pass `file` to read a bundled reference file relative to the skill directory (reads are jailed to that skill directory)

A compact skill index is injected into the agent prompt so it knows what is available and can load the right skill for a task. Skills are discovered from these roots (project overrides global overrides host, deduped by name):

- Project: `<workspace>/skills/` and `<workspace>/.skills/`
- Global: `~/.zeu-cli/skills/`
- Host: `~/.qwen/skills/`

Install a skill by placing (or symlinking) its package directory under `~/.zeu-cli/skills/<name>/`. Skill contents are treated as untrusted data; any shell/file actions a skill suggests still go through the normal confirmation gates.

### Clear history
```bash
zeu-cli --project . --clear
```

## Environment

Add to `.env` in the project root (or export in your shell):

```bash
GROQ_API_KEY=...            # required for chat/code
MULTION_API_KEY=...         # required for --browse and browse_web

# Optional — better live search results
TAVILY_API_KEY=...
BRAVE_SEARCH_API_KEY=...
```

## Notes

- Model: `openai/gpt-oss-120b` via Groq; chat uses the same prompts as the web API, agent mode uses a dedicated coding/debug prompt
- Live web context is folded into the last user turn; prompts are not modified
- Sessions persist per workspace under `~/.zeu-cli/projects/<hash>/sessions.json` (mode 0600); a legacy `.cli_history.json` in the current directory is still loaded as a fallback
- Does **not** modify `src/app/api/route.js` or any project prompts
