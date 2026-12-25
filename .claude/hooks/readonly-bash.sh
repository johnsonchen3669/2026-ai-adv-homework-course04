#!/usr/bin/env bash
# PreToolUse hook for reviewer subagents: allow only read-only Bash commands.
# Exit 2 blocks the tool call and shows stderr to the agent.
# File search and reading go through the Grep / Read tools; Bash is for git and gh queries.

cmd=$(jq -r '.tool_input.command // ""')

block() {
  echo "唯讀模式：$1。Bash 只能跑單一個 git diff/log/show/status/blame/grep 或 gh pr/issue/run 查詢；搜尋和讀檔請用 Grep、Read 工具。" >&2
  exit 2
}

# Chaining, pipes, redirects and substitution would let an allowed prefix smuggle a write.
if printf '%s' "$cmd" | grep -q '[;&|<>`$]' || [ "$(printf '%s' "$cmd" | wc -l)" -gt 0 ]; then
  block "不允許 ; & | < > \` \$ 或多行指令"
fi

# Flags that write files, run external programs, or never exit.
#   --output: git writes the diff to a file
#   -O / --open-files-in-pager: git grep runs a program on matching files
#   --ext-diff / --textconv: git runs configured external drivers
#   --watch: gh pr checks / gh run never exits
# git accepts unambiguous long-option prefixes (--open, --ext) and bundled short flags (-nO),
# so match prefixes and any short-flag cluster containing O.
if printf '%s' "$cmd" | grep -Eq -- '(^| )(--(ou|op|ex|te|wa)|-[A-Za-z]*O)'; then
  block "不允許會寫檔、執行外部程式或不會結束的參數"
fi

allow='^(git (diff|log|show|status|blame|grep|ls-files|rev-parse|merge-base)|gh (pr (view|diff|checks|list)|issue (view|list)|run (view|list)))( |$)'

if printf '%s' "$cmd" | grep -Eq "$allow"; then
  exit 0
fi

block "這個指令不在允許清單內"
