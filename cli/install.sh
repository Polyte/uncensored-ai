#!/usr/bin/env bash
# Install zeu-cli into the current user's npm prefix without requiring sudo.
set -euo pipefail

CLI_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_NAME="zeu-cli"
USER_PREFIX="${NPM_CONFIG_PREFIX:-$HOME/.local}"
USER_BIN="$USER_PREFIX/bin"

if ! command -v npm >/dev/null 2>&1; then
    echo "npm is required to install $BIN_NAME. Install Node.js and npm, then retry." >&2
    exit 1
fi

echo "==> Installing $BIN_NAME into $USER_PREFIX"
npm install --global --prefix "$USER_PREFIX" "$CLI_DIR"

if [[ ! -x "$USER_BIN/$BIN_NAME" ]]; then
    echo "Installation completed, but $USER_BIN/$BIN_NAME was not created." >&2
    exit 1
fi

echo "==> Verifying $BIN_NAME"
"$USER_BIN/$BIN_NAME" --help >/dev/null
echo "✔ $BIN_NAME is installed at $USER_BIN/$BIN_NAME"

case ":${PATH}:" in
    *":$USER_BIN:"*) ;;
    *)
        echo "Add this directory to your PATH to run $BIN_NAME by name:"
        echo "  export PATH=\"$USER_BIN:\$PATH\""
        ;;
esac

echo "Usage examples (run from your project root):"
echo "  $BIN_NAME --tui"
echo "  Then use /edit <file> <instruction> or /run <command> inside the TUI"
echo "  $BIN_NAME --agent \"Create hello.py that prints hello\""
echo "  $BIN_NAME --browse \"Open example.com and summarize it\""
