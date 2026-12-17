#!/usr/bin/env python3
"""
芸窗古籍排版预处理工具 (v2.1)
- 自动探测 UTF-8 / UTF-8-BOM / GB18030 / Big5 编码
- 将中华古诗词 JSON（含 notes 注释字段）或纯文本转换为芸窗古籍标记语言
- 严格保护 [...] 标签、小数点（如 3.14）与已有【...】夹注，避免二次嵌套
- 支持 [卷标:] / [卷標:] 分卷、[眉批:]、[换叶]、[低1..4]、[齐脚]、[平抬]、[挪抬]
"""

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, List

TAG_PATTERN = re.compile(r'(\[(?:卷[标標]|眉批|换[叶页]|換[葉頁]|低[1-4]|齐脚|齊腳|平抬|挪抬)[^\]]*\]|【[^】]*】)')
VOLUME_HEADING_RE = re.compile(r'^(第[一二三四五六七八九十百千万〇零\d]+卷|卷[一二三四五六七八九十百千万〇零\d]+|卷[上中下])\s*(.*)$')
DECIMAL_DOT_RE = re.compile(r'(?<=\d)\.(?=\d)')


def read_text_auto_encoding(path: Path) -> str:
    raw = path.read_bytes()
    for enc in ('utf-8-sig', 'utf-8', 'gb18030', 'big5'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode('utf-8', errors='replace')


def convert_punct_outside_tags(line: str, to_judou: bool = True) -> str:
    if not to_judou:
        return line
    parts = TAG_PATTERN.split(line)
    out: List[str] = []
    for idx, part in enumerate(parts):
        if idx % 2 == 1:
            # 保护已有 [...] 标签与【...】夹注（夹注内仅转换中文标点，不破坏括弧）
            if part.startswith('【') and part.endswith('】'):
                inner = part[1:-1]
                inner = _replace_punct_text(inner)
                out.append(f'【{inner}】')
            else:
                out.append(part)
        else:
            out.append(_replace_punct_text(part))
    return ''.join(out)


def _replace_punct_text(text: str) -> str:
    # 保护小数点
    placeholders = []

    def _keep_decimal(m: re.Match) -> str:
        placeholders.append(m.group(0))
        return f'\x00DEC{len(placeholders)-1}\x00'

    protected = DECIMAL_DOT_RE.sub(_keep_decimal, text)
    # 现代标点转传统句读（不破坏引号与书名号）
    protected = (
        protected
        .replace('，', '、')
        .replace(',', '、')
        .replace('；', '、')
        .replace(';', '、')
        .replace('：', '、')
        .replace(':', '、')
        .replace('！', '。')
        .replace('!', '。')
        .replace('？', '。')
        .replace('?', '。')
        .replace('……', '。')
    )
    # 圆括号小注转双行夹注（仅当不在已有【】内）
    protected = re.sub(r'[（(]([^（）()【】]{1,200})[）)]', r'【\1】', protected)
    for i, val in enumerate(placeholders):
        protected = protected.replace(f'\x00DEC{i}\x00', val)
    return protected


def preprocess_plain_text(raw: str, auto_judou: bool = False) -> str:
    text = raw.replace('\r\n', '\n').replace('\r', '\n')
    lines = text.split('\n')
    result: List[str] = []

    for raw_line in lines:
        # 保留段首全角空格缩进（传统低格）
        leading_fullwidth = len(raw_line) - len(raw_line.lstrip('　'))
        stripped = raw_line.strip()
        if not stripped:
            result.append('')
            continue

        # 已是标准控制标签行，原样保护
        if re.match(r'^\[(卷[标標]|眉批|换[叶页]|換[葉頁])', stripped):
            result.append(stripped)
            continue

        # 识别传统卷次标题行，自动插入 [卷标:...]
        vol_m = VOLUME_HEADING_RE.match(stripped)
        if vol_m and len(stripped) <= 32 and not stripped.startswith('#'):
            vol_name = vol_m.group(1)
            rest = vol_m.group(2).strip()
            result.append(f'[卷标:{vol_name}]')
            if rest:
                result.append(f'# {vol_name} {rest}')
            else:
                result.append(f'# {vol_name}')
            continue

        # 压缩行内多余半角空白
        cleaned = re.sub(r'[ \t]{2,}', ' ', stripped)
        cleaned = convert_punct_outside_tags(cleaned, to_judou=auto_judou)
        if leading_fullwidth > 0:
            cleaned = ('　' * min(leading_fullwidth, 4)) + cleaned
        result.append(cleaned)

    # 合并连续 3 个以上空行
    joined = '\n'.join(result)
    joined = re.sub(r'\n{3,}', '\n\n', joined).strip() + '\n'
    return joined


def format_poetry_json(data: Any, title_hint: str = '诗词合集') -> str:
    items = data if isinstance(data, list) else [data]
    lines: List[str] = [f'[卷标:卷一]', f'# {title_hint}', '']

    for item in items:
        if not isinstance(item, dict):
            continue
        title = str(item.get('title') or item.get('rhythmic') or item.get('chapter') or '无题').strip()
        author = str(item.get('author') or '').strip()
        paragraphs = item.get('paragraphs') or item.get('content') or []
        if isinstance(paragraphs, str):
            paragraphs = [paragraphs]
        notes = item.get('notes') or []
        if isinstance(notes, str):
            notes = [notes]

        header = f'## {title}'
        if author:
            header += f'【{author}】'
        lines.append(header)

        for p in paragraphs:
            p_str = str(p).strip()
            if p_str:
                lines.append(p_str)

        if notes:
            clean_notes = '；'.join(str(n).strip() for n in notes if str(n).strip())
            if clean_notes:
                # 防止注释内本身含【】导致嵌套
                safe_notes = clean_notes.replace('【', '〔').replace('】', '〕')
                lines.append(f'【原注：{safe_notes}】')

        lines.append('')

    return '\n'.join(lines).strip() + '\n'


def main() -> int:
    parser = argparse.ArgumentParser(description='芸窗古籍排版文本预处理工具 v2.1')
    parser.add_argument('input', help='输入文件路径（.txt / .md / .json）')
    parser.add_argument('-o', '--output', help='输出 .txt 路径（默认输出到 stdout）')
    parser.add_argument('--judou', action='store_true', help='将现代逗号分号感叹号转为传统句读（自动保护标签与小数点）')
    args = parser.parse_args()

    in_path = Path(args.input)
    if not in_path.exists():
        print(f'错误：找不到输入文件 {in_path}', file=sys.stderr)
        return 1

    raw = read_text_auto_encoding(in_path)
    if in_path.suffix.lower() == '.json':
        data = json.loads(raw)
        output_text = format_poetry_json(data, title_hint=in_path.stem)
    else:
        output_text = preprocess_plain_text(raw, auto_judou=args.judou)

    if args.output:
        out_path = Path(args.output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(output_text, encoding='utf-8')
        print(f'已生成预处理古籍文本：{out_path}（共 {len(output_text):,} 字）')
    else:
        sys.stdout.write(output_text)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
