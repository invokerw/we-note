"""Check the installed APK's notebook list header on an ANDROID_SERIAL device."""
import os
import re
import subprocess
import time
import xml.etree.ElementTree as ET


def adb(*args):
    return subprocess.check_output(["adb", "-s", os.environ["ANDROID_SERIAL"], *args], timeout=30)


def bounds(nodes, label):
    node = next(node for node in nodes if label in (node.get("text"), node.get("content-desc")))
    return tuple(map(int, re.findall(r"\d+", node.attrib["bounds"])))


def read_nodes(adb_command, path):
    adb_command("shell", "uiautomator", "dump", path)
    return list(ET.fromstring(adb_command("shell", "cat", path)).iter("node"))


def wait_for_header(adb_command, path, timeout_seconds=30, poll_interval_seconds=0.5):
    deadline = time.monotonic() + timeout_seconds
    last_error = None
    while time.monotonic() < deadline:
        try:
            nodes = read_nodes(adb_command, path)
            return bounds(nodes, "打开笔记库目录"), bounds(nodes, "展开笔记助手")
        except (
            OSError,
            subprocess.CalledProcessError,
            ET.ParseError,
            KeyError,
            StopIteration,
            TypeError,
            ValueError,
        ) as error:
            last_error = error
            time.sleep(poll_interval_seconds)
    raise AssertionError("Android accessibility tree did not expose the notebook header") from last_error


def check_header():
    path = "/data/local/tmp/wenote-header.xml"
    directory, assistant = wait_for_header(adb, path)
    assert directory[2] <= assistant[0], f"Assistant {assistant} must be to the right of directory {directory}"
    assert abs((directory[1] + directory[3]) - (assistant[1] + assistant[3])) <= 4, "Align both button centers"
    print(f"APK header OK · directory {directory} · assistant {assistant}")


if __name__ == "__main__":
    check_header()
