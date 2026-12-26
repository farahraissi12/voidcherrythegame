"""Browser host for the unchanged game: input, timing, saving, and stand-ins for threads."""
import asyncio, sys, traceback
import pygame as pg
from js import window
held, mouse, down = set(), [640, 360], [False]
class Keys:
    def __getitem__(self, k): return k in held
pg.key.get_pressed = lambda: Keys()
pg.mouse.get_pos = lambda: tuple(mouse)
pg.mouse.get_pressed = lambda *a, **k: (down[0], False, False)
pg.font.SysFont = lambda name, size, bold=False, italic=False: pg.font.Font("/app/web_font.ttf", size)
_mode = pg.display.set_mode
pg.display.set_mode = lambda size, flags=0, *a, **k: _mode(size)

class Thread:
    def __init__(self, target, args=(), daemon=None): self.target, self.args = target, args
    def start(self):
        if asyncio.iscoroutinefunction(self.target): asyncio.ensure_future(self.target(*self.args))
        else: asyncio.get_event_loop().call_later(.08, self.target, *self.args)  # let "THINKING" draw first
class Queue(asyncio.Queue):
    def put(self, v): self.put_nowait(v)
class Shim: pass
threads, queues = Shim(), Shim(); threads.Thread, queues.Queue = Thread, Queue

import main
import classic.ui, duel.ui, duel.school
from engine.core import Save
classic.ui.threading = duel.ui.threading = duel.school.threading = threads
duel.ui.queue = duel.school.queue = queues
_write = Save.write
def write(self): _write(self); window.vcSync()
Save.write = write
app = main.App()

def frame(dt):
    pg.event.get()
    try:
        app.scene.update(min(dt, .05)); app.scene.draw(app.screen)
        if app.save.d["fx"]: app.fx.draw(app.screen)
        pg.display.flip()
    except Exception:
        traceback.print_exc(); raise

def needs_keys():
    """Arrow pad only where keys play the game."""
    kind = type(app.scene)
    return kind.__module__.startswith(("minigames", "academy")) or kind.__name__ in ("Slide", "Sudoku")

def pointer(kind, x, y, button=1):
    rel = (x - mouse[0], y - mouse[1]); mouse[:] = [x, y]
    if kind == "move": app.scene.handle(pg.event.Event(pg.MOUSEMOTION, pos=(x, y), rel=rel, buttons=(down[0], 0, 0)))
    else:
        down[0] = kind == "down"
        app.scene.handle(pg.event.Event(pg.MOUSEBUTTONDOWN if down[0] else pg.MOUSEBUTTONUP, pos=(x, y), button=button))

def key(name, pressed):
    code = pg.key.key_code(name)
    text = name if len(name) == 1 else {"space": " ", "return": "\r", "backspace": "\b", "tab": "\t"}.get(name, "")
    if pressed: held.add(code)
    else: held.discard(code)
    app.scene.handle(pg.event.Event(pg.KEYDOWN if pressed else pg.KEYUP, key=code, unicode=text, mod=0, scancode=0))
