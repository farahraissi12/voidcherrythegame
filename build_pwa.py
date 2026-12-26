"""python build_pwa.py GAME_FOLDER PYODIDE_FOLDER OUTPUT_FOLDER"""
import ast, hashlib, io, json, os, shutil, sys, zipfile
from pathlib import Path
here = Path(__file__).parent; game, pyo, out = map(Path, sys.argv[1:4])
SEED = {"ask", "rival_move"}
def asyncify(source):
    """Turn the duel's blocking calls into awaits, so no thread is needed."""
    tree = ast.parse(source); names = SEED
    def own(node):  # nodes of a function, not of nested functions
        for child in ast.iter_child_nodes(node):
            if not isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)): yield child; yield from own(child)
    def called(c):
        f = c.func
        if isinstance(f, ast.Attribute):
            if f.attr == "get": return ast.unparse(f.value) in ("q", "self.q")
            return f.attr in names or ast.unparse(f) == "pg.time.wait"
        if isinstance(f, ast.Name): return f.id in names
        return isinstance(f, (ast.Subscript, ast.Call))
    funcs = [n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)]
    blocking, changed = set(), True
    while changed:
        changed = False
        for f in funcs:
            if f not in blocking and any(isinstance(n, ast.Call) and called(n) for n in own(f)):
                blocking.add(f); names.add(f.name); changed = True
    class Rewrite(ast.NodeTransformer):
        inside = False
        def visit_FunctionDef(self, n):
            was, self.inside = self.inside, n in blocking
            self.generic_visit(n); self.inside = was
            return ast.AsyncFunctionDef(**{f: getattr(n, f) for f in n._fields}) if n in blocking else n
        def visit_Lambda(self, n): return n
        def visit_Call(self, n):
            wanted = called(n); self.generic_visit(n)
            if not (self.inside and wanted): return n
            if ast.unparse(n.func) == "pg.time.wait": return ast.parse(f"await asyncio.sleep(({ast.unparse(n.args[0])}) / 1000)").body[0].value
            return ast.Await(ast.Call(ast.Name("_a", ast.Load()), [n], []))
    tree = Rewrite().visit(tree)
    helper = "import asyncio, inspect\nasync def _a(v):\n    return await v if inspect.isawaitable(v) else v\n"
    tree.body = ast.parse(helper).body + tree.body
    return ast.unparse(ast.fix_missing_locations(tree))

shutil.rmtree(out, ignore_errors=True); out.mkdir(parents=True)   # flat on purpose: no folders to lose when uploading
with zipfile.ZipFile(out / "app.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for p in sorted(game.rglob("*"), key=lambda p: (p.name != "engine.py", p.name != "ui.py", p)):   # engine first: names carry over
        rel = p.relative_to(game).as_posix()
        if not p.is_file() or "__pycache__" in rel or not (rel == "main.py" or rel.split("/")[0] in ("engine", "minigames", "classic", "duel", "academy", "assets")): continue
        if rel in ("duel/engine.py", "duel/ui.py", "duel/school.py"): z.writestr(rel, asyncify(p.read_text(encoding="utf-8")))
        else: z.write(p, rel)
    z.write(here / "web_main.py", "web_main.py")
    z.write("/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf" if not (here / "web_font.ttf").exists() else here / "web_font.ttf", "web_font.ttf")
for f in pyo.iterdir(): shutil.copy(f, out / f.name)
for f in ("app.js", "service-worker.js"): shutil.copy(here / f, out / f)
if (here / "README.md").exists(): shutil.copy(here / "README.md", out / "README.md")

os.environ["SDL_VIDEODRIVER"] = "dummy"; import pygame as pg; pg.init()
logo = pg.image.load(str(game / "assets/backgrounds/logo.png"))
def art(w, h):
    s = pg.Surface((w, h)); s.fill((22, 11, 28)); m = min(w, h) / 512
    cx, cy = w / 2, h / 2
    pg.draw.circle(s, (20, 9, 26), (cx, cy), 235 * m)
    box = logo.get_bounding_rect(); mark = logo.subsurface(box)
    k = min(470 * m / box.w, 470 * m / box.h)
    mark = pg.transform.smoothscale(mark, (int(box.w * k), int(box.h * k)))
    s.blit(mark, mark.get_rect(center=(cx, cy)))
    return s
for n in (180, 192, 512): pg.image.save(art(n, n), str(out / f"icon-{n}.png"))
links = []
for w, h, r in ((390, 844, 3), (393, 852, 3), (430, 932, 3), (375, 667, 2)):
    name = f"splash-{w*r}x{h*r}.png"; pg.image.save(art(w*r, h*r), str(out / name))
    links.append(f'<link rel="apple-touch-startup-image" href="{name}" media="(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r})">')
(out / "index.html").write_text((here / "index.html").read_text().replace("<!--SPLASH-->", "\n".join(links)), encoding="utf-8")
(out / "manifest.json").write_text(json.dumps(dict(name="VOIDCHERRY.EXE", short_name="VOIDCHERRY", id="./", start_url="./", scope="./", display="standalone",
    orientation="landscape", background_color="#160b1c", theme_color="#160b1c",
    icons=[dict(src=f"icon-{n}.png", sizes=f"{n}x{n}", type="image/png") for n in (192, 512)]), indent=1))
(out / ".nojekyll").write_text("")
files = sorted(p.relative_to(out).as_posix() for p in out.rglob("*") if p.is_file() and not p.relative_to(out).as_posix().startswith(".") and p.name not in ("README.md", "service-worker.js"))
files.append("files.js")
digest = hashlib.sha256(b"".join((out / f).read_bytes() for f in files[:-1]) + (out / "service-worker.js").read_bytes()).hexdigest()[:10]
wheel = next(f.name for f in pyo.glob("pygame_ce*.whl"))
(out / "files.js").write_text(f"const VERSION = 'voidcherry-{digest}', PYGAME = '{wheel}', FILES = {json.dumps(files)};\n")
print(digest, len(files), "files", round(sum((out / f).stat().st_size for f in files) / 1e6, 1), "MB")
