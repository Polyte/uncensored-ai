# zeu-cli

CLI agent tool for Uncensored-ai — chat, code generation, an **agent mode** that creates files and runs shell commands, an **agentic fix mode** for any language, and **consent-gated local device control**.

Connects directly to the Groq API (same model and prompts as `src/app/api/route.js`) without modifying any existing project files.

## Install globally

```bash
bash /home/kali/Uncensored-ai/cli/install.sh
```

## Usage

All commands need `--project /home/kali/Uncensored-ai` when run from outside the project folder.

### Interactive chat (remembers conversation)
```bash
zeu-cli --project /home/kali/Uncensored-ai
```
Inside the REPL: `/exit`, `/quit`, `/clear`, `/history`, `/code <prompt>`, `/agent <task>`, `/fix <file>`

### Chat / code generation
```bash
zeu-cli --project /home/kali/Uncensored-ai --text "Explain closures in JS"
zeu-cli --project /home/kali/Uncensored-ai --code "Write a REST API in Go" --lang go
```

### Fix or create code in any language
```bash
# Fix a file in place (asks before overwriting; any language: TS, C#, .NET, Rust, Go, Python...)
zeu-cli --project /home/kali/Uncensored-ai --fix src/app.ts --lang typescript

# Build a whole project
zeu-cli --project /home/kali/Uncensored-ai --yes --lang ".NET 8" \
  --agent "Create a .NET 8 Web API project in ./TodoApi with an in-memory store"
```

### Agent mode — create files & run commands
```bash
zeu-cli --project /home/kali/Uncensored-ai --agent "Create hello.py that prints hello"
```
Tools:
- `write_file(path, content)` — create/overwrite files
- `read_file(path)` — read files
- `run_command(command, cwd?)` — run shell commands (120s timeout)

Every write/command asks for confirmation; skip with `--yes` / `-y`.

### Device control (LOCAL, AUTHORIZED devices only)
```bash
zeu-cli --project /home/kali/Uncensored-ai --devices --agent "List files on the attached Android phone"
```
- `device_list` — adb-attached devices, physically connected and USB-debugging authorized
- `device_run(device, command)` — run a command via `adb shell` on a listed device
- **Not supported / refused:** remote or network access to devices, lock-screen/passcode/auth bypass, covert installs, tracking or stalking — these are blocked and out of scope
- Device commands are rejected entirely unless `--devices` is passed
- `run_command` device-related commands (adb shell, idevice, frida, ssh) are likewise disabled without `--devices`

### Clear history
```bash
zeu-cli --project /home/kali/Uncensored-ai --clear
```

## Notes

- Model: `openai/gpt-oss-120b` via Groq; same system prompts as the web API
- History persists in `.cli_history.json` in the current directory
- Does **not** modify `src/app/api/route.js` or any project prompts
