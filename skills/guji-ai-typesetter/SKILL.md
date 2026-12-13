---
name: guji-ai-typesetter
description: 芸窗·古籍雕版重排系统 v2.0 自动化整理与排版工作流。支持百万字级长文本预处理、多编码读取、双行小字夹注与低格抬格标记、12 套历代善本预设匹配及 yunchuang-guji-project/v2 工程文件生成。
---

# 芸窗·古籍雕版重排技能 (v2.0)

## 适用场景
- 将现代纯文本、Markdown 或中华古诗词 JSON（含 `notes` 原注）整理为符合传统雕版古籍体例的标记源码。
- 为任意长度（十万字至百万字级）古籍文献自动匹配历代善本版式并导出 `.guji.json`（`yunchuang-guji-project/v2`），直接拖入网页版即可零损耗渲染与分册导出 PDF。

## 标记语法规范 (v2.0)
- `【小字夹注】`：双行小字夹注，支持跨行续排与「臣按：」「集解：」阴文墨围。
- `[眉批:评点文字]`：宽天头朱色眉批，超长自动向左折行。
- `[卷标:卷二]`（兼容 `[卷標:卷二]`）：强制换叶、更新版心卷次并重新从第一叶计页。
- `[换叶]` / `[换页]`：手动结束当前筒子页。
- `# 篇目大题` / `## 次级小标题`：篇题与小标题。
- `[低1]` ~ `[低4]` 或段首全角空格 `　`：低格缩进。
- `[齐脚]`：靠地脚齐底排印。
- `[平抬]` / `[挪抬]`：传统敬空抬格。
- `「专名」` / `《书名》`：直排左侧专名线与书名波浪线。

## 12 套内置历代善本预设
`song_sibu`（宋刻四部丛刊）、`siku_zhusi`（清乾隆四库全书朱丝栏 8×21 白口单朱鱼尾）、`ming_jiguge`（明崇祯毛晋汲古阁）、`qing_wuyingdian`（清武英殿聚珍版）、`ming_lingmin`（明万历凌闵朱墨套印）、`edo_kui`（日本江户魁本大字）、`ming_jiajing`（明嘉靖黑口双鱼尾）、`qing_langhuan`（清嘉庆琅嬛仙馆）、`tang_sutra`（唐人写经乌丝栏）、`indigo_gold`（磁青泥金写经）、`manuscript_jingchao`（明清精钞稿本）、`minguo_leadpress`（民国聚珍仿宋铅印）。

## 命令行用法
```bash
# 1. 预处理原稿（自动探测 UTF-8 / GB18030 / Big5，保护标签与小数点）
python3 scripts/preprocess_guji.py input.txt -o cleaned.txt --judou

# 2. 生成可直接拖入 Web 版的 v2.0 古籍工程
python3 scripts/auto_typeset.py cleaned.txt -o book.guji.json \
  --title "東坡先生詩" --author "〔宋〕蘇軾撰" --preset song_sibu
```
