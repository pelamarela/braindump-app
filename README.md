# braindump

A personal library that works like a second brain: notes, to-dos, links, pictures and boards in one place, made to be found again. It runs on your Mac, with your data on your Mac.

## What's in it

- **Home:** your tasks next to the things you added most recently
- **Library:** everything as a grid or a list, narrowed by Area, Horizon and Tag
- **Tasks:** Overdue, Today and Later, with done ones tucked away
- **When bored:** tasks and ideas as stickers, with a die that picks one for you
- **Shopping:** a wishlist grid, with months at the bottom to plan purchases against a budget
- **Gifts:** gift ideas per person and occasion
- **Boards:** free canvases with notes, shapes, a pen, stickers, pictures and links

Paste a shop link and it becomes a card with its picture, title and price. With a Claude key, new items get an Area, Horizon and tags suggested, search widens to related words, and you can ask questions about your things. Everything else works without a key.

## Setup

You need macOS and [Node.js](https://nodejs.org) 26 or newer (the server uses Node's built-in SQLite and has no packages of its own).

1. Install the packages for the screens:

   ```bash
   npm --prefix web install
   ```

2. Copy `.env.example` to `.env` and fill in the value, or leave it empty to run without AI:
   - `ANTHROPIC_API_KEY`: from the [Claude Console](https://console.anthropic.com) → API keys

3. Build the screens:

   ```bash
   npm --prefix web run build
   ```

4. Start the server and open [braindump.localhost:4173](http://braindump.localhost:4173):

   ```bash
   node server.js
   ```

Your items and pictures are kept in `data/`, which is created on first start and never leaves your Mac. Set `BRAINDUMP_DATA` to another folder to keep them somewhere else, and `PORT` to use another port.

While changing the screens, `npm --prefix web run dev` serves them with live reload on port 5180, talking to the server on 4173.

### Mac app (optional)

A small Swift app starts the server if needed and shows braindump in its own window, so it can sit in the dock. Build it with the Xcode command line tools:

```bash
bash scripts/app/build.sh
```

This makes `braindump.app` in the project folder. `Stop braindump.command` stops the server.

## How it's built

- `web/`: the screens, React with Vite. Design tokens live in `web/src/design/tokens.json` and become CSS variables on every build.
- `server.js`: one Node server for the API, static files and link previews.
- `lib/`: storage (`db.js`), link and picture capture (`capture.js`), Claude calls (`ai.js`), Apple Notes and Safari imports (`imports.js`).
- `scripts/app/`: the Mac app's source.
- `public/`: icons and app icons.

## Credits

- Built with [React](https://react.dev) and [Vite](https://vite.dev), served by [Node.js](https://nodejs.org) with its built-in SQLite
- AI features: [Claude](https://www.anthropic.com/claude) by Anthropic
- Icons: [Lucide](https://lucide.dev) (ISC licence, see `public/icons/LICENSE`)
- Fonts: Inter, Tenor Sans and Caveat from [Google Fonts](https://fonts.google.com)
- Design and code by pelamarela, built with [Claude Code](https://claude.com/claude-code)

## Licence

This project is licensed under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). You may share and adapt it with credit to pelamarela, but not for commercial use. The pelamarela name, logo and handwritten font are not covered by this licence.

---

© 2026 [pelamarela](https://vibe.pelamarela.com), powered by AI - made with 🤍
