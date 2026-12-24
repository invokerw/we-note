"""Run on a dedicated, unlocked Android emulator with WeNote signed in and showing the list."""

import os
import re
import subprocess
import xml.etree.ElementTree as ET

serial = os.environ["ANDROID_SERIAL"]
if not serial.startswith("emulator-"):
    raise SystemExit("Set ANDROID_SERIAL to the test emulator. This test restarts WeNote.")


def adb(*args):
    return subprocess.check_output(["adb", "-s", serial, *args], text=True, timeout=20)


def screen():
    xml = adb("exec-out", "uiautomator", "dump", "/dev/tty")
    return ET.fromstring(xml[: xml.rindex("</hierarchy>") + len("</hierarchy>")])


# A tap before the first swipe would give WebView native focus and mask the cold-start bug.
adb("shell", "am", "start", "-S", "-W", "-n", "com.wenote.desktop/.MainActivity")
for _ in range(5):
    root = screen()
    if root.find('.//*[@content-desc="列表更多"]') is not None:
        break
else:
    raise AssertionError("Expected the signed-in phone list at startup")

search = root.find('.//*[@class="android.widget.EditText"]')
left, top, right, bottom = map(int, re.findall(r"\d+", search.attrib["bounds"]))
row = bottom - top
x = str((left + right) // 2)
adb("shell", "input", "swipe", x, str(bottom + row), x, str(bottom + 3 * row), "320")
for _ in range(4):
    dialog = screen().find('.//*[@class="android.app.AlertDialog"]')
    if dialog is not None and dialog.get("text") == "快捷搜索":
        break
else:
    raise AssertionError("Pull did not open quick search")
assert dialog.find('.//*[@class="android.widget.EditText"][@focused="true"]') is not None
assert "mInputShown=true" in adb("shell", "dumpsys", "input_method"), "Keyboard missing after first pull"
print("Android cold start passed. The first swipe opened quick search and the software keyboard.")
