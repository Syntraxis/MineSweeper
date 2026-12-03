# Minefield

Minefield is a browser Minesweeper game with four visual themes, customizable fields, keyboard and touch controls, local statistics, and offline support.

## Run locally

Requires Node.js 18 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The application has no runtime library dependencies and does not need an account or backend.

Do not open `index.html` by double-clicking it. Vite serves the JavaScript and stylesheet modules; a `file://` URL bypasses that server and can show an unstyled page.

## Play and personalize

- Choose Beginner, Intermediate, Expert, or Custom from the level selector.
- Reveal with a click or tap. Right-click or use two fingers to flag; in Settings, Flagging mode makes a tap place a flag.
- Use the arrow keys to move around the board, Enter or Space to reveal, F to flag, and R to start a fresh board.
- The face button restarts the same mine layout. New game creates a fresh layout.
- Settings has Dark, Light, Classic Windows, and Retro themes, plus cell size and optional sound. Your theme and active game are saved on this device.
- Wins, losses, and best times are stored locally by difficulty. Share is available after a game ends.

## Test and build

```sh
npm test
npm run build
npm run preview
```

The production files are written to `dist/`. Deploy that directory as a static site on any host that supports single-page app fallback, including Vercel. Use HTTPS in production so browsers can install the PWA and run its service worker.

## Install the PWA

Open the deployed HTTPS site in a supported browser. Use the Install button when the browser offers it, or choose **Install app** / **Add to Home Screen** in the browser menu. The first visit caches the app shell and built assets; later visits can load the game offline. The selected theme, game, and statistics remain in that browser's local storage.

## Project layout

- `src/game.js` contains board creation, mine placement, reveal and flag rules, timing, and statistics helpers.
- `src/main.js` connects the game to the accessible interface, local storage, settings, and install/share actions.
- `src/style.css` contains responsive layout and the four CSS-only themes.
- `public/` contains the web manifest, vector icon, and service worker.

The browser app is static and self-contained, so the web UI and game rules can later be used as the frontend layer for a Tauri desktop wrapper. Tauri packaging is not included in this version.
