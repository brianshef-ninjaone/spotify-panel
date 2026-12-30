# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- Plugin icon (`.claude-plugin/icon.png`, source in `assets/icon.svg`).

### Changed
- CI runs on an Ubuntu runner.

## [0.1.0] - 2026-12-29

### Added
- Spotify pane styled after the macOS miniplayer: rounded cover art, title and artist,
  rounded progress bar with elapsed and total time, and shuffle, previous, play or pause,
  next and repeat controls.
- Reads the Spotify desktop app on macOS through AppleScript, without launching it.
- Falls back to the Spotify Web API, signed in with PKCE and no client secret.
- `/spotify` command: open the pane, `auth <client id>`, `play`, `pause`, `next`, `prev`, `logout`.
