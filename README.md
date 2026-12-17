<div align="center">

<img src="./assets/logo.png" alt="芸窗 · 古籍雕版重排系统 Logo" width="108" />

# 芸窗 · 古籍雕版重排系统

**Yunchuang Guji AI Typesetter**

*零后端 · 单文件可离线 · 百万字级纯前端古籍雕版重排与线装书 PDF 生成引擎*

<p>
  <a href="https://erich1566.github.io/guji-ai-typesetter/">
    <img src="https://img.shields.io/badge/在线体验-Live%20Demo-8c231c?style=for-the-badge&logo=googlechrome&logoColor=white" alt="在线体验" />
  </a>
  <a href="https://github.com/Erich1566/guji-ai-typesetter/stargazers">
    <img src="https://img.shields.io/github/stars/Erich1566/guji-ai-typesetter?style=for-the-badge&color=8a6d3b&label=Stars" alt="GitHub Stars" />
  </a>
  <a href="#开源协议">
    <img src="https://img.shields.io/badge/License-MIT-26352e?style=for-the-badge" alt="MIT License" />
  </a>
  <img src="https://img.shields.io/badge/Version-v2.1.0-1c2b3a?style=for-the-badge" alt="Version 2.1.0" />
  <img src="https://img.shields.io/badge/Engine-百万字级零截断-5c4328?style=for-the-badge" alt="百万字级零截断" />
</p>

<p>
  <a href="https://erich1566.github.io/guji-ai-typesetter/"><strong>立即在线排印</strong></a>
  &nbsp;·&nbsp;
  <a href="#核心特性">核心特性</a>
  &nbsp;·&nbsp;
  <a href="#十二套历代善本预设">十二善本预设</a>
  &nbsp;·&nbsp;
  <a href="#古籍排版标记语法">标记语法</a>
  &nbsp;·&nbsp;
  <a href="#百万字级性能压测">性能实测</a>
  &nbsp;·&nbsp;
  <a href="#快速开始与命令行工具">本地与 CLI</a>
  &nbsp;·&nbsp;
  <a href="#发展路线图">路线图</a>
</p>

</div>

---

> **「一窗明月，万卷芸香。」**  
> **芸窗（Yunchuang）** 是一款面向古籍爱好者、文史研究者与独立出版人的开源雕版重排工作台。无需安装 TeX 宏包、无需配置服务器，打开浏览器或双击单个 `index.html`，30 秒即可将任意纯文本、家谱、诗集或数十万字典籍排印为博物馆善本级的线装书与高清可印刷 PDF。

---

## 为什么选择芸窗？

| 维度 | 传统专业排版（InDesign / LuaTeX） | 通用网页竖排工具 | **芸窗 · 古籍雕版重排系统 v2.1** |
| :--- | :--- | :--- | :--- |
| **上手门槛** | 需配置宏包、脚本与复杂样式 | 仅支持简单竖排 | **双模式渐进设计**：快速模式 6 张风格卡 30 秒出善本，专家模式精细微调 |
| **长书容量** | 依赖本地算力与编译耗时 | 通常数千至数万字即卡顿 | **百万字级零截断**：100 万字实时分页约 0.65–1.0 秒，支持自动分册导出 |
| **雕版考据** | 需手工编写复杂宏定义 | 缺少传统版式部件 | **12 套历代善本预设**：双行夹注、阴文墨围、白口/黑口、花口鱼尾、天七地三 |
| **所见即所得** | 编译后预览 | 截图易模糊错位 | **DOM 预览与高清 Canvas 100% 一致**，直出高清 PNG 与印刷级 PDF |
| **部署与隐私** | 桌面重型软件 | 常依赖云端服务器 | **纯静态单文件**，数据与草稿仅存本机 IndexedDB，离线亦可使用 |

---

## 核心特性

### 1. 百万字级零截断排版引擎
- **全本导入无上限**：支持 `.txt` / `.md` / `.json` / `.guji.json` 整本拖拽导入，彻底取消殆知阁与中华古诗词在线语料库的字数与卷册截断限制。
- **丝滑编辑与增量渲染**：共享冻结单元格结构 + IME 中文输入法防抖 + 视觉样式与分页计算解耦；「全书纵览」采用 `IntersectionObserver` 每批 12 叶增量懒加载，大部头典籍翻叶与调色零卡顿。
- **内存安全自动分册 PDF**：支持按「全书 / 当前卷 / 当前叶 / 自定义叶码范围」导出，并可设定每册上限叶数（默认 100 叶自动拆册）与实时中止，杜绝超长古籍导出崩溃。
- **防丢与容错保障**：内置 IndexedDB 百万字级本地自动存档、50 步文本撤销/重做（`Ctrl+Z` / `Ctrl+Shift+Z`）、查找替换、安全简转繁（规避 `云/后/发/历/干/复/里/面` 歧义陷阱）与完整无损 `yunchuang-guji-project/v2` 工程格式。

### 2. 博物馆级传统雕版考据（DOM ↔ Canvas 100% 一致）
- **地道雕版结构**：严格还原 **天七地三** 宽天头、左右双边 / 四周双边 / 四周单边 / 无边栏、白口 / 细黑口 / 大黑口、单黑鱼尾 / 单朱鱼尾 / 双对鱼尾 / 双顺鱼尾 / 花口鱼尾、乌丝栏 / 朱丝栏 / 泥金栏与刻工记名。
- **专业古籍排印细则**：支持双行小字夹注跨行续排、注家标签「**阴文墨围**」（黑底白字）、超长朱色眉批自动向左折行、避头句读悬垂与行首标点回溯、`[低1]~[低4]` 低格缩进、`[齐脚]` 齐底排印、`[平抬]` / `[挪抬]` 敬空，以及 **CJK 扩展 B–G 生僻字** 完整切分不乱码。
- **全套线装装帧**：内置竹纸、宣纸、麻纸、磁青泥金纸、素白纸 5 种纸质，支持四眼/六眼/蝴蝶装订、包角、题签样式与压脚印，封面与牌记随书名自动联动。

### 3. 普通人 30 秒出善本，专家可精细校勘
- **快速排印模式**：默认呈现 6 套可视化博物馆风格卡、三步上手引导、「新建空白书」、一键选纸与疏密调节，零排版基础也能一次成型。
- **专家精校模式**：随时切入展开完整行款、版心、夹注、全元素自定义配色与封面牌记控制；19 款古典字体改为**按需懒加载**（首屏仅预载思源宋体繁体与霞鹜文楷繁体，兼顾极速首屏与丰富字库），亦支持上传本地 `.ttf` / `.otf` / `.woff2` 字体。

### 4. AI 长文本无损分块 & 开放典籍库直连
- **兼容主流大模型**：支持 DeepSeek、OpenAI、通义千问、智谱 GLM 及本地 Ollama（OpenAI 兼容协议），密钥仅保存在本机浏览器（可选仅当前会话生效）。
- **无损分块整理**：支持「全文 / 选中文本 / 当前卷」作用域，按段边界每 3,000 字自动分块执行双行夹注分离、专名书名标引、眉批生成与自定义指令，附实时进度条、随时中止与一键撤销。
- **v2.1 · 内置语法规范基座 System Prompt**：完整芸窗排版语法规范在每次 AI 标校（内置或自定义）时自动注入 System Prompt 顶部，确保输出 100% 符合排版引擎语法；AI 返回自动清洗代码围栏，杜绝格式污染。
- **v2.1 · 8 项专业校勘指令预设**：诗词体例精排、经史三家注标校、专名书名全标引、白文断句加句读、智能分卷与书耳、朱笔天头眉批、括号注转双行夹注、传统抬格与敬空，点选一键填入，并支持自建常用预设本地保存。
- **在线语料直连**：内置 [殆知阁古代文献库](https://github.com/garychowcmu/daizhigev20) 与 [中华古诗词数据库](https://github.com/chinese-poetry/chinese-poetry) 浏览与全本一键载入。
- **v2.1 · 语料智能分割引擎**：长文本按卷 / 回 / 篇 / 章标题智能分割，或按字数、空行、序号区间、自定义正则切分；古诗词库支持按诗人 / 作者分组与关键词、序号条件筛选，按需截取后一键导入工作台，并可保存常用分割规则复用。

---

## 十二套历代善本预设

| 预设代号 | 版本名称 | 半叶行款 | 版口与鱼尾 | 纸色与栏格 | 推荐体裁 |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `song_sibu` | **四部丛刊景印宋刻本** | 9 行 × 18 字 | 白口 · 单黑鱼尾 | 竹纸 · 乌丝栏 · 左右双边 | 诗文别集、百搭首选 |
| `siku_zhusi` | **钦定四库全书本** | 8 行 × 21 字 | 白口 · 单朱鱼尾 | 宣纸 · 朱丝栏 · 四周双边 | 经史大典、家谱宗谱 |
| `ming_jiguge` | **明末汲古阁精刻本** | 9 行 × 19 字 | 白口 · 单黑鱼尾 | 竹纸 · 乌丝栏 · 四周单边 | 词曲丛书、史部善本 |
| `qing_wuyingdian` | **清乾隆武英殿聚珍版** | 9 行 × 21 字 | 白口 · 单黑鱼尾 | 宣纸 · 乌丝栏 · 四周双边 | 官修典籍、端庄正史 |
| `ming_lingmin` | **明万历 · 凌闵朱墨套印评点本** | 9 行 × 19 字 | 白口 · 单黑鱼尾 | 宣纸 · 无竖栏 · 朱笔评点 | 读书评点、古文选本 |
| `edo_kui` | **魁本大字五经本** | 7 行 × 14 字 | 大黑口 · 双鱼尾 | 宣纸 · 乌丝栏 · 四周双边 | 诵读本、启蒙读物 |
| `ming_jiajing` | **明嘉靖壬子董氏刻本** | 10 行 × 19 字 | 白口 · 单黑鱼尾 | 竹纸 · 乌丝栏 · 四周单边 | 子部诸子、复古明刻 |
| `qing_langhuan` | **明清大黑口藏板本** | 9 行 × 18 字 | 大黑口 · 双鱼尾 | 竹纸 · 乌丝栏 · 四周双边 | 藏板旧刻、复古大黑口 |
| `tang_sutra` | **唐人写经卷子本** | 10 行 × 17 字 | 白口 · 无鱼尾 | 麻纸 · 乌丝栏 · 毛笔古钞 | 写经手卷、佛道经典 |
| `indigo_gold` | **内府磁青纸泥金写本** | 8 行 × 16 字 | 细黑口 · 花口鱼尾 | 磁青纸 · 朱丝栏 · 四周双边 | 抄经典藏、礼赠珍本 |
| `manuscript_jingchao` | **明清精抄本** | 8 行 × 16 字 | 白口 · 无鱼尾 | 宣纸 · 朱丝栏 · 四周单边 | 手稿随笔、日记书信 |
| `minguo_leadpress` | **民国聚珍仿宋铅印本** | 12 行 × 24 字 | 白口 · 无鱼尾 | 素白纸 · 无竖栏 · 朱雀仿宋 | 现代散文、长篇小说 |

---

## 古籍排版标记语法

无需记忆复杂代码，编辑器顶部已提供一键插入按钮与语法速查弹窗：

| 标记语法 | 排版效果说明 |
| :--- | :--- |
| `【小字夹注内容】` | 自动按传统规则拆为右左双行小字，支持跨行续排；夹注内 `〖集解〗` 强制阴文注家标签，`〖-文字〗` 排除误判 |
| `[眉批:清雅绝伦]` | 排印于当前叶上方宽天头区域，超长自动向左折行 |
| `[卷标:卷二]` | 强制开启新书叶，更新版心卷次并重新从第一叶计页（兼容繁体 `[卷標:]`） |
| `[书耳:短题]` | 书耳短题（建议 2~4 字），排印于书叶外侧书耳栏，可与 `[卷标:]` 同行 |
| `§` | 半叶换面：强制结束当前半叶，跳至下一半叶第一行 |
| `[换叶]` | 手动结束当前筒子页，从下一叶右半叶第一行起排 |
| `# 篇目大题` / `## 小标题` | 自动单独起行并按大题/小标题样式排印 |
| `[低1]` ~ `[低4]` 或 `　` | 整段低格退让指定字位（亦支持段首直接输入中文全角空格） |
| `[齐脚]` | 本段靠版框底部（地脚）对齐，适用于署款与题识 |
| `[平抬]` / `[挪抬]` | 传统敬空抬格（另起顶格 / 行内空一格） |
| `〈人名地名〉` / `《书名》` | 开启侧线后自动绘制直排左侧专名线与书名波浪线（专名用全角尖括弧 `〈〉`，`「」` 为直排引号） |
| `〔朝代〕撰者` / `■` | 朝代撰者行（自动低二格）/ 文献残缺字位墨丁 |

<details>
<summary>点击查看完整标记示例（可直接复制粘贴至工作台体验）</summary>

```text
[卷标:卷一]
[眉批:此篇气象浑厚，双行夹注与低格署款俱合宋刻规制。]
# 增刊校正東坡先生詩卷之一
[齐脚]〔宋〕「蘇軾」撰 「王十朋」纂集
[低2]和「子由」澠池懷舊【集注：「公」自注：往歲馬上賦詩，偶忘其末句，今足成之。】
人生到處知何似，應似飛鴻踏雪泥。泥上偶然留指爪，鴻飛那復計東西。
```

</details>

---

## 百万字级性能压测

项目内置 Node.js 与 Python 双端自动化测试套件（`npm test`），以下为单线程实测基准数据（半叶 10 行 × 20 字，含密集双行夹注）：

| 测试规模 | 生成筒子页数 | 实测分页耗时 | 验证结果 |
| :--- | :---: | :---: | :---: |
| **500,000 字**（约相当于半部《资治通鉴》） | 807 叶 | **~0.35 – 0.43 秒** | 通过 |
| **1,000,000 字**（百万字级巨著） | 1,613 叶 | **~0.65 – 1.02 秒** | 通过 |

---

## 快速开始与命令行工具

### 方式一：零安装直接使用（推荐）
- 直接访问在线版：**https://erich1566.github.io/guji-ai-typesetter/**
- 或下载仓库后，直接用现代浏览器打开根目录的 `index.html` 即可离线运行。

### 方式二：本地开发与运行测试
```bash
# 克隆仓库
git clone https://github.com/Erich1566/guji-ai-typesetter.git
cd guji-ai-typesetter

# 启动本地静态服务（访问 http://localhost:8080）
npm run dev

# 运行全量自动化测试（含 50 万 / 100 万字性能压测 + Python 脚本测试）
npm test
```

### 方式三：Python 批量预处理与工程生成（配套 Agent Skill）
适合将本地大批量 `.txt` / `.md` / 诗词 `.json` 文件（自动探测 UTF-8 / UTF-8-BOM / GB18030 / Big5 编码）一键转换为无损 `.guji.json` 工程文件：

```bash
# 1. 自动清洗文本、保护标签与小数点、转换句读
python3 skills/guji-ai-typesetter/scripts/preprocess_guji.py input.txt -o cleaned.txt --judou

# 2. 匹配历代善本预设，生成可直接拖入网页版的 v2.1 工程文件
python3 skills/guji-ai-typesetter/scripts/auto_typeset.py cleaned.txt \
  -o book.guji.json \
  --title "東坡先生詩" \
  --author "〔宋〕蘇軾撰" \
  --preset song_sibu
```

### 仓库历史清空与一键重置脚本（维护者专用）
如需将当前版本作为唯一干净起点强制推送至 GitHub，并自动清理所有旧分支与旧 Tags / Releases：

- **macOS / Linux / Git Bash**：`bash scripts/reset_and_push.sh`（免交互附加 `--yes`）
- **Windows PowerShell**：`powershell -ExecutionPolicy Bypass -File scripts/reset_and_push.ps1`（免交互附加 `-Yes`）

---

## 项目结构

```text
guji-ai-typesetter/
├── index.html                                    # 核心单文件应用（零构建、可直接部署 GitHub Pages）
├── assets/                                       # 品牌标识与站点图标（logo.png / favicon.png）
├── skills/guji-ai-typesetter/                    # 配套 AI Skill 与 Python 批量整理工具
│   ├── SKILL.md
│   └── scripts/
│       ├── preprocess_guji.py                    # 多编码读取、安全句读转换与诗词 JSON 格式化
│       └── auto_typeset.py                       # 12 套预设同步与无损工程生成器
├── tests/
│   ├── node/core.test.mjs                        # 核心引擎单元测试 + 50 万/100 万字性能压测
│   └── python/test_scripts.py                    # Python 预处理与工程生成测试
├── scripts/
│   ├── reset_and_push.sh                         # Unix/Git Bash 仓库历史清空与推送脚本
│   └── reset_and_push.ps1                        # Windows PowerShell 仓库历史清空与推送脚本
├── docs/                                         # 产品需求文档（PRD）与演进路线
└── .github/workflows/pages.yml                   # GitHub Pages 自动部署工作流
```

---

## 发展路线图

- [x] **v2.0 百万字级零截断引擎**：12 套历代善本预设、DOM↔Canvas 100% 一致、双模式渐进界面、IndexedDB 自动存档、自动分册 PDF 导出、AI 长文本无损分块。
- [x] **v2.1 AI 标校与语料增强**：完整语法规范基座 System Prompt 自动注入、8 项专业校勘指令预设（支持自建预设本地保存）、AI 返回代码围栏自动清洗、殆知阁与中华古诗词长文本智能分割引擎（按卷回篇章标题 / 字数 / 空行 / 序号区间 / 自定义正则 / 诗人分组 / 条件筛选，分割规则可保存复用）。
- [ ] **v2.2 印刷出版增强**：线下印厂 CMYK 出血裁切线、折页拼版（Imposition）导出版与自定义藏书印章 SVG 编辑器。
- [ ] **v2.3 校勘与异文对照**：支持底本/校本并列校勘视图与古籍异体字自动映射表。
- [ ] **v2.4 多端离线包**：PWA 离线安装支持与本地字体包一键缓存。

---

## 致谢

感谢以下优秀的开源字体与古籍数字化社区，让古典典籍在数字时代焕发新生：

- 开源字库：[LXGW WenKai 霞鹜文楷](https://github.com/lxgw/LxgwWenKai)、[Noto Serif CJK 思源宋体](https://github.com/notofonts/noto-cjk)、[Shippori Mincho](https://github.com/fontdasu/ShipporiMincho)、[朱雀仿宋](https://github.com/TrionesType/zhuque)
- 开放语料：[殆知阁古代文献库 (daizhigev20)](https://github.com/garychowcmu/daizhigev20)、[中华古诗词数据库 (chinese-poetry)](https://github.com/chinese-poetry/chinese-poetry)

---

## 参与贡献与开源协议

欢迎提交 [Issue](https://github.com/Erich1566/guji-ai-typesetter/issues) 反馈古籍版式考据建议、浏览器兼容性问题，或直接提交 Pull Request 贡献新的历代刻本预设与功能改进。提交代码前请运行 `npm test` 确保全量测试通过。

本项目基于 **MIT License** 开源，可自由用于个人藏书、学术研究、文化传播与商业出版。

<div align="center">

<br />

**如果「芸窗」帮您排印出了心仪的古籍善本，欢迎点亮一颗 ⭐ Star 支持开源古籍数字化！**

</div>
