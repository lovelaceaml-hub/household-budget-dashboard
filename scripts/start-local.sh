#!/bin/zsh
set -eu

script_dir="${0:A:h}"
source "$script_dir/service-common.sh"
node_bin="$(budget_resolve_node)"
project_dir="${script_dir:h}"

if [[ ! -d "$project_dir/node_modules/tsx" || ! -f "$project_dir/dist/index.html" ]]; then
  print -u2 'Household Budget Dashboard is not installed and built.'
  exit 1
fi

cd "$project_dir"
export PATH="${node_bin:h}:$PATH"
export HOST='127.0.0.1'
export PORT='4317'
unset BUDGET_OPEN_BROWSER
exec "$node_bin" --import tsx src/server/main.ts
