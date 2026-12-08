from html.parser import HTMLParser
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]
EDITOR = ROOT / "editor" / "index.html"

class BasicHTMLCheck(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.script_sources = []
        self.ids = []
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and values.get("src"):
            self.script_sources.append(values["src"])
        if values.get("id"):
            self.ids.append(values["id"])

def run(command):
    result = subprocess.run(command, cwd=ROOT, text=True, capture_output=True)
    if result.returncode:
        raise SystemExit(result.stderr or result.stdout)

def main():
    if not EDITOR.is_file():
        raise SystemExit("Missing editor/index.html")
    source = EDITOR.read_text(encoding="utf-8")
    parser = BasicHTMLCheck()
    parser.feed(source)
    if parser.script_sources != ["./app.mjs"]:
        raise SystemExit("Expected one module script pointing to ./app.mjs")
    required = ["previewCanvas", "tracks", "ruler", "split", "makeShots", "save2",
                "renderWebm", "projectFile", "audioFileInput", "effectTypeInspector", "sceneDirector", "keyframeInterpolation", "rippleTrim"]
    missing = [item for item in required if item not in parser.ids]
    if missing:
        raise SystemExit("Missing expected editor controls: " + ", ".join(missing))
    if len(parser.ids) != len(set(parser.ids)):
        duplicates = sorted({item for item in parser.ids if parser.ids.count(item) > 1})
        raise SystemExit("Duplicate HTML IDs: " + ", ".join(duplicates))
    for path in ["editor/core.mjs", "editor/media-engine.mjs", "editor/scene-director.mjs", "editor/app.mjs"]:
        run(["node", "--check", path])
    print("Editor HTML structure and JavaScript syntax validated.")

if __name__ == "__main__":
    main()
