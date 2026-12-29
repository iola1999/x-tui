# x-tui

**Browse X (Twitter) from your terminal.** Full-screen alt-buffer UI, mouse & vim-like keys, inline image previews, read & write operations. Built on a forked [@anthropic/ink](./packages/@ant/ink) rendered via React 19 + Bun.

```
┌─────────────────────────────────────────────────────────────┐
│ 𝕏  ● 1 Feed   2 Search   3 Bookmarks   4 Profile            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│ │ naiive ✓  @naiivememe                              3h     │
│ │ why didn't this guy become Apple CEO ?                   │
│ │                                                           │
│ │ [▀▀▀▀▀▀] [▀▀▀▀▀▀]                                         │
│ │ 💬 285  🔁 195  ♥ 5.8K  🔖 676  👁 1.0M                   │
│                                                             │
│   Dan Stark ✓  @itsdanstark                       6d        │
│   Within this very century… Aging will be cured. …          │
│   💬 33  🔁 35  ♥ 444  🔖 54  👁 541K                        │
│                                                             │
├─────────────────────────────────────────────────────────────┤
│ Home timeline · 30 tweets · 12s ago                         │
│ j/k move · ⏎ open · / search · ? help · q quit              │
└─────────────────────────────────────────────────────────────┘
```

## Features

- **Full-screen alt-screen rendering** — like vim/htop, doesn't scroll your shell history. Clean exit restores the terminal.
- **Mouse controls** — scroll one terminal row per wheel event. Click tabs, tweets, authors, mentions, or photo thumbnails.
- **Pagination** — Feed and Bookmarks load the next page when you reach the bottom and the server returns a cursor.
- **vim-like keys** — `j`/`k`/`gg`/`G`/`space` for movement; `l`/`t`/`b` for like/retweet/bookmark; `r`/`Shift+Q` for reply/quote; `/` for search; `?` for help.
- **Inline image previews** — thumbnails and the photo viewer use the iTerm2 or Kitty graphics protocol when detected, with halfblock (▀) rendering elsewhere.
- **Stale-while-revalidate caching** — return to the same list position and focus. Fresh results appear immediately, and stale results refresh in the background.
- **Optimistic writes** — likes, retweets, and bookmarks update locally. A failed request rolls back the count and shows a toast.
- **Compose** — multiline editor for new tweets, replies, and quote tweets, with image attachments (up to 4).

Tweet detail currently loads in two stages:

- the main tweet first
- then only the first page of replies

This reply-depth limit is intentional for latency. Making tweet-detail reply pages configurable is planned for a future settings/config release.

## Requirements

- **Bun** ≥ 1.3 (`curl -fsSL https://bun.sh/install | bash`)
- **Python** ≥ 3.10 and [uv](https://docs.astral.sh/uv/) for the repository's [twitter-cli](https://github.com/iola1999/x-tui/tree/af1c9c5829fb22ec1824e1cd6eb5ae90e511e9dd/vendor/twitter-cli). This version includes the `daemon` command and the `tweet --pages` option used by x-tui.
- An interactive terminal. Mouse controls require SGR mouse tracking.

## Install

The npm package contains the terminal UI. Install the matching Python CLI from this repository using Git and uv. The public PyPI release of twitter-cli 0.9.0 lacks the daemon and page limit options that x-tui uses.

### npm or npx

Run these commands in a POSIX shell. Sign in to x.com in a supported browser before checking your session.

```bash
uv tool install 'git+https://github.com/iola1999/x-tui.git@af1c9c5829fb22ec1824e1cd6eb5ae90e511e9dd#subdirectory=vendor/twitter-cli'
export X_TUI_TWITTER_CMD="$(uv tool dir --bin)/twitter"
"$X_TUI_TWITTER_CMD" status
npm install -g x-tui
x-tui
```

For a one-off run, use `npx x-tui` in place of the last two commands. If another tool already provides `twitter`, use the isolated source setup below to keep both installations.

### From source

```bash
git clone https://github.com/iola1999/x-tui
cd x-tui
uv sync --directory vendor/twitter-cli --locked
./vendor/twitter-cli/.venv/bin/twitter status
bun install --frozen-lockfile
bun run dev
```

Both `bun run dev` and the local `dist/cli.js` build find the repository CLI automatically. To use this CLI with an npm installation, run `export X_TUI_TWITTER_CMD="$PWD/vendor/twitter-cli/.venv/bin/twitter"` from the repository root.

## Timeline layout

Feed, Bookmarks, search results and user posts switch layouts as you resize the terminal. Below 128 columns the list shows full posts separated by thin rules. At 128 columns and above, the left pane uses 34% of the width for summaries. The right pane shows the selected post, photos and the first page of replies. Body text uses up to 96 columns.

Click a summary or press `j` / `k` to change the selection. The post appears immediately. For posts with replies, the preview waits 300 ms before requesting the thread so rapid navigation skips intermediate posts. Press `Enter` for a dedicated thread view and `Esc` to return.

## Keyboard reference

Global shortcuts apply outside text input. `Ctrl+C` also works while typing.

| Key            | Action                        |
| -------------- | ----------------------------- |
| `1` `2` `3` `4`| Feed / Search / Bookmarks / Profile |
| `?`            | Help overlay                  |
| `Ctrl+R`       | Refresh a list or tweet, or retry after a sign-in error |
| `Ctrl+N`       | Compose new tweet             |
| `Esc`          | Back (pop current screen)     |
| `q` / `Ctrl+C` | Quit                          |

Inside any list (Feed / Bookmarks / Search / User posts / Replies):

| Key             | Action                           |
| --------------- | -------------------------------- |
| `j` / `k`       | Move focus down / up             |
| `↓` / `↑`       | Same                             |
| `Space` / `PgDn`| Page down in the reader when split, otherwise in the list |
| `PgUp`          | Page up in the reader when split, otherwise in the list |
| `gg` / `G`      | Jump to top / bottom of loaded tweets |
| `Enter`         | Open tweet detail                |
| `i`             | Open media viewer                |
| `l` / `Shift+L` | Like / unlike                    |
| `t` / `Shift+T` | Retweet / unretweet              |
| `b` / `Shift+B` | Bookmark / unbookmark            |
| `r`             | Reply to focused tweet           |
| `Shift+Q`       | Quote focused tweet              |
| `f` / `Shift+F` | Follow / unfollow author         |
| `y`             | Copy tweet link (OSC 52)         |
| `Shift+Y`       | Copy text and link (OSC 52)      |
| `/`             | Open Search and edit the query   |

In Search, press `Enter` to submit the query or `Esc` to discard edits. With the input closed, use `O` to switch between Latest and Top, `I` to toggle images, and `U` to toggle links. Returning from a tweet restores the query and filters.

Compose (new / reply / quote):

| Key         | Action                        |
| ----------- | ----------------------------- |
| (typing)    | Append characters             |
| `Enter`     | Insert newline                |
| `Ctrl+Enter`| Send                          |
| `Ctrl+I` / `Tab` | Add image path             |
| `Esc`       | Cancel                        |

Image viewer:

| Key           | Action              |
| ------------- | ------------------- |
| `h` / `←`     | Previous image      |
| `l` / `→`     | Next image          |
| `Esc` / `q`   | Close               |

Mouse:

- Click a tab to switch views while browsing.
- Click tweet text to open the detail view. Blank space around the text leaves the current view open.
- Click the author or an `@handle` to open the profile. Other links open in your browser.
- Click a photo thumbnail to open that photo.
- Drag to select text and release to copy it.
- Scroll one row per wheel event. In split view, scrolling the left pane keeps the current post open even when its summary leaves the screen. Click a summary or use the navigation keys to select another post. In the single column, focus follows the first visible tweet.

## Environment variables

| Variable                        | Effect                                                               |
| ------------------------------- | -------------------------------------------------------------------- |
| `X_TUI_NO_FLICKER=0`            | Exit with status 1 before rendering. Non-interactive input or output also exits with status 1. |
| `X_TUI_DISABLE_MOUSE=1`         | Keep alt-screen but skip SGR mouse tracking.                         |
| `X_TUI_DISABLE_MOUSE_CLICKS=1`  | Keep wheel scroll but ignore clicks/drags.                           |
| `X_TUI_IMAGE_PROTOCOL=<p>`      | Choose `iterm2`, `kitty`, `halfblock`, or `auto` (default). |
| `X_TUI_ASSUME_SIXEL=1`          | Hint that the terminal supports Sixel. The current renderer uses halfblock for Sixel. |
| `X_TUI_CACHE_DIR=<path>`        | Override media cache dir (default `~/.cache/x-tui/media`).          |
| `X_TUI_TWITTER_CMD=<path>`      | Override the `twitter` executable name/path.                         |
| `X_TUI_TWITTER_TRANSPORT=spawn` | Disable the resident `twitter daemon` process and force one-shot CLI calls. |
| `X_TUI_REDUCED_MOTION=1`        | Replace the animated spinner with a static dot.                      |

## Development

```bash
bun run dev         # run the TUI from source
bun run typecheck   # tsc --noEmit (strict)
bun test            # unit tests
bun run build       # production build → dist/
bun run lint        # biome check
```

`twitter-cli` is maintained in-tree under [`vendor/twitter-cli`](./vendor/twitter-cli). Keep Python changes isolated there and communicate with it only through the executable / daemon boundary. See [`docs/vendor-twitter-cli.md`](./docs/vendor-twitter-cli.md) for setup, verification, and future standalone-package notes.

See [`docs/ROADMAP.md`](./docs/ROADMAP.md) for the status of each feature and what's planned next.

### Releasing

Releases are user-triggered. Push a tag (`git tag v0.1.0 && git push origin v0.1.0`) or fire the `release` workflow from the Actions tab with a tag name — either path builds, tests, publishes to NPM (requires `NPM_TOKEN` secret), and attaches source/dist tarballs to a GitHub release. See [`.github/workflows/release.yml`](./.github/workflows/release.yml) for details.

## Acknowledgements

- `@anthropic/ink` — the fantastic forked Ink from [claude-code-best/claude-code](https://github.com/claude-code-best/claude-code).
- `twitter-cli` — headless X/Twitter client by [jackwener](https://github.com/jackwener/twitter-cli).

## License

MIT.
