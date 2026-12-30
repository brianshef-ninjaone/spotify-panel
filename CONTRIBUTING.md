# Contributing

Thanks for helping. This is a small Claude Code mod, so the workflow is short.

## Set up

1. Clone the repository and run Claude Code with the mod loaded from your checkout:

   ```bash
   claude --plugin-dir /path/to/spotify-panel
   ```

2. Edit `hooks/register.tsx`. Saving reloads the mod when the turn ends.
3. Install TypeScript once so `tsc` is on your path: `npm install -g typescript`.

## Before you open a pull request

The engine writes the mod's type definitions into `.claude-plugin/types/` the first time
the mod loads, so these checks run locally rather than in CI:

```bash
npm run check
```

That runs `node --check` on the sign-in helper, `claude plugin validate .`, `tsc -p .` and
`claude plugin test .`. CI repeats the checks that do not need the engine.

## Guidelines

- Keep `$` out of inner closures: pass it only to top-level function declarations, which the
  validator enforces.
- A `Box` has no corner radius. Rounded shapes use `Svg` (check `'Svg' in ui`, since the terminal
  and VS Code do not have it) or a pre-rounded `Image`.
- Never commit tokens, client ids tied to a personal Spotify app, or screenshots that show
  account details.
- Update `CHANGELOG.md` for user-visible changes.
