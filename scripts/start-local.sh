#!/bin/zsh
set -eu

project_dir="${0:A:h:h}"
node_bin=''

for candidate in "$HOME"/.nvm/versions/node/*/bin/node /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
  if [[ -x "$candidate" ]] && "$candidate" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)' >/dev/null 2>&1; then
    node_bin="$candidate"
    break
  fi
done

if [[ -z "$node_bin" ]]; then
  print -u2 'Node.js 24 or newer is required to start Household Budget Dashboard.'
  exit 1
fi

node_dir="${node_bin:h}"
npm_cli="$node_dir/../lib/node_modules/npm/bin/npm-cli.js"
if [[ ! -f "$npm_cli" ]]; then
  print -u2 'The Node.js installation is missing npm.'
  exit 1
fi

if [[ ! -d "$project_dir/node_modules" ]]; then
  print -u2 'Household Budget Dashboard dependencies are missing. Run the local installer first.'
  exit 1
fi

cd "$project_dir"
export PATH="$node_dir:$PATH"
export HOST='127.0.0.1'
export PORT='4317'
exec "$node_bin" "$npm_cli" start
