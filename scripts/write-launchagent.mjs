import { writeFileSync } from 'node:fs';

const [destination, projectDir, nodePath, logPath] = process.argv.slice(2);
if (!destination || !projectDir || !nodePath || !logPath) process.exit(2);

const xml = (value) => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const string = (value) => `<string>${xml(value)}</string>`;
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key>${string('com.anthony.household-budget-dashboard')}
<key>ProgramArguments</key><array>${string('/bin/zsh')}${string(`${projectDir}/scripts/start-local.sh`)}</array>
<key>WorkingDirectory</key>${string(projectDir)}
<key>EnvironmentVariables</key><dict><key>BUDGET_NODE_BIN</key>${string(nodePath)}</dict>
<key>RunAtLoad</key><true/>
<key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>30</integer>
<key>StandardOutPath</key>${string(logPath)}
<key>StandardErrorPath</key>${string(logPath)}
</dict></plist>
`;
writeFileSync(destination, plist, { flag: 'wx', mode: 0o600 });
