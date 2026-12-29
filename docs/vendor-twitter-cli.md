# Vendored `twitter-cli`

`x-tui` now maintains its Python `twitter-cli` dependency in-tree at `vendor/twitter-cli`.

This is the primary development workflow:

- Keep the Python project isolated under `vendor/twitter-cli`.
- Keep the Bun app talking to it only through the executable and daemon JSONL protocol boundary.
- Do not mix Python modules into `src/` or make TypeScript import vendored Python code directly.

## Local setup

The repository CLI includes `twitter daemon` and `twitter tweet --pages`. Sign in to x.com in a supported browser, then run these commands from the repository root in a POSIX shell.

```bash
uv sync --directory vendor/twitter-cli --locked
./vendor/twitter-cli/.venv/bin/twitter status
```

When running from source, x-tui looks for `vendor/twitter-cli/.venv/bin/twitter` and falls back to `twitter` on `PATH`.

## npm distribution

```bash
npm install -g @iola1999/x-tui
x-tui
```

The npm package includes a wheel built from `vendor/twitter-cli` and dependency constraints exported from `vendor/twitter-cli/uv.lock`. Both `x-tui` and `npx @iola1999/x-tui` use uv to run the bundled CLI in an isolated environment. Keep Bun and uv on `PATH`. The first run needs network access for any missing Python interpreter or dependencies. Subsequent runs can reuse uv's cache.

`X_TUI_TWITTER_CMD` takes precedence in both source and packaged installations. Set it only to a compatible executable that supports `daemon` and `tweet --pages`.

## Verification

```bash
cd vendor/twitter-cli
uv sync --locked --extra dev
uv run pytest -q
uv run ruff check .
uv run mypy twitter_cli
```

From the repo root:

```bash
bun test
bun run typecheck
bun run build
```

## Future standalone package

We are not publishing a separate package right now. To preserve that option later:

- keep `vendor/twitter-cli` self-contained as a normal Python project
- avoid cross-repo assumptions in the Bun code beyond invoking the binary
- if needed, split it back out with `git subtree split` or by copying the isolated directory into a standalone repo
