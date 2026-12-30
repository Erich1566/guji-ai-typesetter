#!/usr/bin/env python3
"""
芸窗古籍自动版式与工程生成器 (v2.1)
- 内置与 Web v2.1 引擎 EDITION_PRESETS 对齐的 12 套历代善本预设（行款/边栏/鱼尾/版口/纸色/字体）
- 按双行小字和段落粗估叶数，最终以工作台分页为准
- 输出完整无损的 yunchuang-guji-project/v2 工程 JSON，可直接拖入网页版零丢失还原
"""

import argparse
import json
import math
import re
import sys
from pathlib import Path
from typing import Dict, Any

from preprocess_guji import read_text_auto_encoding

EDITION_PRESETS: Dict[str, Dict[str, Any]] = {
    'song_sibu': {
        'name': '四部丛刊景印宋刻本',
        'colsPerHalf': 9, 'rowsPerCol': 18,
        'borderStyle': 'lr_double', 'gridRule': 'wusi', 'fishtail': 'single_solid', 'mouth': 'white',
        'paper': 'paper-bamboo', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'Noto Serif TC', 'Noto Serif SC', serif", 'fontLabel': '思源宋体繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#1c2b3a', 'bindingStyle': 'four_hole',
        'showEar': True, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': True,
    },
    'siku_zhusi': {
        'name': '钦定四库全书本',
        'colsPerHalf': 8, 'rowsPerCol': 21,
        'borderStyle': 'all_double', 'gridRule': 'zhusi', 'fishtail': 'single_solid', 'mouth': 'white',
        'paper': 'paper-xuan', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'LXGW WenKai TC', 'LXGW WenKai Screen', serif", 'fontLabel': '霞鹜文楷繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#7a2e22', 'bindingStyle': 'four_hole',
        'showEar': False, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
        'frameColor': '#b92b27', 'ruleColor': '#c94c48', 'mouthColor': '#b92b27',
    },
    'ming_jiguge': {
        'name': '明末汲古阁精刻本',
        'colsPerHalf': 9, 'rowsPerCol': 19,
        'borderStyle': 'all_single', 'gridRule': 'wusi', 'fishtail': 'single_solid', 'mouth': 'white',
        'paper': 'paper-bamboo', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'Shippori Mincho', 'Noto Serif TC', serif", 'fontLabel': 'Shippori 刻本明朝', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#26352e', 'bindingStyle': 'four_hole',
        'showEar': True, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
    },
    'qing_wuyingdian': {
        'name': '清乾隆武英殿聚珍版',
        'colsPerHalf': 9, 'rowsPerCol': 21,
        'borderStyle': 'all_double', 'gridRule': 'wusi', 'fishtail': 'single_solid', 'mouth': 'white',
        'paper': 'paper-xuan', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'Noto Serif TC', 'Noto Serif SC', serif", 'fontLabel': '思源宋体繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#2c221e', 'bindingStyle': 'six_hole',
        'showEar': False, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
    },
    'ming_lingmin': {
        'name': '明万历凌闵朱墨套印本',
        'colsPerHalf': 9, 'rowsPerCol': 19,
        'borderStyle': 'all_single', 'gridRule': 'none', 'fishtail': 'single_solid', 'mouth': 'white',
        'paper': 'paper-xuan', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'LXGW WenKai TC', 'LXGW WenKai Screen', serif", 'fontLabel': '霞鹜文楷繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#3b251c', 'bindingStyle': 'four_hole',
        'showEar': False, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
    },
    'edo_kui': {
        'name': '魁本大字五经本',
        'colsPerHalf': 7, 'rowsPerCol': 14,
        'borderStyle': 'all_double', 'gridRule': 'wusi', 'fishtail': 'double_solid', 'mouth': 'thick_black',
        'paper': 'paper-xuan', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'Noto Serif TC', 'Noto Serif SC', serif", 'fontLabel': '思源宋体繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#2b323c', 'bindingStyle': 'four_hole',
        'showEar': True, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
    },
    'ming_jiajing': {
        'name': '明嘉靖壬子董氏刻本',
        'colsPerHalf': 10, 'rowsPerCol': 19,
        'borderStyle': 'all_single', 'gridRule': 'wusi', 'fishtail': 'single_solid', 'mouth': 'white',
        'paper': 'paper-bamboo', 'judou': 'ink_side', 'noteFlow': 'column_split',
        'fontFamily': "'Noto Serif TC', 'Noto Serif SC', serif", 'fontLabel': '思源宋体繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#23201e', 'bindingStyle': 'four_hole',
        'showEar': True, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
    },
    'qing_langhuan': {
        'name': '明清大黑口藏板本',
        'colsPerHalf': 9, 'rowsPerCol': 18,
        'borderStyle': 'all_double', 'gridRule': 'wusi', 'fishtail': 'double_solid', 'mouth': 'thick_black',
        'paper': 'paper-bamboo', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'Noto Serif TC', 'Noto Serif SC', serif", 'fontLabel': '思源宋体繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#1f2d3d', 'bindingStyle': 'four_hole',
        'showEar': True, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
    },
    'tang_sutra': {
        'name': '唐人写经卷子本',
        'colsPerHalf': 10, 'rowsPerCol': 17,
        'borderStyle': 'all_single', 'gridRule': 'wusi', 'fishtail': 'none', 'mouth': 'white',
        'paper': 'paper-hemp', 'judou': 'hidden', 'noteFlow': 'column_split',
        'fontFamily': "'LXGW WenKai TC', 'LXGW WenKai Screen', serif", 'fontLabel': '霞鹜文楷繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#5c4328', 'bindingStyle': 'butterfly',
        'showEar': False, 'showProperLine': False, 'showSeal': False, 'showBanxinCount': False,
    },
    'indigo_gold': {
        'name': '内府磁青纸泥金写本',
        'colsPerHalf': 8, 'rowsPerCol': 16,
        'borderStyle': 'all_double', 'gridRule': 'zhusi', 'fishtail': 'hollow_floral', 'mouth': 'thin_black',
        'paper': 'paper-indigo', 'judou': 'vermilion_side', 'noteFlow': 'column_split',
        'fontFamily': "'LXGW WenKai TC', 'LXGW WenKai Screen', serif", 'fontLabel': '霞鹜文楷繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#121c33', 'bindingStyle': 'six_hole',
        'showEar': False, 'showProperLine': True, 'showSeal': False, 'showBanxinCount': False,
    },
    'manuscript_jingchao': {
        'name': '明清精抄本',
        'colsPerHalf': 8, 'rowsPerCol': 16,
        'borderStyle': 'all_single', 'gridRule': 'zhusi', 'fishtail': 'none', 'mouth': 'white',
        'paper': 'paper-xuan', 'judou': 'ink_side', 'noteFlow': 'column_split',
        'fontFamily': "'LXGW WenKai TC', 'LXGW WenKai Screen', serif", 'fontLabel': '霞鹜文楷繁体', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#362d26', 'bindingStyle': 'four_hole',
        'showEar': True, 'showProperLine': True, 'showSeal': True, 'showBanxinCount': False,
    },
    'minguo_leadpress': {
        'name': '民国聚珍仿宋铅印本',
        'colsPerHalf': 12, 'rowsPerCol': 24,
        'borderStyle': 'all_single', 'gridRule': 'none', 'fishtail': 'none', 'mouth': 'white',
        'paper': 'paper-white', 'judou': 'ink_side', 'noteFlow': 'column_split',
        'fontFamily': "'Zhuque Fangsong', 'Noto Serif TC', serif", 'fontLabel': '朱雀仿宋', 'fontWeight': '600',
        'noteLabelStyle': 'yinwen', 'coverColor': '#2e3842', 'bindingStyle': 'four_hole',
        'showEar': False, 'showProperLine': False, 'showSeal': False, 'showBanxinCount': False,
    },
}


def estimate_leaves(source_text: str, cols_per_half: int, rows_per_col: int) -> int:
    """按分卷/换叶边界、段落起行及双行小字 2:1 折算估算筒子页总数。"""
    cols_per_leaf = max(2, cols_per_half * 2)
    total_leaves = 0
    current_cols = 0

    for raw_line in source_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if re.match(r'^\[眉批[:：]', line):
            continue
        if re.match(r'^\[(卷[标標][:：]|换[叶页]|換[葉頁])', line):
            if current_cols > 0:
                total_leaves += math.ceil(current_cols / cols_per_leaf)
                current_cols = 0
            continue

        # 折算正文字数与双行夹注字数（夹注每 2 字占 1 格）
        note_chars = sum(len(m.group(1)) for m in re.finditer(r'【([^】]*)】', line))
        main_only = re.sub(r'【[^】]*】', '', line)
        main_only = re.sub(r'^#+\s*', '', main_only)
        main_only = re.sub(r'\[(低[1-4]|齐脚|齊腳|平抬|挪抬)\]', '', main_only)
        effective_cells = len(main_only) + math.ceil(note_chars / 2)
        line_cols = max(1, math.ceil(effective_cells / max(1, rows_per_col)))
        current_cols += line_cols

    if current_cols > 0:
        total_leaves += math.ceil(current_cols / cols_per_leaf)
    return max(1, total_leaves)


def build_v2_project(
    source_text: str,
    title: str,
    author: str = '',
    publisher: str = '芸窗书局精刊',
    preset_key: str = 'song_sibu',
) -> Dict[str, Any]:
    if preset_key not in EDITION_PRESETS:
        raise ValueError(f'未知预设 {preset_key}，可选：{", ".join(EDITION_PRESETS.keys())}')
    p = EDITION_PRESETS[preset_key]
    return {
        'schema': 'yunchuang-guji-project/v2',
        'version': '2.1.0',
        'selectedBookId': 'custom',
        'presetKey': preset_key,
        'bookTitle': title,
        'bookVolume': '卷一',
        'bookAuthor': author,
        'earTitle': '',
        'publisher': publisher,
        'sealText': '善本珍藏',
        'cutterName': '',
        'fontFamily': p['fontFamily'],
        'fontLabel': p['fontLabel'],
        'coverFontFamily': "'LXGW WenKai TC', 'LXGW WenKai Screen', serif",
        'fontScale': 100,
        'fontWeight': p['fontWeight'],
        'colsPerHalf': p['colsPerHalf'],
        'rowsPerCol': p['rowsPerCol'],
        'borderStyle': p['borderStyle'],
        'gridRule': p['gridRule'],
        'fishtail': p['fishtail'],
        'mouth': p['mouth'],
        'paper': p['paper'],
        'judou': p['judou'],
        'leafNumStyle': 'compact',
        'noteFlow': p['noteFlow'],
        'noteFontScale': 100,
        'noteCharsPerRow': 2,
        'noteFontFamily': '',
        'noteLetterSpacing': 100,
        'noteLabelStyle': p['noteLabelStyle'],
        'textColor': '', 'noteColor': '', 'meipiColor': '',
        'frameColor': p.get('frameColor', ''), 'ruleColor': p.get('ruleColor', ''),
        'mouthColor': p.get('mouthColor', ''), 'earColor': '',
        'showEar': p['showEar'],
        'showProperLine': p['showProperLine'],
        'showSeal': p['showSeal'],
        'showVolumeHeader': True,
        'showBanxinCount': p['showBanxinCount'],
        'coverColor': p['coverColor'],
        'bindingStyle': p['bindingStyle'],
        'stripPos': 'left_top',
        'stripBg': '#f3e7cf',
        'stripBorder': 'double_red',
        'coverTitle': title,
        'coverSubtitle': '重排本',
        'coverCalligrapher': '芸窗居士题签',
        'coverSeal': '善本',
        'showCoverCorner': True,
        'paijiRight': '',
        'paijiCenter': title,
        'paijiLeft': publisher,
        'paijiSeal': '古籍重排',
        'pdfIncludeCover': True,
        'pdfIncludePaiji': True,
        'sourceText': source_text,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description='芸窗古籍自动排版工程生成器 v2.1')
    parser.add_argument('input', help='预处理后的古籍 .txt 路径')
    parser.add_argument('-o', '--output', required=True, help='输出的 .guji.json 工程路径')
    parser.add_argument('--title', required=True, help='书名')
    parser.add_argument('--author', default='', help='作者/朝代')
    parser.add_argument('--publisher', default='芸窗书局精刊', help='堂号/刊刻机构')
    parser.add_argument('--preset', default='song_sibu', choices=sorted(EDITION_PRESETS.keys()), help='历代善本预设')
    args = parser.parse_args()

    src_text = read_text_auto_encoding(Path(args.input))
    project = build_v2_project(
        source_text=src_text,
        title=args.title,
        author=args.author,
        publisher=args.publisher,
        preset_key=args.preset,
    )
    est_leaves = estimate_leaves(src_text, project['colsPerHalf'], project['rowsPerCol'])

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(project, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'已生成 v2.1 古籍工程：{out_path}')
    print(f'  书名：《{args.title}》 | 版式：{EDITION_PRESETS[args.preset]["name"]}')
    print(f'  总字数：{len(src_text):,} 字 | 预计筒子页：约 {est_leaves} 叶')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
