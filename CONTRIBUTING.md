# 参与芸窗

先按 [README](README.md) 打开工作台，导入 [两卷示例](docs/example.guji.json)。正常应看到两卷各一叶，半叶八行、每行二十一字。更多场景见 [验收任务](docs/PRD.md)。

## 报告问题

- 给出最短的可复现书稿，保留换行、全角空格和相关标记。说明操作步骤、预期结果与实际结果。
- 排版问题请注明预设、字体、行款、全书第几叶、左右半叶及卷内叶码。下载问题请附输出模式、范围、前置页开关和分册大小。
- 附操作系统、浏览器版本和窗口宽度。若涉及导入，请写明文件格式、编码和大小。提交前去掉密钥、浏览器存储、未公开书稿和无权分发的字体。

## 本地开发

使用 Node.js 24、npm 和可通过 `python3` 调用的 Python 3.12 可复现本轮环境。网页无需构建，保留 `index.html` 与同级 `assets/` 即可。需要 HTTP 时，在仓库根目录运行 `npm run dev`，访问 [本地工作台](http://127.0.0.1:8080/)，按 Ctrl+C 停止。

| 改动范围 | 代码与验证入口 |
| --- | --- |
| 标记、分页、校勘、绘制 | `index.html`，在 [Node 套件](tests/node/core.test.mjs) 中用现有 VM 和模拟接口复现。模型测试使用模拟响应，无需 Key。 |
| 卷界、导入校验、导出 | `assets/workflow.js`、`assets/pdf.js`。检查卷内与全书叶码、半叶顺序、失败时的原稿和下载状态。 |
| 工程与预设 | 同时检查 [Python 脚本](skills/guji-ai-typesetter/scripts/) 和 [Python 测试](tests/python/test_scripts.py)。Node 套件还会启动 Python 生成 12 套工程并在 JS 中回读。 |
| 界面 | 优先修改 `assets/studio.css`。新增 Tailwind 工具类时，使用能加载 `tailwindcss@4.1.13` 的环境运行 `node scripts/refresh-css.cjs`，检查并一并提交生成的 `assets/utilities.css`。 |

## 验证改动

在仓库根目录运行核心测试和差异检查，无需安装 npm 依赖。

```bash
npm test
git diff --check
```

可用 `npm run test:js` 或 `npm run test:py` 单独复测。按文件汇总时，用 `node --test --test-isolation=none tests/node/core.test.mjs` 核对 Node 子用例。测试数有变化时同步更新 [README](README.md) 和 [实测记录](BENCHMARK-NOTES.md) 的当前结果，保留各轮历史数据。

浏览器测试单独运行。若本机尚无 Playwright，可在临时目录安装依赖，以下命令适用于有网络的 Bash 环境，需下载 Chromium。

```bash
tools_dir=$(mktemp -d)
npm install --prefix "$tools_dir" --no-save playwright
"$tools_dir/node_modules/.bin/playwright" install chromium
NODE_PATH="$tools_dir/node_modules" npm run test:browser
```

已有兼容的 Chromium 时可跳过浏览器下载，设置 `CHROMIUM_EXECUTABLE_PATH` 指向可执行文件。脚本打开本地 HTML、拦截外部 HTTP(S) 请求，并打印截图与下载文件所在的临时目录。请区分脚本通过、人工目检和未验证项。

## 提交变更

每份变更聚焦一个问题。修复缺陷时附上能在修复前失败的用例。拉取请求中写明影响范围、执行过的命令、结果及未验证项。面向用户的变化记入 [未发布变更](CHANGELOG.md#未发布)，若涉及样例或字体请说明来源和许可。

日常贡献勿运行 `npm run reset-push` 或 `scripts/reset_and_push.*`，这些脚本会重写历史并推送。[Pages 工作流](.github/workflows/pages.yml) 会在推送到 `main` 或 `master` 时触发，也可手动触发。本地预览和测试无需部署。
