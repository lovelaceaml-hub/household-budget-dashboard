#!/bin/zsh
set -eu
script_dir="${0:A:h}"
exec "$script_dir/start-local.sh"
