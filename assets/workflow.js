// 以全书叶序定位。卷名可重复，卷内叶码可重置。
function currentVolumeBounds(st) {
  let start = st.currentLeafIdx;
  let end = start;
  while (start > 0 && !st.leaves[start].isVolStart) start--;
  while (end + 1 < st.leaves.length && !st.leaves[end + 1].isVolStart) end++;
  return { start, end };
}

function aiConfigIssue({aiPreset, aiBaseUrl, aiModel, aiKey}, requireKey = true) {
  const address = message => ({field:'inputAiBaseUrl', message});
  let url;
  try { url = new URL(aiBaseUrl); } catch { return address('请填写完整的 API 地址，包含 https:// 或本机 http://'); }
  if (!/^https?:\/\/[^/]/i.test(aiBaseUrl) || /[\s\\]/.test(aiBaseUrl)) return address('请检查 API 地址的协议、空格和斜杠');
  if (url.username || url.password || /[?#]/.test(aiBaseUrl)) return address('地址不能含账号、密码、查询参数或片段，密钥请填入 API Key');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !local) return address('远程接口请使用 HTTPS，HTTP 仅限本机回环地址');
  if (/\/chat\/completions\/*$/i.test(url.pathname)) return address('请移除末尾的 /chat/completions，芸窗会自动补全');
  if (!aiModel.trim() || /[\x00-\x1f\x7f]/.test(aiModel)) return {field:'inputAiModel', message:'请填写服务商提供的模型名称'};
  if (requireKey && !aiKey.trim() && !(local && aiPreset === 'ollama')) {
    return {field:'inputAiKey', message:'请先填写 API Key（本地 Ollama 可留空）'};
  }
  if (aiKey.trim() && /[^\x21-\x7e]/.test(aiKey)) return {field:'inputAiKey', message:'请仅粘贴密钥，去掉空格、换行和 Bearer 前缀'};
  return null;
}

function proofreadingRange(st, scope, selection) {
  const text = st.sourceText;
  if (scope === 'selection') {
    if (!selection || selection.selectionEnd <= selection.selectionStart) {
      throw new Error('请先在正文中选中文字，再执行校勘');
    }
    return { start: selection.selectionStart, end: selection.selectionEnd };
  }
  if (scope === 'current_volume' || scope === 'current_vol') {
    const { start } = currentVolumeBounds(st);
    const markers = [...text.matchAll(/\[卷[标標][:：][^\]]+\]/g)];
    const index = st.detectedVolumes.findLastIndex(v => v.leafIdx <= start);
    if (markers.length && index < 0) return { start: 0, end: markers[0].index };
    if (markers.length && markers.length !== st.detectedVolumes.length) {
      throw new Error('无法确认卷界，请改用选区校勘');
    }
    return { start: markers[index]?.index ?? 0, end: markers[index + 1]?.index ?? text.length };
  }
  return { start: 0, end: text.length };
}

// 切点属于原文，直接拼合可还原所有空行；不在代理对中间断开。
function splitTextIntoAiChunks(text, maxChars = 3000) {
  const chunks = [];
  const limit = Math.max(2, maxChars);
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + limit, text.length);
    if (end < text.length) {
      const section = text.slice(start, end);
      const breaks = [section.lastIndexOf('\n[卷'), section.lastIndexOf('\n'), section.lastIndexOf('。')];
      const boundary = breaks.find(i => i >= limit * 0.4);
      if (boundary !== undefined) end = start + boundary + 1;
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    }
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

// 源码按字面、不重叠匹配。索引与 textarea 的 UTF-16 选区一致。
function findOffsets(text, query) {
  const offsets = [];
  if (query) {
    for (let i = text.indexOf(query); i !== -1; i = text.indexOf(query, i + query.length)) offsets.push(i);
  }
  return offsets;
}

// 分页器合并了跨行夹注。按合并后的原行向前读取，跳过已剥离的控制标记。
// 只在分栏时保留首尾位置，不在百万个正文格上常驻源码副本或偏移。
function lineSourceCursor(raw, base, heading, indent) {
  const tag = /\[(?:(?:卷[标標]|[书書]耳|眉批)[:：][^\]]+|低[1-4]|齐脚|齊腳|平抬|挪抬)\]/y;
  let pos = heading;
  function next(char, note = false) {
    while (raw[pos] === '[') {
      tag.lastIndex = pos;
      const match = tag.exec(raw);
      if (!match) break;
      const start = pos;
      pos = tag.lastIndex;
      if (match[0] === '[挪抬]') return base + start;
    }
    // 夹注扫描会剥去 〖、〖- 和 〗，保留其中的文字。
    if (note && !raw.startsWith(char, pos)) {
      if (raw[pos] === '〗') pos++;
      if (raw[pos] === '〖' && !raw.startsWith(char, pos)) pos += raw[pos+1] === '-' ? 2 : 1;
    }
    const start = pos;
    pos += char.length;
    return base + start;
  }
  while (indent-- > 0) next('　');
  return next;
}

// 列范围按源码顺序排列，一次补回合行前的换行符。后续查找只需二分。
function restoreLineBreaks(ranges, text) {
  const breaks = /\r?\n/g;
  let match = breaks.exec(text), skipped = 0;
  for (const range of ranges) {
    while (match && match.index <= range.start + skipped) {
      skipped += match[0].length;
      match = breaks.exec(text);
    }
    range.start += skipped;
    while (match && match.index < range.end + skipped) {
      skipped += match[0].length;
      match = breaks.exec(text);
    }
    range.end += skipped;
  }
}

function findColumn(st, offset) {
  const ranges = st.sourceColumns || [];
  let lo = 0, hi = ranges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ranges[mid].start <= offset) lo = mid + 1;
    else hi = mid;
  }
  const range = ranges[lo - 1];
  if (!range || offset >= range.end) return null;
  const n = range.column;
  return { leaf: Math.floor(n / (2 * st.colsPerHalf)), left: Math.floor(n / st.colsPerHalf) % 2 === 1,
    column: n % st.colsPerHalf + 1 };
}

const MAX_JSON_BYTES = 16 * 1024 * 1024;

// 不猜测旧编码。File.text() 对坏字节会直接插入 U+FFFD，可能悄悄改动底本。
function decodeManuscript(buffer) {
  const bytes = new Uint8Array(buffer);
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' :
    bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  let text;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw new Error('文件编码无法识别，请用原编码打开，另存为 UTF-8 后再导入');
  }
  if (text.includes('\0')) throw new Error('检测到空字节，请确认文件是文本并另存为 UTF-8');
  return text;
}

const PROJECT_CHOICES = {
  paper: ['paper-bamboo','paper-xuan','paper-hemp','paper-indigo','paper-white'],
  borderStyle: ['lr_double','all_double','all_single','none'],
  gridRule: ['wusi','zhusi','none'],
  fishtail: ['single_solid','double_solid','double_same','hollow_floral','none'],
  mouth: ['white','thin_black','thick_black'],
  judou: ['vermilion_side','ink_side','vermilion_inline','hidden','none','ink_circle'],
  leafNumStyle: ['compact','explicit'],
  noteFlow: ['column_split','cell_pair'],
  noteLabelStyle: ['yinwen','highlight','none'],
  noteLabelMode: ['hybrid','manual_only','off'],
  bindingStyle: ['four_hole','six_hole','wrapped','butterfly'],
  stripPos: ['left_top','center','right_top'],
  stripBorder: ['double_red','single_ink','none']
};

// 只检查会读入的字段。缺省值由现有还原逻辑补足，额外字段不进入书稿。
function validateImportedProject(project) {
  if (Array.isArray(project) || typeof project?.sourceText !== 'string') {
    throw new Error('工程正文 sourceText 必须是字符串');
  }
  if (project.schema !== undefined && (typeof project.schema !== 'string' ||
      !/^yunchuang-guji-project\/v[12]$/.test(project.schema))) throw new Error('不支持的工程格式 schema');
  for (const key of [...PROJECT_SERIALIZE_KEYS, 'preset', 'noteLabelBg']) {
    if (!Object.hasOwn(project, key)) continue;
    const value = project[key];
    const invalid = () => { throw new Error('无效工程字段：' + key); };
    if (key === 'fontWeight') {
      if (!['number','string'].includes(typeof value) || !/^(?:[1-9]00|normal|bold)$/.test(value)) invalid();
      continue;
    }
    const expected = key === 'noteLabelBg' ? 'boolean' : typeof projectDefaults[key];
    if (typeof value !== expected) invalid();
    if (expected === 'number' && !Number.isFinite(value)) invalid();
    if (expected !== 'string' || key === 'sourceText') continue;
    if (value.length > 16384 || value.includes('\0')) invalid();
    if (PROJECT_CHOICES[key] && !PROJECT_CHOICES[key].includes(value)) invalid();
    if ((key === 'preset' || key === 'presetKey') && value && !Object.hasOwn(EDITION_PRESETS, value)) invalid();
    if (key.endsWith('Color') && value && !sanitizeCssColor(value)) invalid();
    if (key === 'stripBg' && !/^#[0-9a-f]{6}$/i.test(value)) invalid();
    if (['fontFamily','coverFontFamily','noteFontFamily'].includes(key) && value &&
        (!/^[\p{L}\p{N}\p{M} _.,'()-]+$/u.test(value) || /url\s*\(/i.test(value))) invalid();
  }
}

function planPdf(st, { range, first, last, split }) {
  let start = 0, end = st.leaves.length - 1;
  if (range === 'current_leaf') start = end = st.currentLeafIdx;
  if (range === 'current_vol') ({ start, end } = currentVolumeBounds(st));
  if (range === 'custom') {
    start = Number(first) - 1;
    end = Number(last) - 1;
  }
  if (![start, end].every(Number.isInteger) || start < 0 || end >= st.leaves.length || start > end) {
    throw new Error(`请输入 1 至 ${st.leaves.length} 的整数叶码，起叶不能大于末叶`);
  }
  if (!Number.isInteger(split) || split < 20 || split > 300) throw new Error('每册叶数须为 20 至 300 的整数');
  const cover = range !== 'current_leaf' && st.pdfIncludeCover;
  const paiji = range !== 'current_leaf' && st.pdfIncludePaiji;
  const count = end - start + 1;
  return {
    start, end, count, split, cover, paiji, parts: Math.ceil(count / split),
    spreadPages: count + Number(cover || paiji),
    halfPages: 2 * count + Number(cover) + Number(paiji)
  };
}

// 印章优先落在右半叶靠右的空白栏底。密排无空位时移到地脚。
function sealColumn(leaf, rows, colWidth) {
  if (colWidth < 39) return -1;
  return leaf.rightCols.findIndex(col => {
    const tail = col.cells.at(-1);
    return tail?.type === 'empty' && tail.heightUnits * (600 / rows) >= 50;
  });
}

function applyDensity(st, density) {
  const [cols, rows] = density.split(',').map(Number);
  if (Number.isInteger(cols) && cols >= 6 && cols <= 13 && Number.isInteger(rows) && rows >= 12 && rows <= 24) {
    st.colsPerHalf = cols;
    st.rowsPerCol = rows;
  }
}

function pageScale(width, height, naturalW, naturalH, widthOnly) {
  const scale = Math.min(1.85, width / naturalW, widthOnly ? Infinity : height / naturalH);
  return Math.max(0.05, Math.floor(scale * 1000) / 1000);
}

// 半叶依次右、左，跳转输入框和导出仍按整叶编号。
function readingStep(st, direction) {
  const { currentLeafIdx: index, viewMode: mode, leaves } = st;
  if (!leaves.length) return null;
  if (mode === 'cover_paiji') return direction > 0 ? { index: 0 } : null;
  if (mode === 'right_half' || mode === 'left_half') {
    const position = 2 * index + Number(mode === 'left_half') + direction;
    if (position < 0 || position >= 2 * leaves.length) return null;
    return { index: Math.floor(position / 2), mode: position % 2 ? 'left_half' : 'right_half' };
  }
  const next = index + direction;
  return next >= 0 && next < leaves.length ? { index: next } : null;
}

// 同名同大小的字体可在另一台设备重新关联，工程不携带字体字节。
function localFontFamily(file) {
  const stem = file.name.normalize('NFC').replace(/\.(?:ttf|otf|woff2?)$/i, '');
  const name = stem.replace(/[^\p{L}\p{N}_-]/gu, '_');
  return `UserFont_${name}_${file.size}`;
}
