#!/usr/bin/env bash
# Blocks destructive shell commands for agents in this repo (BLUEPRINT §11.4, §14).
# A human can still run them directly. Exit code 2 = block and show the reason to Claude.
cmd=$(python3 -c 'import sys,json; print(json.load(sys.stdin).get("tool_input",{}).get("command",""))')
shopt -s nocasematch
patterns=(
  'drop[[:space:]]+(table|schema|database)'
  'truncate[[:space:]]'
  'delete[[:space:]]+from[[:space:]]+[a-z_."]+[[:space:]]*;?[[:space:]]*$'
  'rm[[:space:]]+-[a-z]*r[a-z]*f|rm[[:space:]]+-[a-z]*f[a-z]*r'
  'git[[:space:]]+push[[:space:]].*(--force|-f([[:space:]]|$))'
  'git[[:space:]]+reset[[:space:]]+--hard'
  'supabase[[:space:]]+db[[:space:]]+(reset|push)'
  'drizzle-kit[[:space:]]+(push|drop)'
  'fly[[:space:]]+(apps[[:space:]]+destroy|secrets[[:space:]]+(set|unset))'
  'vercel[[:space:]]+(env[[:space:]]+(rm|add)|remove|--prod)'
)
for p in "${patterns[@]}"; do
  if [[ "$cmd" =~ $p ]]; then
    echo "Blocked by .claude/hooks/block-destructive.sh: this command is destructive or touches production (matched: $p). Ask the user to run it or approve it explicitly." >&2
    exit 2
  fi
done
exit 0
