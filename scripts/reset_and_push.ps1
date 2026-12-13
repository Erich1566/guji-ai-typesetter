<#
.SYNOPSIS
  芸窗 · 古籍雕版重排系统 v2.0 —— Windows PowerShell 自动化清空历史版本并重建 GitHub 仓库脚本
.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts/reset_and_push.ps1
  powershell -ExecutionPolicy Bypass -File scripts/reset_and_push.ps1 -Yes
#>

param(
  [string]$RepoUrl = "https://github.com/Erich1566/guji-ai-typesetter.git",
  [string]$Branch = "main",
  [string]$Message = "feat: release Yunchuang Guji AI Typesetter v2.0 (clean slate)",
  [switch]$Yes
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Resolve-Path (Join-Path $ScriptDir "..")
Set-Location $ProjectRoot

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  芸窗古籍重排系统 v2.0 —— 清空历史并强制推送" -ForegroundColor Cyan
Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "项目目录: $ProjectRoot"
Write-Host "目标仓库: $RepoUrl"
Write-Host "目标分支: $Branch"
Write-Host ""
Write-Host "警告：此操作将永久删除远程仓库的全部历史提交、旧分支与旧标签！" -ForegroundColor Yellow

if (-not $Yes) {
  $confirm = Read-Host "确认继续？请输入 YES 后按回车"
  if ($confirm -ne "YES") {
    Write-Host "已取消操作。"
    exit 0
  }
}

Write-Host "[1/5] 初始化全新无历史 Git 仓库..." -ForegroundColor Green
if (Test-Path ".git") {
  Remove-Item -Recurse -Force ".git"
}
git init -b $Branch
git remote add origin $RepoUrl

Write-Host "[2/5] 添加 v2.0 全部文件并创建唯一初始提交..." -ForegroundColor Green
git add -A
git commit -m $Message

Write-Host "[3/5] 强制推送至 origin/$Branch..." -ForegroundColor Green
git push --force --set-upstream origin $Branch

Write-Host "[4/5] 扫描并删除远程所有历史标签 (Tags)..." -ForegroundColor Green
$tagLines = git ls-remote --tags --refs origin
foreach ($line in $tagLines) {
  if ($line -match "refs/tags/(.+)$") {
    $tagName = $Matches[1].Trim()
    if ($tagName) {
      Write-Host "  删除远程标签: $tagName"
      git push origin --delete "refs/tags/$tagName"
    }
  }
}

Write-Host "[5/5] 扫描并删除远程所有非 $Branch 的旧分支..." -ForegroundColor Green
$headLines = git ls-remote --heads origin
foreach ($line in $headLines) {
  if ($line -match "refs/heads/(.+)$") {
    $brName = $Matches[1].Trim()
    if ($brName -and $brName -ne $Branch) {
      Write-Host "  删除远程旧分支: $brName"
      git push origin --delete $brName
    }
  }
}

# 可选：若安装了 GitHub CLI (gh) 且已登录，同步清理旧 Releases
$ghCmd = Get-Command gh -ErrorAction SilentlyContinue
if ($ghCmd) {
  gh auth status *> $null
  if ($LASTEXITCODE -eq 0) {
    Write-Host "[附加] 检测到已登录 GitHub CLI，正在清理旧 Releases..." -ForegroundColor Green
    $slug = $RepoUrl -replace "^https?://github\.com/", "" -replace "^git@github\.com:", "" -replace "\.git$", ""
    $releases = gh release list --repo $slug --limit 100 --json tagName -q ".[].tagName" 2>$null
    foreach ($rel in $releases) {
      if ($rel) {
        Write-Host "  删除旧 Release: $rel"
        gh release delete $rel --repo $slug --yes --cleanup-tag
      }
    }
  }
}

Write-Host ""
Write-Host "完成！仓库已重置为 v2.0 唯一干净版本，GitHub Pages 将自动重新部署。" -ForegroundColor Green
