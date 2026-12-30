import json
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parents[2] / 'skills' / 'guji-ai-typesetter' / 'scripts'
sys.path.insert(0, str(SCRIPTS_DIR))

import preprocess_guji as prep
import auto_typeset as auto


class TestGujiPythonScripts(unittest.TestCase):
    def test_auto_encoding_utf8_bom_and_gb18030(self):
        with tempfile.TemporaryDirectory() as tmp:
            p_bom = Path(tmp) / 'bom.txt'
            p_bom.write_bytes('卷一 春秋左傳'.encode('utf-8-sig'))
            self.assertEqual(prep.read_text_auto_encoding(p_bom), '卷一 春秋左傳')

            p_gbk = Path(tmp) / 'gbk.txt'
            p_gbk.write_bytes('卷二 史記本紀'.encode('gb18030'))
            self.assertEqual(prep.read_text_auto_encoding(p_gbk), '卷二 史記本紀')

    def test_preprocess_protects_tags_decimals_and_notes(self):
        raw = '[卷标:卷一]\n[眉批:绝妙:批语]\n圆周率3.14，春风又绿江南岸（宋王安石句）！【已有【注】不嵌套】\n'
        out = prep.preprocess_plain_text(raw, auto_judou=True)
        self.assertIn('[卷标:卷一]', out)
        self.assertIn('[眉批:绝妙:批语]', out)
        self.assertIn('3.14', out)
        self.assertIn('【宋王安石句】', out)

    def test_judou_processes_body_after_tags_without_editing_their_contents(self):
        tags = '[卷標：卷一][書耳:甲，乙][眉批:按  語（異文）！]'
        raw = f'{tags}正文，次句（見3.14）！\n甲[书耳:一  二]乙？'
        expected = f'{tags}正文、次句【見3.14】。\n甲[书耳:一  二]乙。\n'
        self.assertEqual(prep.preprocess_plain_text(raw, auto_judou=True), expected)
        self.assertEqual(prep.preprocess_plain_text(raw), raw + '\n')

    def test_judou_preserves_parentheses_inside_notes_and_labels(self):
        raw = '甲【〖按:甲〗原注（異文），參(3.14)】乙(校注)！'
        expected = '甲【〖按:甲〗原注（異文）、參(3.14)】乙【校注】。'
        self.assertEqual(prep.convert_punct_outside_tags(raw), expected)
        self.assertEqual(prep.convert_punct_outside_tags(expected), expected)

    def test_judou_tracks_notes_across_lines_without_inventing_volumes(self):
        raw = '甲【按：\n卷一（異文），\n續】乙（校）【又\n見(下文)】丙！'
        expected = '甲【按、\n卷一（異文）、\n續】乙【校】【又\n見(下文)】丙。\n'
        self.assertEqual(prep.preprocess_plain_text(raw, auto_judou=True), expected)
        self.assertEqual(prep.preprocess_plain_text(raw), raw + '\n')

    def test_judou_resets_unfinished_note_at_explicit_volume(self):
        raw = '甲【原注\n（續）\n[卷标:卷二]乙（校）！\n卷三 後篇'
        expected = '甲【原注\n（續）\n[卷标:卷二]乙【校】。\n[卷标:卷三]\n# 卷三 後篇\n'
        self.assertEqual(prep.preprocess_plain_text(raw, auto_judou=True), expected)

    def test_judou_tracks_note_opened_in_inferred_heading(self):
        raw = '卷一 本紀【校\n卷二（舊本）】\n卷下'
        expected = '[卷标:卷一]\n# 卷一 本紀【校\n卷二（舊本）】\n[卷标:卷下]\n# 卷下\n'
        self.assertEqual(prep.preprocess_plain_text(raw, auto_judou=True), expected)

    def test_poetry_json_with_notes_no_nested_brackets(self):
        data = [
            {
                'title': '靜夜思',
                'author': '李白',
                'paragraphs': ['床前明月光，疑是地上霜。'],
                'notes': ['【校勘】一作看山月']
            }
        ]
        out = prep.format_poetry_json(data, title_hint='唐詩選')
        self.assertIn('## 靜夜思【李白】', out)
        self.assertIn('【原注：〔校勘〕一作看山月】', out)

    def test_title_and_leading_fullwidth_space(self):
        converted = prep.preprocess_plain_text('　甲，乙。\n[书耳:甲，乙]正文！', auto_judou=True)
        self.assertTrue(converted.startswith('　甲、乙。'))
        self.assertIn('[书耳:甲，乙]', converted)

    def test_siku_frame_and_all_preset_choices(self):
        for key in auto.EDITION_PRESETS:
            project = auto.build_v2_project('甲乙', '書', preset_key=key)
            self.assertEqual(project['version'], '2.1.0')
            self.assertNotIn('aiKey', project)
            self.assertIn(project['judou'], ('ink_side', 'hidden', 'vermilion_side', 'vermilion_inline'))
            if key == 'siku_zhusi':
                self.assertEqual(project['frameColor'], '#b92b27')
                self.assertEqual(project['mouthColor'], '#b92b27')
                self.assertFalse(project['showBanxinCount'])
                self.assertFalse(project['showEar'])

    def test_auto_typeset_v2_schema_and_all_presets(self):
        self.assertEqual(len(auto.EDITION_PRESETS), 12)
        proj = auto.build_v2_project(
            source_text='[卷标:卷一]\n子曰：學而時習之。【集解：馬融注】',
            title='論語集解',
            author='〔魏〕何晏',
            preset_key='siku_zhusi',
        )
        self.assertEqual(proj['schema'], 'yunchuang-guji-project/v2')
        self.assertEqual(proj['colsPerHalf'], 8)
        self.assertEqual(proj['rowsPerCol'], 21)
        self.assertEqual(proj['mouth'], 'white')
        self.assertGreaterEqual(auto.estimate_leaves(proj['sourceText'], 8, 21), 1)


if __name__ == '__main__':
    unittest.main()
