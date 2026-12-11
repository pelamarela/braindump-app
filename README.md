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

## Install

You need a Mac with:

- [Node.js](https://nodejs.org) 26 or newer (the server uses Node's built-in SQLite and has no packages of its own)
- Apple's command line tools, for building the app. If you don't have them, run `xcode-select --install`

Then download this repo, open Terminal in its folder and run:

```bash
./install.sh
```

It installs the packages, builds the screens and makes `braindump.app` in the same folder. Open the app and braindump appears in its own window. Drag it to the dock to keep it there.

Keep `braindump.app` in the braindump folder, since it starts the server from there. Pin it to the dock, but don't move it to Applications.

The app starts the server when you open it and stops it when you quit. Your items and pictures are saved in `data/` in the same folder, which is created on first start and never leaves your Mac.

To update, download the new code and run `./install.sh` again. Your data stays as it is.

### Without the app

You can also run the server yourself with `node server.js` and open [braindump.localhost:4173](http://braindump.localhost:4173) in a browser. `Stop braindump.command` stops it.

## Connect Claude

braindump works without Claude. With a Claude API key it also suggests an Area, Horizon and tags for each new item, finds things by meaning, and answers questions about your items. It uses Claude Haiku 5.5 for filing and search, and Claude Sonnet 5.5 for answers.

1. Sign in to the [Claude Console](https://console.anthropic.com), open **API keys** and create a key. The API is paid by use, so add some credit under **Billing**.
2. Open the `.env` file in the braindump folder. Terminal: `open -e .env`. Finder: the file is hidden, so press Cmd+Shift+. to show it.
3. Paste your key after the equals sign and save:

   ```
   ANTHROPIC_API_KEY=your-key-here
   ```

4. Quit braindump with Cmd+Q and open it again, so the server reads the key.

To check it works, type a question in the search box and press Enter. Without a key, braindump says "Add your Anthropic key in .env to use this".

Your key stays in `.env` on your Mac. That file is never part of the repo, so don't paste the key anywhere else. "Send to Claude" on a note only opens a new chat on claude.ai and needs no key.

## Change the screens

`npm --prefix web run dev` serves the screens with live reload on port 5180, talking to the server on 4173. Run `npm --prefix web run build` when you're done, so the app shows the change.

## How it's built

- `web/`: the screens, React with Vite. Design tokens live in `web/src/design/tokens.json` and become CSS variables on every build.
- `server.js`: one Node server for the API, static files and link previews.
- `lib/`: storage (`db.js`), link and picture capture (`capture.js`), Claude calls (`ai.js`), Apple Notes and Safari imports (`imports.js`).
- `scripts/app/`: the Mac app's source. `install.sh` builds it.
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
