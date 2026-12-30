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
from typing import Any, List, Tuple

MARKUP_RE = re.compile(
    r'(\[(?:(?:卷[标標]|[书書]耳|眉批)[:：][^\]\n]*|换[叶页]|換[葉頁]|低[1-4]|齐脚|齊腳|平抬|挪抬)\]'
    r'|〖[^〗\n]{1,24}〗|[【】])'
)
VOLUME_HEADING_RE = re.compile(r'^(第[一二三四五六七八九十百千万〇零\d]+卷|卷[一二三四五六七八九十百千万〇零\d]+|卷[上中下])\s*(.*)$')
# 不替换英文句点，保留 3.14 等小数。
JUDOU_TABLE = str.maketrans({
    **dict.fromkeys('，,；;：:', '、'),
    **dict.fromkeys('！!？?', '。'),
})


def read_text_auto_encoding(path: Path) -> str:
    raw = path.read_bytes()
    for enc in ('utf-8-sig', 'utf-8', 'gb18030', 'big5'):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode('utf-8', errors='replace')


def _process_line(line: str, in_note: bool, *, auto_judou: bool, compact_spaces: bool) -> Tuple[str, bool]:
    """只改写标记之间的文字，将未结束的夹注状态交给下一行。"""
    parts = MARKUP_RE.split(line)
    for idx, part in enumerate(parts):
        if idx % 2:
            if part == '【':
                in_note = True
            elif part == '】' or part.startswith(('[卷标', '[卷標')):
                in_note = False
            continue

        if compact_spaces:
            part = re.sub(r'[ \t]{2,}', ' ', part)
        if auto_judou:
            part = part.translate(JUDOU_TABLE).replace('……', '。')
            if not in_note:
                part = re.sub(r'[（(]([^（）()]{1,200})[）)]', r'【\1】', part)
        parts[idx] = part
    return ''.join(parts), in_note


def convert_punct_outside_tags(line: str, to_judou: bool = True) -> str:
    if not to_judou:
        return line
    return _process_line(line, False, auto_judou=True, compact_spaces=False)[0]


def preprocess_plain_text(raw: str, auto_judou: bool = False) -> str:
    text = raw.replace('\r\n', '\n').replace('\r', '\n')
    lines = text.split('\n')
    result: List[str] = []
    in_note = False

    for raw_line in lines:
        # 保留段首全角空格缩进（传统低格）
        leading_fullwidth = len(raw_line) - len(raw_line.lstrip('　'))
        stripped = raw_line.strip()
        if not stripped:
            result.append('')
            continue

        # 夹注续行中的“卷一”等引文不是新卷。
        vol_m = VOLUME_HEADING_RE.match(stripped) if not in_note and len(stripped) <= 32 else None
        if vol_m:
            vol_name, rest = vol_m.groups()
            result.append(f'[卷标:{vol_name}]')
            stripped = f'# {vol_name} {rest}'.rstrip()
            leading_fullwidth = 0

        cleaned, in_note = _process_line(stripped, in_note, auto_judou=auto_judou, compact_spaces=True)
        if leading_fullwidth > 0:
            cleaned = ('　' * min(leading_fullwidth, 4)) + cleaned
        result.append(cleaned)

    # 合并连续 3 个以上空行
    joined = '\n'.join(result)
    joined = re.sub(r'\n{3,}', '\n\n', joined).strip('\n') + '\n'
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
