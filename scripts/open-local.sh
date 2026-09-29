#!/bin/zsh
set -eu

script_dir="${0:A:h}"
source "$script_dir/service-common.sh"
node_bin="$(budget_resolve_node)"
label='com.anthony.household-budget-dashboard'
service="gui/$(id -u)/$label"
plist="$HOME/Library/LaunchAgents/$label.plist"

if budget_port_is_open; then
  if budget_port_is_ours "$node_bin"; then
    exec /usr/bin/open 'http://127.0.0.1:4317/'
  fi
  print -u2 'Port 4317 belongs to another service. Close it before opening Household Budget Dashboard.'
  exit 1
fi

if [[ ! -f "$plist" ]]; then
  "$script_dir/install-local.sh"
elif ! /bin/launchctl print "$service" >/dev/null 2>&1; then
  /bin/launchctl bootstrap "gui/$(id -u)" "$plist"
else
  /bin/launchctl kickstart "$service"
fi

for attempt in {1..40}; do
  if budget_port_is_open; then
    if budget_port_is_ours "$node_bin"; then
      exec /usr/bin/open 'http://127.0.0.1:4317/'
    fi
    print -u2 'Port 4317 now belongs to another service. Household Budget Dashboard was not opened.'
    exit 1
  fi
  sleep 0.25
done

print -u2 'Household Budget Dashboard did not start. Check its local service log.'
exit 1
