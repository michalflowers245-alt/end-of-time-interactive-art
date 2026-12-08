#!/bin/zsh
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  echo "需要 Node.js 22.12 或更新版本。安装后重新双击此文件。"
  read "?按回车关闭"
  exit 1
fi
node scripts/start.mjs
