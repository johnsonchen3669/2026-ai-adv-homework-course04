#!/usr/bin/env bash
# PreToolUse hook for reviewer subagents: allow only read-only Bash commands.
# Exit 2 blocks the tool call and shows stderr to the agent.

cmd=$(jq -r '.tool_input.command // ""')

# Reject chaining, pipes, redirects and substitution so an allowed prefix can't smuggle a write.
if printf '%s' "$cmd" | grep -q '[;&|<>`$]' || [ "$(printf '%s' "$cmd" | wc -l)" -gt 0 ]; then
  echo "唯讀模式：不允許 ; & | < > \` \$ 或多行指令，請一次跑一個唯讀指令。" >&2
  exit 2
fi

# git diff/log/show --output=<file> writes to disk.
if printf '%s' "$cmd" | grep -q -- '--output'; then
  echo "唯讀模式：不允許 --output。" >&2
  exit 2
fi

allow='^(git (diff|log|show|status|blame|grep|ls-files|rev-parse|merge-base)|gh (pr (view|diff|checks|list)|issue (view|list)|run (view|list))|ls|cat|head|tail|wc|grep|rg)( |$)'

if printf '%s' "$cmd" | grep -Eq "$allow"; then
  exit 0
fi

echo "唯讀模式：只允許 git diff/log/show/status/blame/grep、gh pr/issue/run 查詢與檔案讀取指令。" >&2
exit 2
