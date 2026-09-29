#!/bin/zsh

budget_resolve_node() {
  local candidate
  for candidate in "${BUDGET_NODE_BIN:-}" "$HOME"/.nvm/versions/node/*/bin/node(N) /opt/homebrew/bin/node /usr/local/bin/node /usr/bin/node; do
    if [[ -n "$candidate" && -x "$candidate" ]] && "$candidate" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)' >/dev/null 2>&1; then
      print -r -- "$candidate"
      return 0
    fi
  done
  print -u2 'Node.js 24 or newer is required for Household Budget Dashboard.'
  return 1
}

budget_port_is_open() {
  /usr/bin/nc -z -G 1 127.0.0.1 4317 >/dev/null 2>&1
}

budget_port_is_ours() {
  local node_bin="$1" response
  response="$(/usr/bin/curl --noproxy '*' --silent --fail --max-time 2 -H 'Host: 127.0.0.1:4317' http://127.0.0.1:4317/api/health 2>/dev/null)" || return 1
  print -rn -- "$response" | "$node_bin" -e '
    let body="";
    process.stdin.on("data", chunk => body += chunk);
    process.stdin.on("end", () => {
      try {
        const value = JSON.parse(body);
        process.exit(value.service === "household-budget-dashboard" && value.version === 1 ? 0 : 1);
      } catch { process.exit(1); }
    });
  ' >/dev/null 2>&1
}
