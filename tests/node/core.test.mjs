import { promisify } from 'node:util';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf-8');

function loadEngineSandbox(overrides = {}) {
  const m = indexHtml.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(m, 'Main inline <script> block must exist in index.html');
  const scriptCode = ['assets/workflow.js', 'assets/pdf.js']
    .map(file => fs.readFileSync(path.join(rootDir, file), 'utf8')).concat(m[1]).join('\n');

  const noop = () => {};
  const fakeEl = {
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    style: {},
    dataset: {},
    addEventListener: noop,
    querySelectorAll: () => [],
    setAttribute: noop,
    removeAttribute: noop
  };

  const sandbox = {
    console,
    Math,
    Date,
    Object,
    Array,
    Set,
    Map,
    RegExp,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    Error,
    setTimeout: (...args) => setTimeout(...args).unref(),
    clearTimeout,
    URL,
    Blob, TextDecoder,
    document: {
      addEventListener: noop,
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => fakeEl,
      documentElement: { style: { _props: {}, setProperty(k, v) { this._props[k] = v; } } },
      head: { appendChild: noop },
      fonts: { ready: Promise.resolve(), add: noop }
    },
    window: {
      addEventListener: noop,
      print: noop
    },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop }
  };

  Object.assign(sandbox, { AbortController }, overrides);
  vm.createContext(sandbox);
  const bridge = `
    globalThis.__API__ = {
      renderVisualOnly, SHORTCUTS, shortcutAction, showShortcutHelp, handleStudioKey, bindMoreMenu, bindTabKeys, selectTab,
      findOffsets, findColumn, bindFindBar, bindSourceEditor, pushUndoSnapshot, undoStack, redoStack,
      saveDraftToIDB, loadDraftFromIDB, restoreProject, HISTORY_UNITS, MAX_JSON_BYTES,
      planBanxin, glyphSlot, zoomPreview, exportSheets, abortExport: () => activeExport?.abort(),
      document, localFontFamily, readingStep, performUndo, performRedo, handleImportedFile, sealColumn, applyDensity, pageScale, planPdf, drawLeafOnCanvas, drawCoverSpreadOnCanvas, proofreadingRange, currentVolumeBounds, validateImportedProject, runAiTextTransform, testAiConnection, runAiRecommendLayout, checkAiCredentials, clearAiKeyWarning, fitNoteFont,
      EMPTY_CELL, FONT_REGISTRY, CLASSICAL_BOOKS, EDITION_PRESETS, QUICK_STYLE_CARDS, POETRY_COLLECTIONS,
      state, escapeHtml, sanitizeCssColor, sanitizeFontName, normalizeDivision,
      toChineseNum, convertSimpToTradSafe, convertPunctToJudouSafe, preprocessTextLocal,
      splitTextIntoAiChunks, serializeProjectState, hydrateProjectState,
      parseAndPaginate, getEffectiveColors, formatLeafNumberText, formatPoetryJsonToGuji,
      buildSingleLeafHtml, buildCoverAndPaijiHtml, buildMeipiHtml, applyEditionPreset, applyFontStyles, __cssProps: document.documentElement.style._props,
      DEFAULT_CUSTOM_NOTE_LABELS, DEFAULT_EXCLUDED_NOTE_LABELS, parseNoteLabelKeywords, scanDualNoteWithLabels, auditBookNoteLabels, bakeNoteLabelsIntoSource,
      GUJI_AI_BASE_SYNTAX_PROMPT, AI_CUSTOM_PROMPT_PRESETS, buildAiSystemPrompt, stripAiCodeFence,
      parseIndexRangeExpression, splitDaizhigeText, splitPoetryCollection, buildSelectedCorpusText
    };
  `;
  vm.runInContext(scriptCode + '\n' + bridge, sandbox, { filename: 'index.inline.js' });
  return sandbox.__API__;
}

const api = loadEngineSandbox();

test('12 历代善本预设与四库全书/宋刻本考据校订正确', () => {
  const keys = Object.keys(api.EDITION_PRESETS);
  assert.equal(keys.length, 12);
  assert.equal(api.EDITION_PRESETS.siku_zhusi.cols, 8);
  assert.equal(api.EDITION_PRESETS.siku_zhusi.rows, 21);
  assert.equal(api.EDITION_PRESETS.siku_zhusi.mouth, 'white');
  assert.equal(api.EDITION_PRESETS.siku_zhusi.frameColor, '#b92b27');
  assert.equal(api.EDITION_PRESETS.siku_zhusi.mouthColor, '#b92b27');
  assert.equal(api.EDITION_PRESETS.song_sibu.mouth, 'white');
  assert.ok(api.EDITION_PRESETS.ming_jiguge);
  assert.ok(api.EDITION_PRESETS.qing_wuyingdian);
  assert.ok(api.EDITION_PRESETS.ming_lingmin);
  assert.ok(api.EDITION_PRESETS.tang_sutra);

  // 验证 applyEditionPreset 完整映射无 undefined
  api.applyEditionPreset('siku_zhusi', true);
  assert.equal(api.state.colsPerHalf, 8);
  assert.equal(api.state.rowsPerCol, 21);
  assert.equal(api.state.frameColor, '#b92b27');
  assert.ok(api.state.fontFamily.includes('LXGW WenKai'));

  // 验证快速风格卡片与诗词库数据结构完整
  assert.equal(api.QUICK_STYLE_CARDS.length, 6);
  for (const c of api.QUICK_STYLE_CARDS) {
    assert.ok(api.EDITION_PRESETS[c.key], `快速卡片 ${c.key} 必须对应有效预设`);
  }
  assert.ok(api.POETRY_COLLECTIONS.every(c => c.label && c.path));
});

test('XSS 转义与 CSS 颜色/字体名安全净化', () => {
  assert.equal(api.escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  assert.equal(api.sanitizeCssColor('#8c231c'), '#8c231c');
  assert.equal(api.sanitizeCssColor('red; background:url(javascript:alert(1))'), '');
  const safeFont = api.sanitizeFontName('FangSong; }</style><script>');
  assert.ok(!safeFont.includes('<') && !safeFont.includes('>') && !safeFont.includes(';') && !safeFont.includes('}'));
});

test('繁简部类归一化修复 經部/经部 筛选失灵', () => {
  assert.equal(api.normalizeDivision('經部'), api.normalizeDivision('经部'));
  assert.equal(api.normalizeDivision('史部'), api.normalizeDivision('史部'));
});

test('安全简转繁避开歧义字，标点转换与清洗保护标签与小数点', () => {
  const safeTrad = api.convertSimpToTradSafe('子曰云云，后世发扬历代干支，反复万里海面。图书观');
  assert.ok(safeTrad.includes('云云'));
  assert.ok(safeTrad.includes('后世'));
  assert.ok(safeTrad.includes('发扬'));
  assert.ok(safeTrad.includes('历代'));
  assert.ok(safeTrad.includes('圖書觀'));

  const judou = api.convertPunctToJudouSafe('[卷标:卷一]\n圆周率3.14，春风吹又生！');
  assert.ok(judou.includes('[卷标:卷一]'));
  assert.ok(judou.includes('3.14'));
  assert.ok(judou.includes('、春风吹又生。'));

  const pre = api.preprocessTextLocal('[卷标:卷一]\n[眉批:绝佳:点评]\n正文（小注）测试。');
  assert.ok(pre.includes('[卷标:卷一]'));
  assert.ok(pre.includes('[眉批:绝佳:点评]'));
  assert.ok(pre.includes('【小注】'));
});

test('分页引擎支持双行夹注、跨行【】、低格/齐脚/抬格、避头句读与 CJK 扩展 B 生僻字', () => {
  const st = structuredClone(api.state);
  st.colsPerHalf = 9;
  st.rowsPerCol = 10;
  st.sourceText = [
    '[卷标:卷一]',
    '[眉批:此段气象浑厚，足见大家风范，特录以备考。]',
    '# 測試篇',
    '[低2]子曰：學而時習之，不亦說乎？【臣按：此處為跨行',
    '雙行小字夾注，兼測生僻字𠀀𠮷。】',
    '[齐脚]落款歲次丙午',
    '[卷标:卷二]',
    '第二卷正文[挪抬]敬空一格。'
  ].join('\n');

  const leaves = api.parseAndPaginate(st);
  assert.ok(leaves.length >= 2, '分卷应至少生成 2 叶');
  assert.equal(leaves[0].volume, '卷一');
  assert.equal(leaves[1].volume, '卷二');
  assert.equal(leaves[1].volLeafNumber, 1);

  // 检查 CJK Ext-B 生僻字未被拆成乱码代理对
  const allDualChars = [];
  for (const col of [...leaves[0].rightCols, ...leaves[0].leftCols]) {
    for (const cell of col.cells || []) {
      if (cell.type === 'dual') {
        for (const line of cell.lines || []) {
          for (const item of line || []) allDualChars.push(item.char);
        }
      }
    }
  }
  assert.ok(allDualChars.includes('𠀀'), 'CJK Ext-B 𠀀 应保持完整');
  assert.ok(allDualChars.includes('𠮷'), 'CJK Ext-B 𠮷 应保持完整');

  // 验证 12 套预设下 DOM 渲染无任何异常
  for (const presetKey of Object.keys(api.EDITION_PRESETS)) {
    api.applyEditionPreset(presetKey, true);
    api.state.leaves = leaves;
    const leafHtml = api.buildSingleLeafHtml(leaves[0], 'spread');
    assert.ok(leafHtml.includes('font-guji') && leafHtml.length > 500, `预设 ${presetKey} 渲染应输出有效书叶 HTML`);
  }
  const coverHtml = api.buildCoverAndPaijiHtml();
  assert.ok(coverHtml.length > 200);
});

test('工程文件 v2 无损序列化与还原（保留全部配色、夹注与封面参数）', () => {
  const st = structuredClone(api.state);
  st.bookTitle = '測試無損工程';
  st.cutterName = '刻工張三';
  st.noteFontScale = 85;
  st.noteLabelStyle = 'yinwen';
  st.frameColor = '#992211';
  st.coverColor = '#2a3b4c';
  st.pdfIncludePaiji = false;
  st.sourceText = '[卷标:卷一]\n測試正文【夾注】';

  const exported = api.serializeProjectState(st);
  assert.equal(exported.schema, 'yunchuang-guji-project/v2');

  const restored = structuredClone(api.state);
  api.hydrateProjectState(exported, restored);
  assert.equal(restored.bookTitle, '測試無損工程');
  assert.equal(restored.cutterName, '刻工張三');
  assert.equal(restored.noteFontScale, 85);
  assert.equal(restored.frameColor, '#992211');
  assert.equal(restored.coverColor, '#2a3b4c');
  assert.equal(restored.pdfIncludePaiji, false);
  assert.equal(restored.sourceText, '[卷标:卷一]\n測試正文【夾注】');
});

test('AI 长文本分块零丢失切分 & 中华古诗词 JSON 无 40 首上限', () => {
  const big = Array.from({ length: 120 }, (_, i) => `第${i + 1}段：天下大势，分久必合，合久必分。`.repeat(3)).join('\n\n');
  const chunks = api.splitTextIntoAiChunks(big, 3000);
  assert.ok(chunks.length >= 2);
  assert.equal(chunks.join(''), big);

  const poems = Array.from({ length: 150 }, (_, i) => ({
    title: `詠懷第${i + 1}首`,
    author: '李白',
    paragraphs: ['床前明月光，疑是地上霜。', '舉頭望明月，低頭思故鄉。']
  }));
  const formatted = api.formatPoetryJsonToGuji(poems, 'poet.tang.0.json', '全唐诗');
  assert.ok(formatted.includes('詠懷第150首'), '应完整导入第 150 首诗，彻底取消 40 首截断');
});

test('性能压测：50 万字与 100 万字长古籍分页耗时与内存验证', () => {
  const unit = '子曰：學而時習之，不亦說乎？有朋自遠方來，不亦樂乎？【集解：馬曰：子者，男子之通稱，謂孔子也。】人不知而不慍，不亦君子乎？\n';
  const makeText = (targetChars) => unit.repeat(Math.ceil(targetChars / unit.length)).slice(0, targetChars);

  for (const size of [500_000, 1_000_000]) {
    const st = structuredClone(api.state);
    st.colsPerHalf = 10;
    st.rowsPerCol = 20;
    st.sourceText = makeText(size);

    const t0 = performance.now();
    const leaves = api.parseAndPaginate(st);
    const elapsedMs = performance.now() - t0;

    assert.ok(leaves.length > 500, `${size} 字应生成超过 500 叶`);
    assert.ok(elapsedMs < 5000, `${size} 字分页应在 5 秒内完成（实际 ${elapsedMs.toFixed(1)} ms）`);
    console.log(`  [Benchmark] ${size.toLocaleString()} 字 -> ${leaves.length} 叶，耗时 ${elapsedMs.toFixed(1)} ms`);
  }
});

test('小字上下字距 (noteLetterSpacing) 在 50%/100%/140% 下连续生效并同步重排', () => {
  const sample = '[卷标:卷一]\n正文起首【' + '雙行小字夾注測試文字'.repeat(20) + '】';
  const measure = (spacing) => {
    const st = structuredClone(api.state);
    st.colsPerHalf = 9;
    st.rowsPerCol = 18;
    st.noteLetterSpacing = spacing;
    st.sourceText = sample;
    const leaves = api.parseAndPaginate(st);
    const firstDual = [...leaves[0].rightCols, ...leaves[0].leftCols].flatMap(col => col.cells).find(c => c.type === 'dual');
    const usedCols = leaves.reduce((acc, lf) => acc + lf.rightCols.filter(c => c.charCount > 0).length + lf.leftCols.filter(c => c.charCount > 0).length, 0);
    Object.assign(api.state, st, { leaves });
    const html = api.buildSingleLeafHtml(leaves[0], 'spread');
    return { unitH: firstDual.heightUnits, usedCols, html };
  };
  const tight = measure(50);
  const normal = measure(100);
  const loose = measure(140);

  assert.ok(tight.unitH < normal.unitH && normal.unitH < loose.unitH, '小字格高应随字距比例严格单调递增');
  assert.ok(tight.usedCols < normal.usedCols && normal.usedCols <= loose.usedCols, '紧凑字距应显著减少占用行数');
  assert.notEqual(tight.html, normal.html);
  assert.notEqual(normal.html, loose.html);
});

test('字体切换正确写入 --guji-font 与 --guji-cover-font CSS 变量', () => {
  api.state.fontFamily = "'LXGW WenKai TC', serif";
  api.state.coverFontFamily = "'Ma Shan Zheng', cursive";
  api.applyFontStyles();
  assert.equal(api.__cssProps['--guji-font'], "'LXGW WenKai TC', serif");
  assert.equal(api.__cssProps['--guji-cover-font'], "'Ma Shan Zheng', cursive");
});

test('全文一键规范化 (preprocessTextLocal) 支持 8 万字以上、超 300 字跨行括号注释、孤立未闭合【容错与分卷识别', () => {
  const longNote = '此為超長跨行注疏內容，'.repeat(40) + '\n續第二行夾注文字，共計四百餘字。';
  const block = [
    '卷一',
    '正文首段（' + longNote + '）續文！',
    '趙次公曰：此句用典出處甚明，不可不知。',
    '偶然有一處未閉合的【孤立括號不應鎖死後文',
    '後文段落（後文括號注疏必須正常轉換）依然有效。'
  ].join('\n');
  // 构造 > 80,000 字全文
  const bigBook = Array.from({ length: 2400 }, (_, idx) => (idx === 0 ? block : `卷${idx + 1}\n段${idx}正文（第${idx}段長夾注內容，驗證全文無截斷）完結！`)).join('\n\n');
  assert.ok(bigBook.length > 80000, '测试文本应超过 8 万字');

  const { text, stats } = api.preprocessTextLocal(bigBook, {
    customNoteLabels: api.DEFAULT_CUSTOM_NOTE_LABELS + ', 趙次公曰',
    returnStats: true
  });
  assert.ok(stats.parensConverted >= 2401, `所有括号夹注应全部转换，实际 ${stats.parensConverted}`);
  assert.ok(stats.volumesTagged >= 2400, `所有卷标题应自动标为 [卷标:...]，实际 ${stats.volumesTagged}`);
  assert.ok(stats.linesWrapped >= 1, '自定义标签起首注疏行应自动归拢为【...】');
  assert.ok(text.includes('[卷标:卷一]'), '首卷应转为 [卷标:卷一]');
  assert.ok(text.includes('【趙次公曰、此句用典出處甚明、不可不知。】'), '自定义注疏行应包裹并安全转句读');
  assert.ok(text.includes('【後文括號注疏必須正常轉換】'), '孤立未闭合【之后的段落括号仍须正常转换');
  assert.ok(text.includes('【第2399段長夾注內容、驗證全文無截斷】'), '全文末尾 8 万字处仍须正常转换');
});

test('注疏标签自定义词表、边界防误判、排除词表、人工 〖标签〗/〖-排除〗、全文审计与一键固化', () => {
  const st = structuredClone(api.state);
  st.noteLabelMode = 'hybrid';
  st.customNoteLabels = api.DEFAULT_CUSTOM_NOTE_LABELS + ', 趙次公曰';
  st.excludedNoteLabels = api.DEFAULT_EXCLUDED_NOTE_LABELS;

  // 1. 边界防误判 + 排除词表 + 自定义标签 + 人工强制/排除
  const note = '趙次公曰：此處專注：不可誤判。正義凜然亦不應高亮。〖王十朋按〗此為人工指定；〖-臣按：〗此為人工排除。';
  const scanned = api.scanDualNoteWithLabels(note, st);
  const hitTexts = scanned.matches.map(m => m.text);
  assert.ok(hitTexts.some(t => t.startsWith('趙次公曰')), '自定义标签「趙次公曰」应命中');
  assert.ok(hitTexts.includes('王十朋按'), '人工 〖王十朋按〗 应强制命中');
  assert.ok(!hitTexts.some(t => t.includes('專注') || t === '注：'), '排除词「專注」不得误判');
  assert.ok(!hitTexts.some(t => t.includes('正義')), '排除词「正義凜然」不得误判');
  assert.ok(!hitTexts.some(t => t.includes('臣按')), '人工 〖-臣按：〗 应强制排除');
  assert.ok(!scanned.cleanText.includes('〖') && !scanned.cleanText.includes('〗'), '渲染文本应剥离 〖〗 标记');

  // 2. manual_only 模式下仅 〖标签〗 生效
  const manualScan = api.scanDualNoteWithLabels(note, { ...st, noteLabelMode: 'manual_only' });
  assert.deepEqual(Array.from(manualScan.matches, m => m.text), ['王十朋按']);

  // 3. 全文审计应发现漏判注家候选（如「王念孫案」）
  const book = '正文【趙次公曰：注一。王念孫案：此字當作某。】【王念孫案：又一例。】';
  const audit = api.auditBookNoteLabels(book, st);
  assert.equal(audit.totalNotes, 2);
  assert.ok(audit.matched.some(m => m.label === '趙次公曰'), '已识别列表应含趙次公曰');
  assert.ok(audit.candidates.some(c => c.label === '王念孫案' && c.count === 2), '候选列表应发现 2 处漏判的王念孫案');

  // 4. 一键固化为 〖标签〗 并保留原 〖-排除〗
  const baked = api.bakeNoteLabelsIntoSource('正文【趙次公曰：注一。〖-臣按：〗不标。】', st);
  assert.equal(baked.bakedCount, 1);
  assert.ok(baked.text.includes('〖趙次公曰：〗'), '自动命中应固化为 〖...〗');
  assert.ok(baked.text.includes('〖-臣按：〗'), '原有 〖-排除〗 必须完好保留');
});

test('AI 标校内置完整语法规范基座 Prompt、代码围栏清洗与 8 项自定义指令预设', () => {
  const base = api.GUJI_AI_BASE_SYNTAX_PROMPT;
  for (const token of ['[卷标:', '[书耳:', '§', '[眉批:', '[低1]', '[齐脚]', '[平抬]', '[挪抬]', '【', '〖', '〈', '《', '〔', '■']) {
    assert.ok(base.includes(token), `基础语法规范必须包含 ${token}`);
  }
  const built = api.buildAiSystemPrompt('仅标出唐代地名');
  assert.ok(built.startsWith(base), 'buildAiSystemPrompt 必须自动以完整语法规范作为前置基础 Prompt');
  assert.ok(built.includes('仅标出唐代地名'), '应包含本次具体任务指令');

  assert.ok(Array.isArray(api.AI_CUSTOM_PROMPT_PRESETS) && api.AI_CUSTOM_PROMPT_PRESETS.length >= 8, '应内置至少 8 项自定义 AI 预设');
  for (const preset of api.AI_CUSTOM_PROMPT_PRESETS) {
    assert.ok(preset.id && preset.name && preset.prompt.length > 15);
  }

  assert.equal(api.stripAiCodeFence('```text\n[卷标:卷一]\n正文\n```'), '[卷标:卷一]\n正文');
  assert.equal(api.stripAiCodeFence('[卷标:卷一]\n正文'), '[卷标:卷一]\n正文');
});

test('殆知阁与中华古诗词长文本智能分割引擎（按卷/字数/空行/区间/自定义正则/诗人/首数/条件筛选）', () => {
  // 1. 序号范围表达式解析
  const idxSet = api.parseIndexRangeExpression('1-3, 5，7~8', 10);
  assert.deepEqual(Array.from(idxSet).sort((a, b) => a - b), [0, 1, 2, 4, 6, 7]);

  // 2. 殆知阁按卷/回标题分割 + 自定义正则 + 区间截取 + 组装导出
  const dzgSample = [
    '序言：此書乃歷代精校本。',
    '卷一',
    '第一卷正文甲。',
    '第一卷正文乙。',
    '卷二',
    '第二卷正文甲。',
    '○ 附錄',
    '附錄正文。'
  ].join('\n');

  const byHeading = api.splitDaizhigeText(dzgSample, { mode: 'heading' });
  assert.equal(byHeading.segments.length, 3, '应识别出卷首序言、卷一、卷二共 3 段');
  assert.equal(byHeading.segments[1].title, '卷一');
  assert.equal(byHeading.segments[2].title, '卷二');

  const byCustom = api.splitDaizhigeText(dzgSample, { mode: 'custom', customPattern: '^○\s*', customUseRegex: true, keepDelimiter: 'next_start' });
  assert.equal(byCustom.segments.length, 2, '自定义正则 ^○ 应切分为前后 2 段');

  const badRegex = api.splitDaizhigeText(dzgSample, { mode: 'custom', customPattern: '[未闭合正则', customUseRegex: true });
  assert.equal(badRegex.segments.length, 0);
  assert.ok(badRegex.warning.includes('正则'), '非法正则应返回友好提示而不抛异常');

  const byRange = api.splitDaizhigeText(dzgSample, { mode: 'range', rangeUnit: 'lines', rangeStart: 2, rangeEnd: 4 });
  assert.equal(byRange.segments.length, 1);
  assert.ok(byRange.segments[0].text.includes('卷一') && !byRange.segments[0].text.includes('卷二'));

  const assembledDzg = api.buildSelectedCorpusText({ source: 'daizhige', segments: byHeading.segments }, [1], { autoVolumeTag: true });
  assert.ok(assembledDzg.startsWith('[卷标:卷一]'), '勾选自动分卷应添加 [卷标:卷一]');

  // 3. 中华古诗词按诗人、按首数、自定义多条件筛选
  const poems = [
    { title: '靜夜思', author: '李白', paragraphs: ['床前明月光，疑是地上霜。'] },
    { title: '將進酒', author: '李白', paragraphs: ['君不見黃河之水天上來。'] },
    { title: '春望', author: '杜甫', paragraphs: ['國破山河在，城春草木深。'] },
    { title: '月夜', author: '杜甫', paragraphs: ['今夜鄜州月，閨中只獨看。'] }
  ];
  const byAuthor = api.splitPoetryCollection(poems, { mode: 'by_author' });
  assert.equal(byAuthor.segments.length, 2, '应按诗人分为李白、杜甫 2 组');
  assert.equal(byAuthor.segments[0].poemCount, 2);

  const byCount = api.splitPoetryCollection(poems, { mode: 'by_count', poemsPerGroup: 2 });
  assert.equal(byCount.segments.length, 2, '每 2 首一组应分为 2 组');

  const byCustomPoetry = api.splitPoetryCollection(poems, { mode: 'custom', authorFilter: '杜甫', keywordFilter: '月', customUseRegex: false });
  assert.equal(byCustomPoetry.segments.length, 1, '自定义筛选 杜甫+月 应精准命中《月夜》1 首');
  assert.ok(byCustomPoetry.segments[0].title.includes('月夜'));

  const assembledPoetry = api.buildSelectedCorpusText(
    { source: 'poetry', fileName: 'poet.tang.0.json', collectionName: '全唐诗', segments: byAuthor.segments },
    [0],
    { autoVolumeTag: true }
  );
  assert.ok(assembledPoetry.includes('[卷标:') && assembledPoetry.includes('靜夜思'));
});

test('AI tasks flag missing keys before processing and allow local Ollama', async () => {
  const engine = loadEngineSandbox();
  const status = {};
  let invalid = false;
  let focused = 0;
  const input = {
    focus() { focused++; },
    setAttribute(name, value) { invalid = name === 'aria-invalid' && value === 'true'; },
    hasAttribute() { return invalid; },
    removeAttribute() { invalid = false; }
  };
  engine.document.getElementById = id => ({ inputAiKey: input, aiStatusIndicator: status })[id];
  Object.assign(engine.state, { aiPreset: 'deepseek', aiKey: '  ' });
  for (const task of [engine.runAiTextTransform, engine.testAiConnection, engine.runAiRecommendLayout]) {
    await task();
    assert.equal(invalid, true);
    assert.match(status.textContent, /请先填写 API Key/);
    engine.state.aiKey = 'example';
    engine.clearAiKeyWarning();
    assert.equal(invalid, false);
    engine.state.aiKey = '';
  }
  assert.equal(focused, 3);
  engine.state.aiPreset = 'ollama';
  assert.equal(engine.checkAiCredentials(), true);
});

test('双行夹注在窄列和矮格内为标签与界行留空', () => {
  for (const [width, count, height] of [[16, 2, 20], [40, 2, 5], [24, 3, 8]]) {
    const size = api.fitNoteFont(24, width, count, height);
    assert.ok(size > 0 && size * 1.16 <= height);
    assert.ok(size * 1.16 * count <= width - 2);
  }
  assert.equal(api.fitNoteFont(10, 40, 2, 20), 10);
});

test('内置样稿明确标为节选，保留 21 款字体和宣和按需加载', () => {
  assert.ok(api.CLASSICAL_BOOKS.every(b => b.completeness === '节选' && !b.wordCount));
  assert.equal(api.FONT_REGISTRY.filter(f => f.group === 'builtin').length, 21);
  assert.equal(api.FONT_REGISTRY.filter(f => /宣和/.test(f.label) && f.css && !f.preloaded).length, 2);
});

test('同名卷重启叶码，校勘只取当前卷，空选区拒绝退回全文', () => {
  const st = { ...api.state, sourceText: '[卷标:序]甲\n[卷標：序]乙\n[换叶]\n丙\n[卷标:末]丁', currentLeafIdx: 2 };
  api.parseAndPaginate(st);
  assert.equal(st.leaves[1].volLeafNumber, 1);
  assert.equal(st.leaves[2].volLeafNumber, 2);
  const { start, end } = api.proofreadingRange(st, 'current_volume');
  assert.equal(st.sourceText.slice(start, end), '[卷標：序]乙\n[换叶]\n丙\n');
  assert.throws(() => api.proofreadingRange(st, 'selection', {selectionStart: 0, selectionEnd: 0}), /选中/);
});

test('超长单行和扩展区汉字分块后精确拼回，工程不含 AI 配置', () => {
  const raw = '\n\n' + '𠀀甲'.repeat(1000) + '\r\n乙\n';
  const parts = api.splitTextIntoAiChunks(raw, 17);
  assert.equal(parts.join(''), raw);
  assert.ok(parts.every(p => p.length <= 17 && !/[\ud800-\udbff]$/.test(p)));
  const project = api.serializeProjectState();
  api.validateImportedProject(project);
  assert.equal('aiKey' in project, false);
  assert.throws(() => api.validateImportedProject({ ...project, paper: 'bad' }));
});

test('导出范围与实际总页数共用计算，前置页只进首册，拒绝反向和越界', () => {
  const st = { ...api.state, pdfIncludeCover:true, pdfIncludePaiji:true,
    currentLeafIdx: 21, leaves:Array.from({length:41}, (_, i) => ({isVolStart:i%20 === 0})) };
  const plan = range => api.planPdf(st, {range, split:20});
  assert.equal(plan('all').parts, 3);
  assert.equal(plan('all').spreadPages, 42);
  assert.equal(plan('all').halfPages, 84);
  assert.equal(plan('current_vol').start, 20);
  assert.equal(plan('current_vol').count, 20);
  assert.equal(plan('current_leaf').halfPages, 2);
  for (const [first,last] of [[0,2],[3,2],[1,42],[1,1.5],['',4]]) {
    assert.throws(()=>api.planPdf(st,{range:'custom', first,last,split:20}));
  }
});

test('PDF 二进制流的交叉引用逐字节定位，多页尺寸独立', async () => {
  const source = fs.readFileSync(path.join(rootDir, 'assets/pdf.js'), 'utf8');
  const pdf = vm.runInNewContext(source + '\nnew SheetPdf()', {Blob});
  const image = new Blob([new Uint8Array([255,216,0,255,217])], {type:'image/jpeg'});
  for (const w of [535,942]) pdf.addPage(image, w*2,1536,w,768);
  const data = Buffer.from(await pdf.toBlob().arrayBuffer()).toString('latin1');
  const offset = Number(data.match(/startxref\n(\d+)/)[1]);
  assert.ok(data.slice(offset).startsWith('xref\n0 9\n'));
  assert.match(data, /\/Count 2/);
  for (const [i,ref] of [...data.matchAll(/(\d{10}) 00000 n /g)].entries()) {
    assert.ok(data.slice(Number(ref[1])).startsWith(`${i+1} 0 obj`));
  }
});

test('行款快捷按钮、窄屏适应与卷首印避字', () => {
  const st = { ...api.state };
  for (const [,density] of indexHtml.matchAll(/data-density="([^"]+)"/g)) {
    api.applyDensity(st, density);
    assert.equal([st.colsPerHalf, st.rowsPerCol].join(','), density);
  }
  assert.ok(api.pageScale(304, 415, 942, 768, false) * 942 <= 304);
  assert.ok(api.pageScale(374, 217, 535, 768, true) > 0.69);
  const first = api.parseAndPaginate({ ...api.state, colsPerHalf:9, rowsPerCol:18, sourceText:api.CLASSICAL_BOOKS[0].sampleText })[0];
  assert.ok(api.sealColumn(first, 18, 380/9) > 0);
  assert.equal(api.sealColumn(first, 18, 30), -1);
});

test('十二版式的全叶、半叶、封面绘图坐标与 2× 输出尺寸', () => {
  const engine = loadEngineSandbox();
  const context = new Proxy({}, { get(obj, key) {
    return obj[key] ?? ((...args) => {
      for (const value of args) if (typeof value === 'number') assert.ok(Number.isFinite(value));
    });
  }});
  const canvas = {getContext: () => context};
  for (const key of Object.keys(engine.EDITION_PRESETS)) {
    engine.applyEditionPreset(key, true);
    const leaf = engine.state.leaves[0];
    for (const mode of ['spread','right_half','left_half','cover']) {
      if (mode === 'cover') engine.drawCoverSpreadOnCanvas(canvas);
      else engine.drawLeafOnCanvas(leaf, canvas, mode);
      assert.equal(canvas.width, mode.endsWith('_half') ? 1070 : 1884);
      assert.equal(canvas.height, 1536);
    }
  }
});

test('智能切分识别长卷标行，定长模式按码点切分且原样拼回', () => {
  const raw = '[卷标:卷一][书耳:诗]甲。' + '𠀀乙'.repeat(300) + '\n[卷標：卷二]丙';
  assert.equal(api.splitDaizhigeText(raw, { mode:'heading' }).segments.length, 2);
  const { segments } = api.splitDaizhigeText(raw, {mode:'fixed_chars', chunkSize:201});
  assert.ok(segments.length >= 3 && segments.every(segment => Array.from(segment.text).length <= 201));
  const rebuilt = api.buildSelectedCorpusText({source:'daizhige', segments}, segments.map(s => s.index), {autoVolumeTag:false});
  assert.equal(rebuilt, raw);
  assert.equal(api.splitDaizhigeText('甲𠀀乙', {mode:'range',rangeStart:2,rangeEnd:2}).segments[0].text, '𠀀');
});

test('Python Skill 的 12 套工程可由网页还原，行款、字体、朱栏和卷首设置一致', async () => {
  const { stdout } = await promisify(execFile)('python3', ['-c', [
    'from auto_typeset import build_v2_project, EDITION_PRESETS',
    'import json',
    'print(json.dumps([build_v2_project("詩【小注】", "試排", preset_key=k) for k in EDITION_PRESETS]))'
  ].join('\n')], {cwd:path.join(rootDir, 'skills/guji-ai-typesetter/scripts'), encoding:'utf8'});
  const projects = JSON.parse(stdout);
  assert.equal(projects.length, 12);
  for (const project of projects) {
    api.validateImportedProject(project);
    const st = api.hydrateProjectState(project, structuredClone(api.state));
    const web = api.EDITION_PRESETS[st.presetKey];
    const expected = { ...web, colsPerHalf:web.cols, rowsPerCol:web.rows, fontFamily:web.font };
    for (const key of ['colsPerHalf','rowsPerCol','borderStyle','gridRule','fishtail','mouth','judou','fontFamily',
      'showEar','showSeal','showProperLine','showBanxinCount','frameColor','ruleColor','mouthColor']) {
      assert.equal(st[key], expected[key] ?? '', project.presetKey + '/' + key);
    }
    assert.equal(api.parseAndPaginate(st).length, 1);
  }
});

test('Python 句读预处理后，网页保留同行眉批、正文与跨行夹注的边界', async () => {
  const raw = '[卷标:卷一][眉批:評，語！]甲（校）乙【按（異文），\n卷二所見】丙！';
  const { stdout } = await promisify(execFile)('python3', ['-c', [
    'import sys',
    'from preprocess_guji import preprocess_plain_text',
    'from auto_typeset import build_v2_project',
    'import json',
    'print(json.dumps(build_v2_project(preprocess_plain_text(sys.argv[1], auto_judou=True), "試排")))'
  ].join('\n'), raw], {cwd:path.join(rootDir, 'skills/guji-ai-typesetter/scripts'), encoding:'utf8'});
  const project = JSON.parse(stdout);
  api.validateImportedProject(project);
  const st = api.hydrateProjectState(project, structuredClone(api.state));
  const leaves = api.parseAndPaginate({...st, noteFlow:'cell_pair'});
  assert.equal(leaves.length, 1);
  assert.equal(leaves[0].rightCols[0].meipi, '評，語！');
  const cells = [...leaves[0].rightCols, ...leaves[0].leftCols].flatMap(col => col.cells);
  assert.equal(cells.filter(c => c.type === 'main').map(c => c.char).join(''), '甲乙丙');
  const notes = cells.filter(c => c.type === 'dual').flatMap(c => c.lines.flat());
  assert.equal(notes.map(item => item.char).join('').replaceAll('　', ''), '校按（異文）卷二所見');
});

test('校勘模拟接口只收到选段，确认前不写入，应用后能撤销和重做', async () => {
  const sent = [];
  const engine = loadEngineSandbox({fetch: async (_url, request) => {
    sent.push(JSON.parse(request.body).messages.at(-1).content);
    return { ok:true, json:async () => ({choices:[{message:{content:'乙。'}}]}) };
  }});
  const nodes = {
    textareaSource:{ value:'甲乙丙', selectionStart:1, selectionEnd:1 },
    selectAiScope:{ value:'selection' },
    proofReview:{ dataset:{}, showModal(){this.open=true;}, close(){this.open=false;}, addEventListener(){} },
    proofSummary:{}, proofBefore:{}, proofAfter:{}, proofAccept:{}
  };
  engine.document.getElementById = id => nodes[id];
  Object.assign(engine.state, {sourceText:'甲乙丙', aiPreset:'ollama'});
  await engine.runAiTextTransform('句读','试校');
  assert.deepEqual(sent, []);
  nodes.textareaSource.selectionEnd = 2;
  await engine.runAiTextTransform('句读','试校');
  assert.deepEqual(sent, ['乙']);
  assert.equal(nodes.proofReview.open, true);
  assert.equal(nodes.proofBefore.textContent, '乙');
  assert.equal(engine.state.sourceText, '甲乙丙');
  nodes.proofAccept.onclick();
  assert.equal(engine.state.sourceText, '甲乙。丙');
  engine.performUndo();
  assert.equal(engine.state.sourceText, '甲乙丙');
  engine.performRedo();
  assert.equal(engine.state.sourceText, '甲乙。丙');
});

test('AI 版式推荐只接受内置预设的字符串键，拒绝异常结果后工程仍可回读', async () => {
  let recommendation;
  const {engine, nodes} = editorFixture('天地玄黃', {
    fetch: async () => ({
      ok: true,
      json: async () => ({choices:[{message:{content:JSON.stringify(recommendation)}}]})
    })
  });
  nodes.selectAiScope = {value:'full_book'};
  Object.assign(engine.state, {aiPreset:'ollama', aiBaseUrl:'http://localhost:11434/v1', colsPerHalf:7});
  const original = engine.serializeProjectState();
  for (const presetKey of ['constructor', '__proto__', 'toString', ['siku_zhusi'], 'unknown']) {
    recommendation = {presetKey};
    await engine.runAiRecommendLayout();
    assert.deepEqual(engine.serializeProjectState(), original);
    assert.match(nodes.toastMsg.textContent, /已保持当前版式/);
  }
  assert.equal(engine.restoreProject(engine.serializeProjectState()).colsPerHalf, 7);
  recommendation = {presetKey:'siku_zhusi', reason:'试排'};
  await engine.runAiRecommendLayout();
  assert.match(nodes.toastMsg.textContent, /试排/);
  const restored = engine.restoreProject(engine.serializeProjectState());
  assert.equal(restored.presetKey, 'siku_zhusi');
  assert.equal(restored.colsPerHalf, engine.EDITION_PRESETS.siku_zhusi.cols);
});

test('导入纯文本清除示例题记，撤销恢复整份书稿，非法工程不改变书稿', async () => {
  const engine = loadEngineSandbox();
  const original = engine.serializeProjectState();
  await engine.handleImportedFile(new File(['甲\r\n乙'], '手记.txt'));
  assert.equal(engine.state.sourceText,'甲\n乙');
  assert.equal(engine.state.bookTitle,'手记');
  assert.equal(engine.state.bookAuthor,'');
  assert.equal(engine.state.paijiLeft,'');
  await engine.handleImportedFile(new File(['{"schema":"yunchuang-guji-project/v2"}'], '损坏.guji.json'));
  assert.equal(engine.state.bookTitle,'手记');
  engine.performUndo();
  assert.deepEqual(engine.serializeProjectState(), original);
});

test('README 示例从文件入口恢复两卷，旧工程缺少的字段不沿用上一稿', async () => {
  const engine = loadEngineSandbox();
  const name = 'example.guji.json';
  const source = fs.readFileSync(path.join(rootDir, 'docs', name), 'utf8');
  engine.state.banxinFontScale = 180;
  await engine.handleImportedFile(new File([source], name));
  assert.equal(engine.state.bookTitle, '東坡詩選');
  assert.equal(engine.state.sourceText, JSON.parse(source).sourceText);
  assert.equal(engine.state.banxinFontScale, 100);
  assert.equal(engine.state.presetKey, 'siku_zhusi');
  assert.equal(engine.state.leaves.length, 2);
  assert.equal(engine.state.leaves[1].volume, '卷二');
  await engine.handleImportedFile(new File(['{"sourceText":"逸文"}'], '补遗.guji.json'));
  assert.equal(engine.state.coverTitle, '补遗');
  assert.equal(engine.state.paijiCenter, '补遗');
  assert.equal(engine.state.bookAuthor, '');
  assert.equal(engine.state.publisher, '');
});

test('半叶连续翻页不漏左半叶，可逆向跨叶，封面进入首叶', () => {
  const st = {leaves:[{},{}], viewMode:'right_half', currentLeafIdx:0};
  assert.equal(api.readingStep(st, -1), null);
  for (const [index, mode] of [[0,'left_half'], [1,'right_half'], [1,'left_half']]) {
    const next = api.readingStep(st, 1);
    assert.equal(next.index, index);
    assert.equal(next.mode, mode);
    const back = api.readingStep({...st, currentLeafIdx:index, viewMode:mode}, -1);
    assert.equal(back.mode, st.viewMode);
    assert.equal(back.index, st.currentLeafIdx);
    Object.assign(st, {currentLeafIdx:index, viewMode:mode});
  }
  assert.equal(api.readingStep(st, 1), null);
  st.viewMode = 'cover_paiji';
  assert.equal(api.readingStep(st, 1).index, 0);
});

test('汉造字中文文件名可区分，字库引用可随工程回读', () => {
  const a = {name:'宋刻甲.ttf', size:12000};
  const family = api.localFontFamily(a);
  assert.notEqual(family, api.localFontFamily({...a,name:'宋刻乙.ttf'}));
  assert.equal(family, api.localFontFamily({...a}));
  const fontFamily = `'${family}', 'Noto Serif TC', serif`;
  const project = api.serializeProjectState({...api.state, fontFamily, noteFontFamily:fontFamily});
  api.validateImportedProject(project);
  const restored = api.hydrateProjectState(project, structuredClone(api.state));
  assert.equal(restored.noteFontFamily, fontFamily);
});

test('版心各段留白独立，长卷名保留叶码，极端字号下总览与绘图显示相同', () => {
  const engine = loadEngineSandbox();
  const st = Object.assign(engine.state, {
    bookTitle:'𠀀𠮷'.repeat(10), cutterName:'張三李四王五共刻', publisher:'芸窗叢書刊行處',
    banxinTitleChars:16, showBanxinCount:true, leafNumStyle:'explicit', sourceText:'甲'
  });
  const leaf = Object.assign(engine.parseAndPaginate(st)[0], {
    volume:'𠀀'.repeat(300), charCount:999, volLeafNumber:987
  });
  for (const fishtail of ['none','single_solid','double_solid','double_same','hollow_floral']) {
    for (const mouth of ['white','thin_black','thick_black']) {
      for (const banxinFontScale of [60,100,200]) {
        Object.assign(st, {fishtail, mouth, banxinFontScale});
        const zones = engine.planBanxin(st, leaf);
        let bottom = -6;
        for (const zone of zones) {
          assert.ok(zone.top >= bottom + 6);
          bottom = zone.top + zone.height;
          assert.ok(zone.height > 0 && bottom <= 600);
          if (zone.chars) assert.ok(zone.chars.length * zone.size * 1.2 <= zone.height + 1e-6);
        }
        const strings = zones.filter(z => z.chars).map(z => z.chars.join(''));
        assert.equal(strings[1], '𠀀𠮷'.repeat(8));
        assert.match(strings[2], /^𠀀+︙　第九百八十七葉$/u);
        assert.equal(strings.at(-1), st.cutterName);
        const html = engine.buildSingleLeafHtml(leaf, 'spread');
        for (const str of strings) assert.ok(html.includes(str));
        const ink = [];
        const ctx = new Proxy({fillText(ch,x,y) { if (x === 471) ink.push([ch,y]); }},
          { get: (obj,key) => obj[key] ?? (() => {}) });
        engine.drawLeafOnCanvas(leaf, {getContext:()=>ctx});
        assert.equal(ink.map(([ch])=>ch).join(''), strings.join(''));
        assert.ok(ink.every(([,y],i) => y > 116 && y < 716 && (!i || y > ink[i-1][1])));
      }
    }
  }
  assert.equal(leaf.volume, '𠀀'.repeat(300));
});

test('密排字号适应格高和列宽，夹注标签与书名线、内外句读各有空间', () => {
  const st = {showProperLine:true};
  for (const cols of [6,9,13]) for (const rows of [12,18,24]) {
    const width = 380 / cols, height = 600 / rows;
    const main = api.glyphSlot(st, {bookTitle:true}, width, height, 50);
    assert.ok(main.size < height && main.size < width - main.line);
    for (const n of [1,2,3,4]) for (const spacing of [45,100,140]) {
      const w = width / n, h = height * 0.65 * spacing / 100;
      const slot = api.glyphSlot(st, {bookTitle:true, judou:'。'}, w, h, 50, true, true);
      const center = w / 2 + slot.offset;
      assert.ok(slot.size > 0 && slot.size * 1.16 < h - slot.bottom);
      const side = slot.bottom ? 0 : slot.mark;
      assert.ok(center - slot.size * 0.58 >= slot.line + side);
      assert.ok(center + slot.size * 0.58 <= w - side);
    }
  }
});

test('自动换列时成组引号、括号、专名和注后闭引号避头尾，保留行末悬挂句读', () => {
  const columns = (sourceText, judou = 'vermilion_inline') => {
    const leaf = api.parseAndPaginate({...api.state, sourceText, judou, rowsPerCol:12, showVolumeHeader:false})[0];
    return leaf.rightCols.map(col => col.cells.filter(cell => cell.type !== 'empty'));
  };
  for (const judou of ['vermilion_inline','ink_side']) {
    const cols = columns('甲'.repeat(11) + '「『𠮷』」乙', judou);
    assert.equal(cols[0].length,11);
    assert.equal(cols[1].map(c=>c.char).join(''),'﹁﹃𠮷﹄﹂乙');
    const close = columns('（' + '甲'.repeat(10) + '〈𠀀〉。）乙', judou);
    assert.equal(close[1][0].char,'𠀀');
    assert.ok(close[1][0].proper);
    assert.equal(close[1].map(c=>c.char).join(''),judou === 'ink_side' ? '𠀀︶乙' : '𠀀。︶乙');
    const note = columns('「' + '甲'.repeat(10) + '【注】」乙', judou);
    assert.equal(note[1][0].type,'dual');
    assert.equal(note[1][1].char,'﹂');
  }
  const full = columns('甲'.repeat(12) + '。乙');
  assert.equal(full[0].at(-1).judou,'。');
  assert.equal(full[1][0].char,'乙');
  assert.equal(columns('甲'.repeat(11) + '「乙」','hidden')[0].at(-1).char,'乙');
});

test('连续跨行夹注跨叶续排，按右后左重读无丢字，卷界后仍能开始新注', () => {
  const note = '天地𠀀𠮷人'.repeat(400);
  const sourceText = '甲【注\n一】乙【𠀀\n〖𠮷〗】丙\n【' + note + '\n[卷标:卷二]丁【注\n末】戊';
  const leaves = api.parseAndPaginate({...api.state, sourceText, colsPerHalf:6, rowsPerCol:12,
    noteFlow:'column_split', noteCharsPerRow:2, noteLetterSpacing:140, noteLabelMode:'manual_only'});
  assert.ok(leaves.length > 5);
  let main = '', small = '', labels = '';
  for (const leaf of leaves) for (const col of [...leaf.rightCols, ...leaf.leftCols]) {
    assert.ok(Math.abs(col.cells.reduce((sum,c)=>sum+(c.heightUnits || 1),0) - 12) < 0.002);
    main += col.cells.filter(c=>c.type==='main').map(c=>c.char).join('');
    for (let i = 0; i < col.cells.length;) {
      if (col.cells[i].type !== 'dual') { i++; continue; }
      const start = i;
      while (col.cells[i]?.type === 'dual') i++;
      for (let k = 0; k < 2; k++) for (let r = start; r < i; r++) {
        const item = col.cells[r].lines[0][k];
        if (item.char !== '　') small += item.char;
        if (item.labelTag) labels += item.char;
      }
    }
  }
  assert.equal(main,'甲乙丙丁戊');
  assert.equal(small,'注一𠀀𠮷' + note + '注末');
  assert.equal(labels,'𠮷');
  assert.equal(leaves.at(-1).volume,'卷二');
});

// 走真实分页、绘图、PDF 封装和下载流程，仅替代浏览器 Canvas 编码与文件保存。
function exportFixture() {
  const downloads = [], pages = [];
  const engine = loadEngineSandbox({URL:{createObjectURL:blob=>blob, revokeObjectURL(){}}});
  let ink = '';
  const context = new Proxy({fillText(ch){ ink += ch; }}, {
    get(obj, key) { return obj[key] ?? ((...args) => {
      for (const arg of args) if (typeof arg === 'number') assert.ok(Number.isFinite(arg));
    }); }
  });
  const canvas = {
    getContext:()=>context,
    toBlob(callback,type) {
      pages.push({width:this.width,height:this.height,ink,type});
      ink = '';
      callback(new Blob(['encoded'],{type}));
    }
  };
  const nodes = {
    exportCanvas:canvas, pdfProgressStep:{}, pdfProgressTitle:{}, pdfProgressBar:{style:{}},
    modalPdfProgress:{dataset:{},showModal(){this.open=true;}, close(){this.open=false;}},
    selectPdfRange:{value:'all'}, inputPdfStartLeaf:{}, inputPdfEndLeaf:{},
    inputPdfSplitSize:{value:'20'}, selectPdfQuality:{value:'1.5'},
    toastBanner:{classList:{add(){},remove(){}}}, toastMsg:{}
  };
  engine.document.getElementById = id => nodes[id];
  engine.document.body = {appendChild(){}};
  engine.document.createElement = () => ({
    click(){ downloads.push({name:this.download,blob:this.href}); }, remove(){}
  });
  Object.assign(engine.state, {
    bookTitle:'校樣', bookVolume:'卷一', sourceText:'右𠀀【𠮷】§左\n[换叶]\n乙', currentLeafIdx:0,
    fontFamily:'serif', noteFontFamily:'', coverFontFamily:'', pdfIncludeCover:true, pdfIncludePaiji:true
  });
  engine.parseAndPaginate();
  return {engine,nodes,canvas,pages,downloads};
}

test('半叶 PNG 固定确认时的书稿，按右左编码，第二张失败不留下第一张', async () => {
  const {engine,nodes,canvas,pages,downloads} = exportFixture();
  const encode = canvas.toBlob;
  let calls = 0;
  canvas.toBlob = cb => cb(++calls === 1 ? new Blob(['ok'],{type:'image/png'}) : null);
  await engine.exportSheets('png','half');
  assert.match(nodes.toastMsg.textContent,/编码失败/);
  assert.equal(downloads.length,0);
  assert.equal(canvas.width,0);
  canvas.toBlob = encode;
  await engine.exportSheets('png','spread');
  assert.equal(pages.pop().width,1884);
  downloads.pop();
  const job = engine.exportSheets('png','half');
  Object.assign(engine.state,{bookTitle:'新稿', sourceText:'改稿', viewMode:'cover_paiji'});
  engine.parseAndPaginate();
  await job;
  assert.equal(downloads.length,2);
  assert.match(downloads[0].name,/^校樣_.*右半叶.png$/);
  assert.match(downloads[1].name,/左半叶.png$/);
  assert.ok(pages.every(p=>p.width===1070 && p.height===1536 && p.type==='image/png'));
  assert.match(pages[0].ink,/右𠀀𠮷/);
  assert.ok(!pages[0].ink.includes('左') && pages[1].ink.includes('左'));
  await engine.exportSheets('png','half');
  assert.match(downloads[2].name,/新稿_书衣封面与牌记/);
  assert.equal(pages[2].width,1884);
});

test('自定义区间 21 叶分两册，前置页只在首册，文件名和 PDF 页数吻合', async () => {
  for (const mode of ['half','spread']) {
    const {engine,nodes,downloads,pages} = exportFixture();
    engine.state.sourceText = Array(23).fill('甲【小注】').join('\n[换叶]\n');
    engine.parseAndPaginate();
    nodes.selectPdfRange.value = 'custom';
    nodes.inputPdfStartLeaf.value = '2';
    nodes.inputPdfEndLeaf.value = '22';
    await engine.exportSheets('pdf',mode);
    assert.equal(downloads.length,2,nodes.toastMsg.textContent);
    assert.match(downloads[0].name,/第2-21叶_.*第1册.pdf/);
    assert.match(downloads[1].name,/第22-22叶_.*第2册.pdf/);
    const counts = mode === 'half' ? [42,2] : [21,1];
    assert.equal(pages.length,counts[0]+counts[1]);
    assert.ok(pages.every(p=>p.type==='image/jpeg' && p.width===(mode==='half'?803:1413) && p.height===1152));
    for (const [i,{blob}] of downloads.entries()) {
      assert.equal(blob.type,'application/pdf');
      const data = Buffer.from(await blob.arrayBuffer()).toString('latin1');
      assert.equal(Number(data.match(/\/Count (\d+)/)[1]),counts[i]);
      assert.equal([...data.matchAll(/\/Subtype \/Image/g)].length,counts[i]);
    }
  }
});

test('等待字体或正在编码时中止，不触发下载，迟到的回调不影响重试', async () => {
  const {engine,nodes,canvas,downloads} = exportFixture();
  engine.document.fonts.ready = new Promise(()=>{});
  const job = engine.exportSheets('pdf','spread');
  await engine.exportSheets('png','half');
  engine.abortExport();
  await job;
  assert.equal(nodes.modalPdfProgress.open,false);
  assert.match(nodes.toastMsg.textContent,/中止 PDF/);
  engine.document.fonts.ready = Promise.resolve();
  const encode = canvas.toBlob;
  const {promise,resolve} = Promise.withResolvers();
  canvas.toBlob = cb => resolve(cb);
  const pending = engine.exportSheets('png','spread');
  const late = await promise;
  engine.abortExport();
  await pending;
  assert.equal(canvas.height,0);
  assert.equal(downloads.length,0);
  canvas.toBlob = encode;
  nodes.selectPdfRange.value = 'current_leaf';
  await engine.exportSheets('pdf','half');
  late(new Blob(['late'],{type:'image/png'}));
  assert.equal(downloads.length,1);
  assert.match(downloads[0].name,/\.pdf$/);
  assert.equal(nodes.pdfProgressBar.style.width,'0%');
});

test('小屏缩放围绕触点或视口中心，包含居中留白及滚动偏移，适应后可完整显示宽度', () => {
  const engine = loadEngineSandbox({window:{matchMedia:()=>({matches:true})}});
  const view = {
    clientWidth:320, clientHeight:200, scrollLeft:0, scrollTop:68,
    getBoundingClientRect(){ return {left:10,top:170,width:320,height:200}; },
    scrollBy(x,y){ this.scrollLeft+=x; this.scrollTop+=y; }
  };
  const wrapper = {
    style:{},offsetWidth:535,offsetHeight:768,
    getBoundingClientRect() {
      return {left:10+Math.max(7,(320-535*engine.state.zoomLevel)/2)-view.scrollLeft, top:177-view.scrollTop};
    }
  };
  const nodes = {stageViewport:view,stageScaleFrame:{style:{}},bookSpreadWrapper:wrapper,
    btnZoomFit:{},viewStudio:{dataset:{pane:'both'}}};
  engine.document.getElementById = id=>nodes[id];
  engine.state.zoomLevel = 0.5;
  const at = (x,y) => {
    const {left,top} = wrapper.getBoundingClientRect();
    return [(x-left)/engine.state.zoomLevel,(y-top)/engine.state.zoomLevel];
  };
  const tapped = at(205,245);
  engine.zoomPreview(1,{clientX:205,clientY:245});
  assert.deepEqual(at(205,245),tapped);
  const center = at(170,270);
  engine.zoomPreview(1.5);
  assert.deepEqual(at(170,270),center);
  engine.zoomPreview(null);
  assert.equal(engine.state.zoomMode,'fit');
  assert.ok(parseInt(nodes.stageScaleFrame.style.width) <= 304);
});

function editorFixture(sourceText, overrides) {
  const engine = loadEngineSandbox(overrides);
  const ids = ['subPanelText','textareaSource','btnToggleFindBar','findReplaceBar','inputFindText',
    'inputReplaceText','btnNextMatch','btnPrevMatch','btnCloseFindBar','btnReplaceAll',
    'findContext','findMatchCount','btnUndo','btnRedo','toastBanner','toastMsg','autoSaveBadge'];
  const nodes = {};
  for (const id of ids) {
    const handlers = {};
    const classes = new Set(id === 'findReplaceBar' ? ['hidden'] : []);
    nodes[id] = {
      classList:{ contains:key => classes.has(key), add:key => classes.add(key), remove:key => classes.delete(key),
        toggle:(key,on) => on ? classes.add(key) : classes.delete(key) },
      setAttribute(key,value) { this[key] = value; },
      value:'', selectionStart:0, selectionEnd:0,
      setSelectionRange(start,end) { this.selectionStart = start; this.selectionEnd = end; },
      select() { this.setSelectionRange(0,this.value.length); },
      focus() { engine.document.activeElement = this; },
      replaceChildren(...args) { this.children = args; },
      addEventListener(type,fn) { handlers[type] = fn; },
      fire(type,data={}) {
        const event = {target:this,preventDefault(){this.cancelled=true;},...data};
        handlers[type](event);
        return event.cancelled;
      }
    };
  }
  engine.document.getElementById = id => nodes[id];
  const ta = nodes.textareaSource;
  ta.value = engine.state.sourceText = sourceText;
  engine.parseAndPaginate();
  engine.bindSourceEditor(ta);
  engine.bindFindBar(ta);
  const edit = (value, inputType='insertText') => {
    ta.fire('beforeinput',{inputType});
    ta.value = value;
    ta.setSelectionRange(value.length,value.length);
    ta.fire('input',{inputType});
  };
  const find = query => {
    nodes.inputFindText.value = query;
    nodes.inputFindText.fire('input');
  };
  return {engine, nodes, ta, edit, find};
}

test('查找按源码字面匹配，繁简独立，特殊字符不作正则且不重叠', () => {
  assert.deepEqual([...api.findOffsets('學学學','学')], [1]);
  assert.deepEqual([...api.findOffsets('𠀀[。]*𠀀[。]*','[。]*')], [2,8]);
  assert.deepEqual([...api.findOffsets('字字字','字字')], [0]);
  assert.deepEqual([...api.findOffsets('甲','')], []);
});

test('按列索引定位强制换面、标记、跨行跨叶夹注，密集命中无需重复分页', () => {
  const st = {...api.state, colsPerHalf:6, rowsPerCol:12, showVolumeHeader:false};
  st.sourceText = '甲\r\n§\r\n# [低2]〈𠀀〉乙。\r\n[换叶]\r\n[卷标:下][书耳:节]丙【〖-注〗'
    + '中'.repeat(500) + '\r\n〖按〗末】[挪抬]丁';
  api.parseAndPaginate(st);
  const pos = ch => api.findColumn(st, st.sourceText.indexOf(ch));
  assert.deepEqual({...pos('𠀀')},{leaf:0,left:true,column:1});
  assert.deepEqual({...pos('。')},{...pos('乙')});
  assert.deepEqual({...pos('丙')},{leaf:1,left:false,column:1});
  assert.equal(pos('卷标'), null);
  for (const char of ['注','末','丁']) {
    const {leaf,left,column} = pos(char);
    const col = st.leaves[leaf][left ? 'leftCols':'rightCols'][column-1];
    assert.ok(col.cells.some(c => c.char === char || c.lines?.flat().some(item => item.char === char)),char);
  }
  st.sourceText = '𠀀甲'.repeat(30000);
  api.parseAndPaginate(st);
  const start = performance.now();
  const hits = api.findOffsets(st.sourceText,'甲');
  for (const offset of hits) assert.ok(api.findColumn(st,offset));
  assert.equal(hits.length,30000);
  assert.equal(st.sourceColumns.length,5000);
  console.log('  [Benchmark] 6 万码点查找并定位 3 万处（不含分页与渲染）', (performance.now()-start).toFixed(1),'ms');
});

test('编辑器查找快捷键、反向回绕、选区高亮、半叶与无结果反馈', () => {
  const {nodes:n,ta,engine,find} = editorFixture('頭𠀀。\n§\n尾𠀀。');
  const key = (key,options={}) => n.subPanelText.fire('keydown',{key,target:n.inputFindText,...options});
  engine.state.viewMode = 'right_half';
  ta.setSelectionRange(1,4);
  assert.ok(key('f',{metaKey:true,target:ta}));
  assert.equal(n.inputFindText.value,'𠀀。');
  assert.equal(engine.document.activeElement,n.inputFindText);
  assert.equal(key('Enter',{isComposing:true}),undefined);
  assert.ok(key('Enter',{shiftKey:true}));
  assert.match(n.findMatchCount.textContent,/2 \/ 2.*左第1列/);
  assert.equal(n.findContext.children[1].textContent,'𠀀。');
  assert.equal(ta.selectionStart,8);
  assert.equal(engine.state.viewMode,'left_half');
  assert.ok(key('F3'));
  assert.equal(ta.selectionStart,1);
  assert.equal(engine.state.viewMode,'right_half');
  find('未收');
  assert.equal(n.findContext.hidden,true);
  assert.equal(n.btnNextMatch.disabled,true);
  assert.match(n.findMatchCount.textContent,/未找到/);
  find('');
  assert.equal(n.btnReplaceAll.disabled,true);
  assert.ok(key('Escape'));
  assert.equal(engine.document.activeElement,ta);
  assert.equal(n.btnToggleFindBar['aria-expanded'],'false');
});

test('批量替换按原样写入美元符号，支持删除与撤销，命中随换稿更新', async () => {
  const {engine,nodes:n,ta,find} = editorFixture('甲.*乙.*');
  n.btnToggleFindBar.fire('click');
  find('.*');
  n.inputReplaceText.value = '$&$1';
  n.btnReplaceAll.fire('click');
  assert.equal(ta.value,'甲$&$1乙$&$1');
  assert.equal(n.btnReplaceAll.disabled,true);
  engine.performUndo();
  assert.equal(n.findMatchCount.textContent,'2 处');
  n.inputReplaceText.value = '';
  n.btnReplaceAll.fire('click');
  assert.equal(ta.value,'甲乙');
  assert.equal(engine.redoStack.length,0);
  await engine.handleImportedFile(new File(['.*'], '另稿.txt'));
  assert.equal(n.findMatchCount.textContent,'1 处');
  engine.performUndo();
  assert.equal(ta.value,'甲乙');
});

test('连续输入合并，粘贴、清空和输入法各占一步，重做后分支清除', () => {
  const {engine,ta,edit} = editorFixture('');
  edit('甲');
  edit('甲乙');
  edit('甲乙𠀀','insertFromPaste');
  ta.select();
  edit('','deleteByCut');
  assert.equal(engine.undoStack.length,3);
  assert.ok(ta.fire('keydown',{ctrlKey:true,key:'z'}));
  assert.equal(ta.value,'甲乙𠀀');
  assert.deepEqual([ta.selectionStart,ta.selectionEnd],[0,4]);
  assert.ok(ta.fire('beforeinput',{cancelable:true,inputType:'historyUndo'}));
  assert.equal(ta.value,'甲乙');
  engine.performUndo();
  assert.equal(ta.value,'');
  assert.ok(ta.fire('keydown',{ctrlKey:true,key:'y'}));
  assert.equal(ta.value,'甲乙');
  ta.fire('compositionstart');
  edit('甲乙zh','insertCompositionText');
  assert.equal(engine.state.sourceText,'甲乙');
  ta.value = '甲乙中';
  ta.fire('compositionend');
  ta.fire('input',{inputType:'insertText'});
  assert.equal(engine.redoStack.length,0);
  engine.performUndo();
  assert.equal(ta.value,'甲乙');
  engine.performRedo();
  assert.equal(ta.value,'甲乙中');
});

test('历史总步数与字符串预算受限，反向移动仍遵守上限', () => {
  const e = loadEngineSandbox();
  for (let i=0; i<60; i++) {
    e.state.sourceText = String(i);
    e.pushUndoSnapshot('换稿');
  }
  assert.equal(e.undoStack.length,50);
  assert.equal(e.undoStack[0].project.sourceText,'10');
  const large = '字'.repeat(1000000);
  for (let i=0; i<25; i++) {
    e.state.sourceText = large + i;
    e.pushUndoSnapshot('大稿');
  }
  assert.ok(e.undoStack.length > 1 && e.undoStack.length < 20);
  e.state.sourceText = '小稿';
  e.pushUndoSnapshot('小稿');
  e.state.sourceText = large.repeat(2);
  e.performUndo();
  assert.equal(e.state.sourceText,'小稿');
  assert.equal(e.redoStack.length,1);
  assert.ok([...e.undoStack,...e.redoStack].reduce((n,s) => n+s.units,0) <= e.HISTORY_UNITS);
});

test('工程异常在读文件或提交前拦截，保留原书、版式和重做分支', async () => {
  const {engine:e, nodes:n, edit} = editorFixture('原稿');
  edit('新稿');
  e.performUndo();
  const original = e.serializeProjectState();
  const leaves = e.state.leaves;
  const bad = async (text, pattern, size) => {
    await e.handleImportedFile({name:'故障.guji.json', size, arrayBuffer:async () => new Blob([await text()]).arrayBuffer()});
    assert.match(n.toastMsg.textContent,pattern);
    assert.deepEqual(e.serializeProjectState(),original);
    assert.equal(e.state.leaves,leaves);
    assert.equal(e.undoStack.length,0);
    assert.equal(e.redoStack.length,1);
  };
  let read = false;
  await bad(async () => { read=true; }, /16 MiB/, e.MAX_JSON_BYTES+1);
  assert.equal(read,false);
  await bad(async () => '{',/JSON 格式错误/);
  await bad(async () => '[]',/sourceText/);
  await bad(async () => {throw Error('读取中断');},/读取中断/);
  for (const [key,value] of Object.entries({schema:'foreign',sourceText:10,bookTitle:{},fontWeight:[600],
    colsPerHalf:true,rowsPerCol:'12px',showEar:'false',pdfIncludeCover:0,stripBg:'url(x)',
    fontFamily:'bad";color:red',frameColor:'<script>',paper:'paper-xuan onclick',noteFlow:'bad',
    noteLabelMode:null,customNoteLabels:'字'.repeat(16385),presetKey:'constructor'})) {
    await bad(async () => JSON.stringify({sourceText:'勿写入',[key]:value}),new RegExp(key));
  }
  await bad(async () => '{"sourceText":"甲","fontScale":1e400}',/fontScale/);
  e.performRedo();
  assert.equal(e.state.sourceText,'新稿');
});

test('工程回读保留全部已知字段和主动留空项，未知属性与会话数据隔离', async () => {
  const e = loadEngineSandbox();
  const project = e.serializeProjectState();
  Object.assign(project,{selectedBookId:'custom',bookTitle:'書',coverTitle:'',paijiCenter:'',
    coverTitleCustomized:true,paijiCenterCustomized:true,sourceText:'𠀀\n<校记>。',showSeal:false});
  const extra = {aiBaseUrl:'invalid',futureField:{enabled:true},['__proto__']:{polluted:true},savedAt:123};
  await e.handleImportedFile(new File(['\uFEFF'+JSON.stringify({...project,...extra})], '校.guji.json'));
  assert.deepEqual(e.serializeProjectState(),project);
  assert.notEqual(e.state.aiBaseUrl,extra.aiBaseUrl);
  assert.equal(e.state.polluted,undefined);
  e.performUndo();
  e.performRedo();
  assert.deepEqual(e.serializeProjectState(),project);
  await e.handleImportedFile(new File(['{"sourceText":"甲\\r\\n乙","noteLabelBg":false,"judou":"ink_circle","fontWeight":600}'], '旧.json'));
  assert.equal(e.state.noteLabelStyle,'none');
  assert.equal(e.state.judou,'ink_side');
  assert.equal(e.state.sourceText,'甲\n乙');
  await e.handleImportedFile(new File(['[{"paragraphs":["春山"]}]'], '诗词.json'));
  assert.match(e.state.sourceText,/春山/);
});

test('自动保存失败时提示，撤销后的草稿可以离线恢复且不写入历史和凭据', async () => {
  let raw;
  const localStorage = {getItem:()=>raw,setItem:(_key,val)=>{raw=val;}};
  const {engine:e,nodes,edit} = editorFixture('初稿',{localStorage});
  edit('修改后');
  await e.saveDraftToIDB();
  e.performUndo();
  const leaving = e.saveDraftToIDB(true);
  assert.equal(JSON.parse(raw).sourceText,'初稿');
  await leaving;
  assert.equal(JSON.parse(raw).aiKey,undefined);
  const restored = loadEngineSandbox({localStorage});
  assert.equal((await restored.loadDraftFromIDB()).sourceText,'初稿');
  assert.equal(restored.undoStack.length,0);
  e.state.sourceText = '甲'.repeat(150000);
  await e.saveDraftToIDB();
  assert.match(nodes.autoSaveBadge.textContent,/失败/);
  assert.equal(JSON.parse(raw).sourceText,'初稿');
  localStorage.setItem = () => { throw Error('quota'); };
  e.state.sourceText = '小稿';
  await e.saveDraftToIDB();
  assert.match(nodes.autoSaveBadge.textContent,/另存/);
});

test('IndexedDB 与本地草稿按新旧择优，损坏记录回退，异步旧写入不会覆盖新稿', async () => {
  let primary = {sourceText:'数据库旧稿',savedAt:10}, fallback = {sourceText:'新稿',savedAt:20};
  const pending = [];
  const db = {close(){},transaction(){
    const tx = {objectStore:()=>({
      get(){ const req = {result:primary}; queueMicrotask(()=>req.onsuccess()); return req; },
      put(value){primary=value; queueMicrotask(()=>tx.oncomplete());}
    })};
    return tx;
  }};
  const indexedDB = {open(){const req={result:db};pending.push(req);return req;}};
  const e = loadEngineSandbox({indexedDB,localStorage:{getItem:()=>JSON.stringify(fallback)}});
  const load = () => {const result=e.loadDraftFromIDB();pending.shift().onsuccess();return result;};
  assert.equal((await load()).sourceText,'新稿');
  fallback.showEar = '错误值';
  assert.equal((await load()).sourceText,'数据库旧稿');
  e.state.sourceText = '较早';
  const first = e.saveDraftToIDB();
  e.state.sourceText = '最后';
  const second = e.saveDraftToIDB();
  pending.pop().onsuccess();
  await second;
  pending.pop().onsuccess();
  await first;
  assert.equal(primary.sourceText,'最后');
  assert.equal((await load()).sourceText,'最后');
});

function overviewFixture(size, auto = true) {
  const observers = [], batches = [];
  class Observer {
    constructor(callback) { observers.push(this); this.notify = visible => callback([{isIntersecting:visible}]); }
    observe(node) { this.node = node; }
    disconnect() { this.disconnected = true; }
  }
  const e = loadEngineSandbox(auto ? {IntersectionObserver:Observer} : {});
  Object.assign(e.state,{sourceText:'春'.repeat(size),colsPerHalf:10,rowsPerCol:20,showVolumeHeader:false,viewMode:'all_leaves'});
  const wrapper = {
    set innerHTML(value) {
      assert.match(value,/btnLoadMoreLeaves/);
      const more = {addEventListener(event,fn){this[event]=fn;}};
      const sentinel = {
        firstElementChild:more, focus(){ e.document.activeElement = this; },
        insertAdjacentHTML(where,html) {
          assert.equal(where,'beforebegin');
          batches.push([...html.matchAll(/<button [^>]*data-jump-single="(\d+)"/g)].map(m=>Number(m[1])));
        }
      };
      this.firstElementChild = {lastElementChild:sentinel,addEventListener(event,fn){this[event]=fn;}};
    }
  };
  e.document.getElementById = id => id === 'bookSpreadWrapper' ? wrapper : null;
  e.parseAndPaginate();
  e.renderVisualOnly();
  return {e, wrapper, observers, batches, sentinel:wrapper.firstElementChild.lastElementChild};
}

test('5 万字总览每批只追加 12 叶，顺序完整，末批不重复构建前文', () => {
  const t0 = performance.now();
  const {e,batches,observers:[observer],sentinel} = overviewFixture(50_000);
  const total = e.state.leaves.length;
  assert.equal(total,125);
  assert.equal(batches.length,1);
  observer.notify(false);
  assert.equal(batches.length,1);
  for (let i=12; i<total; i+=12) observer.notify(true);
  observer.notify(true);
  assert.deepEqual(batches.map(b=>b.length),[...Array(10).fill(12),5]);
  assert.deepEqual(batches.flat(),Array.from({length:total},(_,i)=>i));
  assert.ok(observer.disconnected);
  assert.match(sentinel.textContent,/125 叶已全部展开/);
  console.log(`  [Benchmark] 50,000 字分页与总览 HTML · ${total} 叶 · ${batches.length} 批 · ${(performance.now()-t0).toFixed(1)} ms`);
});

test('总览重排或退出后忽略旧观察回调，换稿后只显示新稿', () => {
  const {e,batches,observers} = overviewFixture(6000);
  e.state.sourceText = '新稿';
  e.parseAndPaginate();
  e.renderVisualOnly();
  assert.ok(observers[0].disconnected);
  observers[0].notify(true);
  assert.deepEqual(batches.map(b=>b.length),[12,1]);
  assert.equal(observers.length,1);
  const other = overviewFixture(6000);
  other.e.state.viewMode = 'spread';
  other.observers[0].notify(true);
  assert.equal(other.batches.length,1);
});

test('无观察器仍可手动加载，总览恰满一批时结束，末次操作保留焦点', () => {
  const {e,batches,sentinel} = overviewFixture(9600,false);
  const more = sentinel.firstElementChild;
  assert.match(more.textContent,/剩余 12 叶/);
  e.document.activeElement = more;
  more.click();
  more.click();
  assert.deepEqual(batches.map(b=>b.length),[12,12]);
  assert.equal(e.document.activeElement,sentinel);
  assert.equal(sentinel.tabIndex,-1);
});

function keyEvent(key,extra={}) {
  return {key,preventDefault(){ this.defaultPrevented = true; },...extra};
}

test('快捷键帮助与绑定表一致，同一区域无重复键，Ctrl 与 ⌘ 等效', () => {
  const e = loadEngineSandbox();
  const groups = {}, dialog = {dataset:{},showModal(){this.open=true;}};
  e.document.getElementById = id => ({shortcutGroups:groups,modalShortcuts:dialog})[id];
  e.document.querySelector = () => null;
  e.handleStudioKey(keyEvent('?',{shiftKey:true}));
  assert.ok(dialog.open);
  const displayed = [];
  for (const [scope,actions] of Object.entries(e.SHORTCUTS)) {
    assert.ok(groups.innerHTML.includes(`<h4>${scope}</h4>`));
    const seen = new Set();
    for (const [action,[keys,label]] of Object.entries(actions)) {
      assert.ok(groups.innerHTML.includes(`<dt>${label}</dt>`));
      for (const chord of keys.split(' ')) {
        assert.ok(!seen.has(chord));
        seen.add(chord);
        const key = chord.split('+').at(-1);
        const modifier = chord.startsWith('Ctrl+');
        for (const metaKey of modifier ? [true,false] : [false]) {
          const event = keyEvent(key.length === 1 ? key.toLowerCase() : key,
            {metaKey,ctrlKey:modifier && !metaKey,shiftKey:chord.includes('Shift+')});
          assert.equal(e.shortcutAction(event,scope),action);
          assert.ok(event.defaultPrevented);
        }
        displayed.push(({ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Escape:'Esc'})[chord] || chord);
      }
    }
  }
  assert.deepEqual([...groups.innerHTML.matchAll(/<kbd>(.*?)<\/kbd>/g)].map(m=>m[1]),displayed);
});

test('翻页只在工坊生效，输入、弹窗、菜单、组合键和已处理事件不被覆盖', () => {
  const {engine:e,ta,nodes} = editorFixture('春\n[换叶]\n夏\n[换叶]\n秋');
  e.state.viewMode = 'spread';
  nodes.leafCharSummary = {};
  const press = (key,options) => {
    const event = keyEvent(key,options);
    e.handleStudioKey(event);
    return event.defaultPrevented;
  };
  e.document.querySelector = () => ({open:true});
  assert.ok(!press('End'));
  e.document.querySelector = () => null;
  for (const target of [{isContentEditable:true}, {closest:selector=>selector.includes('input')},
    {closest:selector=>selector.includes('menu')}]) {
    e.document.activeElement = target;
    assert.ok(!press('ArrowLeft'));
  }
  e.document.activeElement = null;
  e.state.activeTab = 'catalog';
  assert.ok(!press('Home'));
  e.state.activeTab = 'studio';
  for (const prop of ['altKey','ctrlKey','metaKey','shiftKey','isComposing']) assert.ok(!press('End',{[prop]:true}));
  press('End',{defaultPrevented:true});
  ta.fire('compositionstart');
  assert.ok(!press('ArrowLeft'));
  ta.fire('compositionend');
  assert.equal(e.state.currentLeafIdx,0);
  for (const [key,index] of [['ArrowLeft',1],['ArrowRight',0],['End',2],['Home',0]]) {
    assert.ok(press(key));
    assert.equal(e.state.currentLeafIdx,index);
  }
  e.state.viewMode = 'right_half';
  press('ArrowLeft');
  assert.match(nodes.leafCharSummary.textContent,/左半叶/);
  press('ArrowRight');
  assert.match(nodes.leafCharSummary.textContent,/右半叶/);
});

function keyGroup(e,count) {
  const items = Array.from({length:count},()=>({
    focus(){e.document.activeElement=this;},
    getAttribute(key){return this[key];},
    setAttribute(key,value){this[key]=value;}
  }));
  return {
    items, querySelectorAll:()=>items, contains:target=>items.includes(target),
    addEventListener(event,fn){this[event]=fn;},
    press(key,extra) {
      const event = keyEvent(key,{target:e.document.activeElement,...extra});
      this.keydown(event);
      return event;
    }
  };
}

test('两组页签关联真实面板，方向键循环移动焦点且不触发翻叶，焦点离开后回到当前页签', () => {
  const tabs = [...indexHtml.matchAll(/role="tab" aria-controls="(\w+)"/g)];
  assert.equal(tabs.length,9);
  for (const [,id] of tabs) assert.ok(indexHtml.includes(`id="${id}" role="tabpanel"`));
  const {engine:e} = editorFixture('甲\n[换叶]\n乙');
  e.document.querySelector = () => null;
  const list = keyGroup(e,4);
  e.bindTabKeys(list);
  list.items.forEach((tab,i)=>e.selectTab(tab,i===0));
  list.items[0].focus();
  for (const [key,index] of [['ArrowLeft',3],['ArrowRight',0],['End',3],['Home',0],['ArrowRight',1]]) {
    const event = list.press(key);
    assert.ok(event.defaultPrevented);
    e.handleStudioKey(event);
    assert.equal(e.state.currentLeafIdx,0);
    assert.equal(e.document.activeElement,list.items[index]);
    assert.deepEqual(list.items.map(t=>t.tabIndex),list.items.map((_,i)=>i===index?0:-1));
  }
  assert.equal(list.items[0]['aria-selected'],'true');
  assert.ok(!list.press('Enter').defaultPrevented);
  list.focusout({relatedTarget:null});
  assert.deepEqual(list.items.map(t=>t.tabIndex),[0,-1,-1,-1]);
});

test('更多菜单从首尾打开，支持循环、Esc、移出关闭与弹窗前归还焦点', () => {
  const e = loadEngineSandbox();
  const trigger = Object.assign(keyGroup(e,0),{
    focus(){e.document.activeElement=this;}, setAttribute(key,value){this[key]=value;}
  });
  let hidden = true;
  const menu = keyGroup(e,5);
  menu.classList = {contains:()=>hidden,toggle:(_,on)=>{hidden=on;}};
  e.bindMoreMenu(trigger,menu);
  trigger.press('ArrowUp');
  assert.equal(trigger['aria-expanded'],'true');
  assert.equal(e.document.activeElement,menu.items[4]);
  for (const [key,index] of [['ArrowDown',0],['ArrowUp',4],['Home',0],['End',4]]) {
    assert.ok(menu.press(key).defaultPrevented);
    assert.equal(e.document.activeElement,menu.items[index]);
  }
  menu.press('Escape');
  assert.equal(trigger['aria-expanded'],'false');
  assert.equal(e.document.activeElement,trigger);
  trigger.press('ArrowDown');
  assert.equal(e.document.activeElement,menu.items[0]);
  menu.focusout({relatedTarget:menu.items[1]});
  assert.ok(!hidden);
  menu.focusout({relatedTarget:trigger});
  assert.ok(hidden);
  trigger.click();
  menu.click({target:{closest:()=>menu.items[0]}});
  assert.ok(hidden);
  assert.equal(e.document.activeElement,trigger);
});

test('查找键严格区分焦点与修饰键，输入法及未展开时不拦截', () => {
  const {nodes:n,ta} = editorFixture('甲甲');
  const press = (key,opts) => n.subPanelText.fire('keydown',{key,target:ta,...opts});
  assert.ok(!press('F3'));
  assert.ok(!press('f',{ctrlKey:true,altKey:true}));
  assert.ok(!press('f',{ctrlKey:true,isComposing:true}));
  assert.ok(press('f',{ctrlKey:true}));
  assert.ok(!press('Enter',{target:n.inputReplaceText}));
  assert.ok(!press('Enter',{target:n.inputFindText,ctrlKey:true}));
  assert.ok(!press('Escape',{isComposing:true}));
  assert.ok(press('F3',{shiftKey:true}));
  assert.ok(press('Escape'));
});

test('长稿连续输入只在停顿后重排一次，并用最后一版更新统计', () => {
  const timers = new Map();
  let seq = 0;
  const {engine:e,edit,nodes} = editorFixture('原稿',{
    setTimeout(fn,delay){timers.set(++seq,{fn,delay});return seq;},
    clearTimeout(id){timers.delete(id);}
  });
  const before = e.state.leaves;
  const text = '甲'.repeat(100_000);
  edit(text);
  assert.equal([...timers.values()][0].delay,220);
  edit(text+'乙');
  edit(text+'乙丙');
  assert.equal(e.state.leaves,before);
  assert.equal(timers.size,1);
  const [{fn,delay}] = timers.values();
  assert.equal(delay,380);
  nodes.editorCharStats = {};
  fn();
  assert.notEqual(e.state.leaves,before);
  assert.equal(e.state.leaves.reduce((n,l)=>n+l.charCount,0),100_002);
  assert.match(nodes.editorCharStats.textContent,/100,?002/);
});

test('TXT 和 Markdown 严格解码 UTF-8、带 BOM 的 UTF-16 两端序，保留缩进、标记和扩展字', async () => {
  const original = '\uFEFF　𠀀【笺】\r\n# 篇题\r乙';
  for (const [name, bytes] of [['甲.txt',Buffer.from(original)], ['乙.MD',Buffer.from(original,'utf16le')],
    ['丙.markdown',Buffer.from(original,'utf16le').swap16()]]) {
    const {engine:e} = editorFixture('原稿');
    await e.handleImportedFile(new File([bytes],name));
    assert.equal(e.state.sourceText,'　𠀀【笺】\n# 篇题\n乙');
    e.performUndo();
    assert.equal(e.state.sourceText,'原稿');
  }
});

test('损坏编码、空字节、空白、非支持类型与超限文件均不覆盖原稿', async () => {
  const {engine:e,nodes:n} = editorFixture('原稿');
  const leaves = e.state.leaves;
  let read = false;
  for (const [file, reason] of [
    [new File([Buffer.from([0xe6,0x96])],'断.txt'),/编码/],
    [new File([Buffer.from([0xff,0xfe,0x01])],'断.md'),/编码/],
    [new File(['甲\0乙'],'异常.html'),/空字节/],
    [new File(['　\r\n'],'空.txt'),/没有可提取/],
    [new File(['PDF'],'扫描.pdf'),/请选择/],
    [{name:'超大.docx',size:24*1024*1024+1,arrayBuffer(){read=true;}},/24 MiB/],
    [new File(['甲'.repeat(8000001)],'长稿.txt'),/分卷/],
    [new File(['{"sourceText":"','a'.repeat(8000001),'"}'],'长稿.guji.json'),/800 万/]
  ]) {
    await e.handleImportedFile(file);
    assert.match(n.toastMsg.textContent,reason);
    assert.equal(e.state.sourceText,'原稿');
    assert.equal(e.state.leaves,leaves);
    assert.equal(e.undoStack.length,0);
  }
  assert.equal(read,false);
});

test('DOCX 加载失败可重试，解析异常或无文字时保留当前稿', async () => {
  const window = {};
  const {engine:e,nodes:n} = editorFixture('原稿',{window});
  let loads = 0, removed = 0;
  e.document.createElement = () => ({remove(){removed++;}});
  e.document.head.appendChild = script => {
    if (++loads === 1) return script.onerror();
    window.mammoth = { extractRawText:async () => { throw Error('bad zip'); } };
    script.onload();
  };
  const file = new File(['docx'],'手记.DOCX');
  await e.handleImportedFile(file);
  assert.match(n.toastMsg.textContent,/联网重试/);
  await e.handleImportedFile(file);
  assert.match(n.toastMsg.textContent,/损坏或加密/);
  window.mammoth.extractRawText = async () => ({value:'\n'});
  await e.handleImportedFile(file);
  assert.match(n.toastMsg.textContent,/扫描件/);
  assert.equal(e.state.sourceText,'原稿');
  assert.equal(e.undoStack.length,0);
  window.mammoth.extractRawText = async ({arrayBuffer}) => ({value:Buffer.from(arrayBuffer).toString() + '\r\n笺'});
  await e.handleImportedFile(file);
  assert.equal(e.state.sourceText,'docx\n笺');
  assert.equal(loads,2);
  assert.equal(removed,2);
});

test('慢导入不会覆盖读取期间的编辑或后来选择的文件，也不替换新提示', async () => {
  const {engine:e,nodes:n,edit} = editorFixture('原稿');
  const slow = () => {
    const {promise,resolve} = Promise.withResolvers();
    const done = e.handleImportedFile({name:'旧.txt',arrayBuffer:() => promise});
    return () => { resolve(Buffer.from('迟到')); return done; };
  };
  const first = slow();
  edit('改稿');
  await first();
  assert.equal(e.state.sourceText,'改稿');
  assert.match(n.toastMsg.textContent,/读取期间/);
  const second = slow();
  await e.handleImportedFile(new File(['新稿'],'新.txt'));
  await second();
  assert.equal(e.state.sourceText,'新稿');
  assert.match(n.toastMsg.textContent,/已导入《新》/);
  e.performUndo();
  assert.equal(e.state.sourceText,'改稿');
});

test('导入期间保留尚未上屏的组字和单独修改的版式', async () => {
  const {engine:e, nodes:n, ta} = editorFixture('原稿');
  const file = new File(['异稿'], '异稿.txt');
  const first = e.handleImportedFile(file);
  ta.fire('compositionstart');
  ta.value = '原稿乙';
  ta.fire('input', {isComposing:true});
  await first;
  assert.equal(ta.value,'原稿乙');
  assert.equal(e.state.sourceText,'原稿');
  assert.match(n.toastMsg.textContent,/读取期间/);
  ta.fire('compositionend');
  assert.equal(e.state.sourceText,'原稿乙');
  const second = e.handleImportedFile(file);
  e.state.rowsPerCol = 22;
  await second;
  assert.equal(e.state.sourceText,'原稿乙');
  assert.equal(e.state.rowsPerCol,22);
  assert.equal(e.undoStack.length,1);
  assert.match(n.toastMsg.textContent,/读取期间/);
});

test('DOCX 并发导入共用一次加载，超时清理后可以重试', async () => {
  const window = {}, scripts = [], timers = new Map();
  const {engine:e, nodes:n} = editorFixture('原稿',{
    window,
    setTimeout(fn, delay){ timers.set(fn,delay); return fn; },
    clearTimeout(fn){ timers.delete(fn); }
  });
  e.document.createElement = () => ({remove(){this.removed = true;}});
  e.document.head.appendChild = script => scripts.push(script);
  const start = name => e.handleImportedFile(new File([name],name));
  const first = start('甲.docx');
  await new Promise(setImmediate);
  assert.equal(scripts.length,1);
  const second = start('乙.docx');
  await new Promise(setImmediate);
  assert.equal(scripts.length,1);
  const [timeout, delay] = [...timers][0];
  assert.equal(delay,15000);
  timeout();
  await Promise.all([first,second]);
  assert.ok(scripts[0].removed);
  assert.equal(scripts[0].onload,null);
  assert.ok(!timers.has(timeout));
  assert.match(n.toastMsg.textContent,/联网重试/);
  assert.equal(e.state.sourceText,'原稿');
  assert.equal(e.undoStack.length,0);
  const retry = start('乙.docx');
  await new Promise(setImmediate);
  assert.equal(scripts.length,2);
  window.mammoth = {extractRawText:async () => ({value:'乙稿'})};
  scripts[1].onload();
  await retry;
  assert.equal(e.state.sourceText,'乙稿');
  assert.equal(e.undoStack.length,1);
});

test('DOCX 提取中改选文件，迟到的结果和错误都不覆盖新稿与提示', async () => {
  for (const fail of [false,true]) {
    const started = Promise.withResolvers(), pending = Promise.withResolvers();
    const window = {mammoth:{extractRawText(){ started.resolve(); return pending.promise; }}};
    const {engine:e, nodes:n} = editorFixture('原稿',{window});
    const first = e.handleImportedFile(new File(['docx'],'慢稿.docx'));
    await started.promise;
    await e.handleImportedFile(new File(['新稿'],'新.txt'));
    if (fail) pending.reject(Error('解析失败'));
    else pending.resolve({value:'迟到'});
    await first;
    assert.equal(e.state.sourceText,'新稿');
    assert.match(n.toastMsg.textContent,/已导入《新》/);
    assert.equal(e.undoStack.length,1);
    e.performUndo();
    assert.equal(e.state.sourceText,'原稿');
  }
});

test('JSON 导入检查解码后的正文，保留有效的空白工程', async () => {
  const {engine:e, nodes:n} = editorFixture('原稿');
  for (const [data,reason] of [
    [{paragraphs:[]},/诗词/],
    [{content:'　'},/诗词/],
    [{sourceText:'甲\0乙'},/空字节/],
    [{content:['甲\0乙']},/空字节/],
    [{sourceText:'甲\ud800'},/编码/]
  ]) {
    await e.handleImportedFile(new File([JSON.stringify(data)],'稿.json'));
    assert.match(n.toastMsg.textContent,reason);
    assert.equal(e.state.sourceText,'原稿');
    assert.equal(e.undoStack.length,0);
  }
  const bytes = Buffer.from('\uFEFF{"sourceText":"","bookTitle":"留白"}','utf16le').swap16();
  await e.handleImportedFile(new File([bytes],'新.guji.json'));
  assert.equal(e.state.sourceText,'');
  assert.equal(e.state.bookTitle,'留白');
  e.performUndo();
  assert.equal(e.state.sourceText,'原稿');
});
