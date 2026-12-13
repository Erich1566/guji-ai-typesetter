#!/usr/bin/env bash
# ==============================================================================
# 芸窗 · 古籍雕版重排系统 v2.0 —— 自动化清空历史版本并重建 GitHub 仓库脚本
# 适用环境：macOS / Linux / Windows Git Bash
#
# 功能：
#   1. 移除本地旧 .git 历史，初始化全新单提交 main 分支（v2.0 干净起点）
#   2. 强制推送至远程仓库 main 分支，彻底覆盖全部历史提交记录
#   3. 自动清理远程仓库中所有旧 Tags 与所有非 main 旧分支（如 master 等）
#   4. 如已安装并登录 GitHub CLI (gh)，可选同步清理所有旧 Releases
# ==============================================================================

set -euo pipefail

REPO_URL="https://github.com/Erich1566/guji-ai-typesetter.git"
BRANCH="main"
COMMIT_MSG="feat: release Yunchuang Guji AI Typesetter v2.0 (clean slate)"
AUTO_YES="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --repo)
      REPO_URL="$2"
      shift 2
      ;;
    --branch)
      BRANCH="$2"
      shift 2
      ;;
    --message|-m)
      COMMIT_MSG="$2"
      shift 2
      ;;
    --yes|-y)
      AUTO_YES="true"
      shift
      ;;
    -h|--help)
      echo "用法: bash scripts/reset_and_push.sh [--repo URL] [--branch main] [--message MSG] [--yes]"
      exit 0
      ;;
    *)
      echo "未知参数: $1" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_ROOT}"

echo "================================================================"
echo "  芸窗古籍重排系统 v2.0 —— 清空历史并强制推送"
echo "================================================================"
echo "项目目录: ${PROJECT_ROOT}"
echo "目标仓库: ${REPO_URL}"
echo "目标分支: ${BRANCH}"
echo ""
echo "⚠️  警告：此操作将永久删除远程仓库的全部历史提交、旧分支与旧标签！"

if [[ "${AUTO_YES}" != "true" ]]; then
  read -r -p "确认继续？请输入 YES 后按回车: " CONFIRM
  if [[ "${CONFIRM}" != "YES" ]]; then
    echo "已取消操作。"
    exit 0
  fi
fi

# 1. 清理本地旧 Git 历史并创建全新的单提交仓库
echo "[1/5] 初始化全新无历史 Git 仓库..."
rm -rf .git
git init -b "${BRANCH}"
git remote add origin "${REPO_URL}"

# 确保脚本可执行权限
chmod +x scripts/reset_and_push.sh

# 2. 添加全部 v2.0 文件并生成唯一初始提交
echo "[2/5] 添加 v2.0 全部文件并创建唯一初始提交..."
git add -A
git commit -m "${COMMIT_MSG}"

# 3. 强制推送至目标分支，彻底覆盖远程提交历史
echo "[3/5] 强制推送至 origin/${BRANCH}..."
git push --force --set-upstream origin "${BRANCH}"

# 4. 清理远程仓库中所有旧标签（Tags）
echo "[4/5] 扫描并删除远程所有历史标签 (Tags)..."
REMOTE_TAGS="$(git ls-remote --tags --refs origin | awk '{print $2}' | sed 's|refs/tags/||' || true)"
if [[ -n "${REMOTE_TAGS}" ]]; then
  while IFS= read -r tag; do
    [[ -z "${tag}" ]] && continue
    echo "  删除远程标签: ${tag}"
    git push origin --delete "refs/tags/${tag}" || true
  done <<< "${REMOTE_TAGS}"
else
  echo "  远程无历史标签。"
fi

# 5. 清理远程仓库中除目标分支外的所有旧分支（如 master、旧开发分支等）
echo "[5/5] 扫描并删除远程所有非 ${BRANCH} 的旧分支..."
REMOTE_BRANCHES="$(git ls-remote --heads origin | awk '{print $2}' | sed 's|refs/heads/||' || true)"
if [[ -n "${REMOTE_BRANCHES}" ]]; then
  while IFS= read -r br; do
    [[ -z "${br}" || "${br}" == "${BRANCH}" ]] && continue
    echo "  删除远程旧分支: ${br}"
    git push origin --delete "${br}" || true
  done <<< "${REMOTE_BRANCHES}"
fi

# 可选：若本机安装了 GitHub CLI (gh) 且已登录，清理历史 GitHub Releases
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  echo "[附加] 检测到已登录 GitHub CLI，正在清理旧 Releases..."
  REPO_SLUG="$(echo "${REPO_URL}" | sed -E 's|^https?://github.com/||; s|^git@github.com:||; s|\.git$||')"
  OLD_RELEASES="$(gh release list --repo "${REPO_SLUG}" --limit 100 --json tagName -q '.[].tagName' 2>/dev/null || true)"
  if [[ -n "${OLD_RELEASES}" ]]; then
    while IFS= read -r rel; do
      [[ -z "${rel}" ]] && continue
      echo "  删除旧 Release: ${rel}"
      gh release delete "${rel}" --repo "${REPO_SLUG}" --yes --cleanup-tag || true
    done <<< "${OLD_RELEASES}"
  else
    echo "  无旧 Releases 需要清理。"
  fi
fi

echo ""
echo "✅ 仓库已重置为 v2.0 唯一干净版本！GitHub Pages 将在数分钟内自动重新部署。"
