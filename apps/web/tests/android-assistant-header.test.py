import importlib.util
import pathlib
import subprocess
import unittest


MODULE_PATH = pathlib.Path(__file__).with_name("android-assistant-header.py")
SPEC = importlib.util.spec_from_file_location("android_assistant_header", MODULE_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


HEADER_XML = """
<hierarchy>
  <node text="打开笔记库目录" bounds="[10,20][110,60]" />
  <node content-desc="展开笔记助手" bounds="[120,20][220,60]" />
</hierarchy>
""".encode()


class AndroidAssistantHeaderTest(unittest.TestCase):
    def test_waits_for_accessibility_tree_before_reading_header(self):
        cat_attempts = 0

        def fake_adb(*args):
            nonlocal cat_attempts
            if args[1] == "uiautomator":
                return b"UI dump"
            cat_attempts += 1
            if cat_attempts == 1:
                raise subprocess.CalledProcessError(1, args)
            return HEADER_XML

        directory, assistant = MODULE.wait_for_header(
            fake_adb,
            "/data/local/tmp/wenote-header.xml",
            timeout_seconds=1,
            poll_interval_seconds=0,
        )

        self.assertEqual(directory, (10, 20, 110, 60))
        self.assertEqual(assistant, (120, 20, 220, 60))
        self.assertEqual(cat_attempts, 2)


if __name__ == "__main__":
    unittest.main()
