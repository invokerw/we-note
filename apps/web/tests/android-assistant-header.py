"""Check the installed APK's notebook list header on an ANDROID_SERIAL device."""
import os
import re
import subprocess
import xml.etree.ElementTree as ET


def adb(*args):
    return subprocess.check_output(["adb", "-s", os.environ["ANDROID_SERIAL"], *args], timeout=30)


def bounds(nodes, label):
    node = next(node for node in nodes if label in (node.get("text"), node.get("content-desc")))
    return tuple(map(int, re.findall(r"\d+", node.attrib["bounds"])))


def check_header():
    path = "/data/local/tmp/wenote-header.xml"
    adb("shell", "uiautomator", "dump", path)
    nodes = list(ET.fromstring(adb("shell", "cat", path)).iter("node"))
    directory = bounds(nodes, "打开笔记库目录")
    assistant = bounds(nodes, "展开笔记助手")
    assert directory[2] <= assistant[0], f"Assistant {assistant} must be to the right of directory {directory}"
    assert abs((directory[1] + directory[3]) - (assistant[1] + assistant[3])) <= 4, "Align both button centers"
    print(f"APK header OK · directory {directory} · assistant {assistant}")


if __name__ == "__main__":
    check_header()
