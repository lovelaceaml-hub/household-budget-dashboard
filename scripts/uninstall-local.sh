#!/bin/zsh
set -eu

label='com.anthony.household-budget-dashboard'
service="gui/$(id -u)/$label"
plist="$HOME/Library/LaunchAgents/$label.plist"
if /bin/launchctl print "$service" >/dev/null 2>&1; then
  /bin/launchctl bootout "$service"
fi
if [[ -f "$plist" ]]; then
  rm "$plist"
fi
print 'Household Budget Dashboard service removed. Local financial data was kept.'
