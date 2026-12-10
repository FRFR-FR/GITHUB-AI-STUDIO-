from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
EDITOR = ROOT / "editor" / "index.html"
APP = ROOT / "editor" / "app.mjs"
DIRECTOR = ROOT / "editor" / "scene-director.mjs"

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
    if not EDITOR.is_file() or not APP.is_file() or not DIRECTOR.is_file():
        raise SystemExit("Missing one or more editor entry modules")

    source = EDITOR.read_text(encoding="utf-8")
    app_source = APP.read_text(encoding="utf-8")
    director_source = DIRECTOR.read_text(encoding="utf-8")
    parser = BasicHTMLCheck()
    parser.feed(source)

    if parser.script_sources != ["./app.mjs"]:
        raise SystemExit("Expected one module script pointing to ./app.mjs")

    required = [
        "previewCanvas", "tracks", "ruler", "split", "makeShots", "shotList",
        "script", "style", "camera", "light", "keyframeInterpolation",
        "save2", "renderWebm", "projectFile", "audioFileInput",
        "effectTypeInspector", "sceneDirector", "rippleTrim"
    ]
    missing = [item for item in required if item not in parser.ids]
    if missing:
        raise SystemExit("Missing expected editor controls: " + ", ".join(missing))

    if len(parser.ids) != len(set(parser.ids)):
        duplicates = sorted({item for item in parser.ids if parser.ids.count(item) > 1})
        raise SystemExit("Duplicate HTML IDs: " + ", ".join(duplicates))

    # Every static app-level selector must resolve to an HTML element. The one
    # dynamic selector below is created by SceneDirector.mount() at runtime.
    dynamic_ids = {"wdDuration"}
    refs = set(re.findall(r'\$\("#([A-Za-z][A-Za-z0-9_-]*)"\)', app_source))
    missing_refs = sorted(refs - set(parser.ids) - dynamic_ids)
    if missing_refs:
        raise SystemExit("App selectors point to missing HTML IDs: " + ", ".join(missing_refs))
    for item in dynamic_ids:
        if f'id="{item}"' not in director_source:
            raise SystemExit("Missing dynamically-created scene control: " + item)

    modules = [
        "editor/core.mjs", "editor/media-engine.mjs", "editor/scene-core.mjs",
        "editor/scene-director.mjs", "editor/scene-engine.mjs", "editor/app.mjs"
    ]
    for path in modules:
        run(["node", "--check", path])

    print("Editor HTML controls, DOM selectors and JavaScript module syntax validated.")

if __name__ == "__main__":
    main()
