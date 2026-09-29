#!/bin/zsh
set -eu

script_dir="${0:A:h}"
source "$script_dir/service-common.sh"
project_dir="${script_dir:h}"
node_bin="$(budget_resolve_node)"
label='com.anthony.household-budget-dashboard'
service="gui/$(id -u)/$label"
plist="$HOME/Library/LaunchAgents/$label.plist"
logs="$HOME/Library/Logs/Household Budget Dashboard"

if budget_port_is_open && ! budget_port_is_ours "$node_bin"; then
  print -u2 'Port 4317 belongs to another service. Household Budget Dashboard was not installed.'
  exit 1
fi

if [[ ! -d "$project_dir/node_modules/tsx" || ! -f "$project_dir/dist/index.html" ]]; then
  print -u2 'Install dependencies and build Household Budget Dashboard before installing its service.'
  exit 1
fi

mkdir -p "$HOME/Library/LaunchAgents" "$logs"
chmod 700 "$logs"
touch "$logs/service.log"
chmod 600 "$logs/service.log"

temp_plist="${plist}.$$.tmp"
trap 'rm -f "$temp_plist"' EXIT
"$node_bin" "$script_dir/write-launchagent.mjs" "$temp_plist" "$project_dir" "$node_bin" "$logs/service.log"
/usr/bin/plutil -lint "$temp_plist" >/dev/null

# Only this app's own user LaunchAgent is stopped during an update.
if /bin/launchctl print "$service" >/dev/null 2>&1; then
  /bin/launchctl bootout "$service"
fi
mv "$temp_plist" "$plist"
chmod 600 "$plist"
/bin/launchctl bootstrap "gui/$(id -u)" "$plist"
print 'Household Budget Dashboard service installed for this Mac user.'
