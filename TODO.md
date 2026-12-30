# TODO

Items to revisit before or soon after the first public release.

- [ ] **Run CI on an Ubuntu runner.** `.github/workflows/ci.yml` currently uses `macos-latest`
      because one step compiles the AppKit cover-rounding script with `osascript`. Move the job to
      `ubuntu-latest` and keep only the checks that do not need macOS (manifest JSON, name
      agreement, `node --check`, token grep). Either drop the `osascript` step or put it in a
      separate, optional macOS job.
- [ ] **Add an icon for the mod.** `claude plugin validate` warns `ICON_MISSING`. Add a square PNG at
      `.claude-plugin/icon.png`, 512 to 2048 px on each side and under 2 MB (SVG and WebP are not
      accepted), and consider setting `icon` in `plugin.json`. Do not use Spotify's logo, since the
      project is independent of Spotify.
