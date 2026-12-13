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
