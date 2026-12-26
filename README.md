# VOIDCHERRY.EXE for iPhone (offline PWA)

## Put it online once (free, GitHub Pages, from Windows)
1. Sign in at github.com and create a new **public** repository, e.g. `voidcherry`.
2. Choose "uploading an existing file", select **all the files** in the `upload` folder (there are no subfolders), and commit.
3. Repository Settings > Pages > Source "Deploy from a branch" > `main`, folder `/ (root)` > Save.
4. After a minute your address is `https://YOURNAME.github.io/voidcherry/`.
A public repository means anyone with the address can see the files.

## Install on the iPhone
1. Open the address in **Safari** on Wi-Fi.
2. Tap Share, then **Add to Home Screen**, then Add.
3. Open VOIDCHERRY from the **home screen icon** while still online and wait for **OFFLINE READY**.
   The installed app keeps its own storage, so this step is required even if Safari already showed it.
4. Tap START.

## Check offline play
Close the app, turn on Airplane Mode (Wi-Fi off), open it from the icon, start, and play a game.

## Controls
Tap and drag work as the mouse. ALT on = a tap is a right click (flag, mark, inspect). The pad has arrows,
BACK (Esc), ENTER, SPACE, E, Z, X. KEYS opens letters and numbers. PAD hides the pad. Quick swipes send arrows.
No sound? Turn off the iPhone's silent switch and tap the screen once.

## Saves
Saved on the phone (IndexedDB). Deleting the app or clearing Safari data erases them. Windows saves are not copied.

## Rebuild after changing the game
`python build_pwa.py <game folder> <pyodide 0.27.7 files> <output>` (needs Python 3.12+, pygame-ce, and a
monospace bold font saved as web_font.ttf beside the script). Upload the new output over the old one.

## Third-party parts
Pyodide 0.27.7 (MPL-2.0), pygame-ce 2.4.1 (LGPL-2.1), Liberation Mono font (SIL OFL 1.1).

## What is ported
The PWA runs the same Python game code and assets as the desktop version (from your v28 project), so it includes
the 30 mini-games, Academy, classic games, card duel, deck builder, Duel School, progression, art, sounds and music.
Game assets and source are packed in `app.zip` (there is no loose `assets/` folder); web source is in `src/`.

## Not perfect
- Screens are the 16:9 desktop layouts scaled to fit. Text is small on an iPhone, and portrait is much smaller
  than sideways. Proper phone layouts need each screen redrawn.
- Games built for keyboards use on-screen keys, which may feel harder than a real keyboard.
- Chess, Dama, Reversi and Connect Four can freeze for a few seconds while the computer thinks.
- Deck export/import works only inside the app; there is no way to move files to or from the phone.
- Start-up takes longer than the .exe, because Python loads each time.

## Tested
In headless Chromium at iPhone size: caching, launch with the server stopped and the network off, all 30 mini-games
and 21 other screens opened and poked briefly, and a save surviving reload. Lessons and a full duel were completed
with the converted code outside the browser.
**Not tested:** Safari, a real iPhone, Add to Home Screen, audible sound, real multi-touch, heat and battery.
