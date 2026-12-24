#!/bin/zsh -l
set -e
cd "${0:A:h}"
if ! command -v node >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
fi
export PATH="$PATH:$HOME/.docker/bin:/opt/homebrew/bin:/usr/local/bin"
node wifi/install.mjs install
