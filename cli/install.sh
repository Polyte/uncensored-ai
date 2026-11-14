#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  zeu-cli — global installer
#  Usage:  bash cli/install.sh
# ─────────────────────────────────────────────────────────────
set -u

CLI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_NAME="zeu-cli"
USER_BIN="$HOME/.local/bin"

echo "==> Installing $BIN_NAME from: $CLI_DIR"

# 1) Try a normal global install
if npm install -g "$CLI_DIR" >/dev/null 2>&1; then
    echo "✔ Installed via npm (user scope)"
else
    # 2) Retry with sudo (system-wide node_modules may need root)
    echo "==> User-scope install failed, retrying with sudo..."
    if sudo npm install -g "$CLI_DIR" >/dev/null 2>&1; then
        echo "✔ Installed via sudo npm"
    else
        echo "⚠ npm global install unavailable — falling back to wrapper script"
    fi
fi

# 3) Guarantee the command exists on PATH
if command -v "$BIN_NAME" >/dev/null 2>&1; then
    echo "✔ $BIN_NAME is on PATH: $(command -v "$BIN_NAME")"
else
    echo "==> Creating wrapper in $USER_BIN"
    mkdir -p "$USER_BIN"
    cat > "$USER_BIN/$BIN_NAME" <<EOF
#!/usr/bin/env node
import("$CLI_DIR/agent.mjs");
EOF
    chmod +x "$USER_BIN/$BIN_NAME"
    echo "✔ Wrapper created at $USER_BIN/$BIN_NAME"
fi

# 4) Verify it runs
echo "==> Verifying..."
if command -v "$BIN_NAME" >/dev/null 2>&1; then
    "$BIN_NAME" --clear >/dev/null 2>&1 || true
    echo "✔ $BIN_NAME ready"
    echo ""
    echo "Usage:"
    echo "  $BIN_NAME --project /home/kali/Uncensored-ai            # interactive"
    echo "  $BIN_NAME --project /home/kali/Uncensored-ai --text \"hi\""
    echo "  $BIN_NAME --project /home/kali/Uncensored-ai --code \"fibonacci in python\""
    echo "  $BIN_NAME --project /home/kali/Uncensored-ai --agent \"create hello.py that prints hi\""
    echo "  $BIN_NAME --project /home/kali/Uncensored-ai --yes --agent \"...\"   # skip confirmations"
    echo "  $BIN_NAME --project /home/kali/Uncensored-ai --clear"
else
    echo "✘ Install failed — see errors above"
    exit 1
fi
