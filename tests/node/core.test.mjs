import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf-8');

function loadEngineSandbox() {
  const m = indexHtml.match(/<script>\s*([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(m, 'Main inline <script> block must exist in index.html');
  const scriptCode = m[1];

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
    setTimeout,
    clearTimeout,
    URL,
    Blob,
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

  vm.createContext(sandbox);
  const bridge = `
    globalThis.__API__ = {
      document, runAiTextTransform, testAiConnection, runAiRecommendLayout, checkAiCredentials, clearAiKeyWarning, fitNoteFont,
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
  assert.equal(chunks.join('\n'), big);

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
