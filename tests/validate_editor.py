from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
EDITOR = ROOT / "editor" / "index.html"

class BasicHTMLCheck(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title_seen = False
        self.script_count = 0
    def handle_starttag(self, tag, attrs):
        if tag == "script":
            self.script_count += 1
    def handle_data(self, data):
        if "GITHUB Editor" in data:
            self.title_seen = True

def main():
    if not EDITOR.is_file():
        raise SystemExit("Missing editor/index.html")
    source = EDITOR.read_text(encoding="utf-8")
    parser = BasicHTMLCheck()
    parser.feed(source)
    if parser.script_count != 1:
        raise SystemExit(f"Expected one inline script, found {parser.script_count}")
    scripts = re.findall(r"<script>(.*?)</script>", source, flags=re.S)
    if len(scripts) != 1:
        raise SystemExit("Could not isolate the inline editor script")
    with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as f:
        f.write(scripts[0])
        script_path = f.name
    result = subprocess.run(["node", "--check", script_path], text=True, capture_output=True)
    Path(script_path).unlink(missing_ok=True)
    if result.returncode:
        raise SystemExit(result.stderr or result.stdout)
    required = ["id=\"tracks\"", "id=\"ruler\"", "id=\"split\"", "id=\"makeShots\"", "id=\"save2\""]
    missing = [item for item in required if item not in source]
    if missing:
        raise SystemExit("Missing expected editor controls: " + ", ".join(missing))
    print("Editor HTML structure, core controls and embedded JavaScript syntax validated.")

if __name__ == "__main__":
    main()
