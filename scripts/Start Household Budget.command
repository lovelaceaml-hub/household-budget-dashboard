#!/bin/zsh
set -eu
script_dir="${0:A:h}"
export BUDGET_OPEN_BROWSER=1
exec "$script_dir/start-local.sh"
