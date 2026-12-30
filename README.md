<h1>
  <img src="assets/icon.svg" alt="" width="40" height="40" align="absmiddle">
  spotify-panel
</h1>

A mini Spotify player that lives in a pane beside your Claude Code conversation. It is styled after Spotify's own macOS miniplayer: rounded cover art, track and artist, a rounded progress bar with elapsed and total time, and shuffle, previous, play or pause, next and repeat controls.

It is a Claude Code **mod** (a plugin whose hooks draw interface), published here as the plugin `spotify-player`.

## How it works

1. **Spotify desktop app (macOS).** The mod asks the running Spotify app what is playing through AppleScript and controls it the same way. It never launches Spotify for you and needs no account sign-in.
2. **Spotify Web API (fallback).** If the desktop app is not running, or you are not on macOS, the mod reads and controls your playback through the Web API. This needs a one-time sign-in that you complete yourself in the browser. Controlling playback through the Web API requires Spotify Premium.

The pane polls about every three seconds while it is open.

## Requirements

| Need | Details |
| --- | --- |
| Claude Code | A build that supports mods and `claude plugin install` (the `/plugin` command in a terminal session). |
| macOS | For the desktop-app path and the cover-art pipeline, which uses `curl`, `sips`, `osascript` and `base64`, all built into macOS. Other platforms are untested; expect the Web API path only. |
| Spotify desktop app | Optional. `brew install --cask spotify`, then sign in once. |
| Spotify Web API app | Optional, only for the fallback. A free app you create at the Spotify developer dashboard. See [Web API sign-in](#optional-sign-in-to-the-spotify-web-api). |
| Node.js 18 or newer | Only for the Web API sign-in helper. |

## Install

At the prompt of a terminal Claude Code session:

```
/plugin install spotify-player --marketplace brianshef-ninjaone/spotify-panel
```

Answer `y` to add the marketplace, then choose the **user** scope so the mod loads in every session. The mod is active as soon as the install finishes.

From a shell instead:

```bash
claude plugin install spotify-player --marketplace brianshef-ninjaone/spotify-panel
```

In the Claude desktop app, where `/plugin` does not run, click **+** next to the prompt box, choose **Plugins**, then **Add marketplace** with `brianshef-ninjaone/spotify-panel`, then **Add plugin**. A mod installed at the user scope from a terminal also loads in the desktop app's local sessions.

### Try it without installing

Run Claude Code with the mod loaded straight from a checkout:

```bash
git clone https://github.com/brianshef-ninjaone/spotify-panel.git
claude --plugin-dir ./spotify-panel
```

## Use

| Command | What it does |
| --- | --- |
| `/spotify` | Open the pane and start polling. |
| `/spotify play`, `/spotify pause` | Start or pause playback. |
| `/spotify next`, `/spotify prev` | Skip forward or back. |
| `/spotify auth <client id>` | Sign in to the Spotify Web API (see below). |
| `/spotify logout` | Forget the stored Web API tokens. |

The pane's buttons do the same: shuffle, previous, play or pause, next, repeat.

## Optional: sign in to the Spotify Web API

Skip this if the Spotify desktop app is installed and running. The sign-in uses the PKCE flow, so there is **no client secret** anywhere; the client id is public.

1. Open the Spotify developer dashboard and create an app. Choose the **Web API**.
2. Add this exact redirect URI: `http://127.0.0.1:8898/callback`
3. Copy the app's **Client ID**.
4. In Claude Code run `/spotify auth <client id>`. Your browser opens Spotify's consent page; approve it. The helper listens on `127.0.0.1` for up to 240 seconds, receives the redirect, and exits.

Requested scopes: `user-read-playback-state` and `user-modify-playback-state`. Tokens are kept in the mod's own storage on your machine and sent only to `accounts.spotify.com` and `api.spotify.com`. `/spotify logout` removes them.

## Instructions for AI agents

This section is written so an AI coding agent (Claude Code or another) can install and verify the mod without guessing. Follow it in order and stop at any step marked **user action**.

### Rules for the agent

- **Never** ask the user to paste, and never type, a Spotify password, token, or client secret. There is no secret in this flow.
- The Web API sign-in (step 4 below) opens a browser consent page. **The user completes it themselves.** Run the command, then wait.
- Do not install the Spotify desktop app, or sign in to it, unless the user asks. Offer `brew install --cask spotify` and let the user decide.
- Install at the **user** scope unless the user names another.

### Steps

1. **Check the platform and tools.**

   ```bash
   uname -s            # Darwin for the desktop-app path
   claude --version    # must succeed
   command -v osascript curl sips base64   # all four present on macOS
   ```

2. **Install the plugin** (the mod name is `spotify-player`; the marketplace is the GitHub repository `brianshef-ninjaone/spotify-panel`):

   ```bash
   claude plugin install spotify-player --marketplace brianshef-ninjaone/spotify-panel
   ```

   If `claude plugin install` reports that the marketplace is unknown, add it first with `claude plugin marketplace add brianshef-ninjaone/spotify-panel`, then repeat. In a terminal session the equivalent is `/plugin install spotify-player --marketplace brianshef-ninjaone/spotify-panel`.

3. **Verify the install.**

   ```bash
   claude plugin list    # expect spotify-player, enabled, scope user
   ```

   Then ask the user to run `/spotify` (a slash command runs only when the user types it). Expected result: the line `spotify-player: Spotify pane opened.` and a pane beside the conversation. If Spotify is not running and the Web API is not set up, the pane shows "Nothing playing" with a note saying why. That is correct behavior, not a failure.

4. **(Only if the desktop app is unavailable) Web API sign-in. User action.** Tell the user to create a Spotify developer app, add the redirect URI `http://127.0.0.1:8898/callback`, and give you the **Client ID** (a public identifier, not a secret). Then tell the user to run `/spotify auth <client id>` and complete the browser consent. Confirm with `/spotify` afterward.

5. **macOS permission.** The first time the mod talks to the Spotify app, macOS asks whether Claude may control Spotify. **User action:** allow it. If it was denied earlier, it is under System Settings, Privacy and Security, Automation.

### Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Pane says "Nothing playing" while music plays | Automation permission denied. Allow it in System Settings, Privacy and Security, Automation. |
| `The Spotify app did not answer` | Spotify is starting up or the permission prompt is open. Wait and reopen the pane. |
| No cover art | Spotify returned no artwork URL, or the machine is offline. The pane shows a placeholder and recovers on the next track. |
| `/spotify auth` times out | The consent page was not approved within 240 seconds, or port 8898 is in use. Free the port and retry. |
| `INVALID_CLIENT: Invalid redirect URI` | The redirect URI in the Spotify app must be exactly `http://127.0.0.1:8898/callback`. |
| Web API controls do nothing | Playback control through the Web API requires Spotify Premium, and a device must be active. |
| Plugin not found | Run `claude plugin marketplace add brianshef-ninjaone/spotify-panel`, then install again. |

### Machine-readable summary

```json
{
  "plugin": "spotify-player",
  "marketplace": "brianshef-ninjaone/spotify-panel",
  "install": "claude plugin install spotify-player --marketplace brianshef-ninjaone/spotify-panel",
  "scope": "user",
  "verify": "claude plugin list",
  "open": "/spotify",
  "platforms": { "full": ["macOS"], "web_api_only": ["other, untested"] },
  "user_actions": [
    "allow macOS Automation for Spotify on first use",
    "complete the Spotify browser consent for the Web API fallback"
  ],
  "secrets_required": false,
  "web_api": {
    "flow": "PKCE",
    "redirect_uri": "http://127.0.0.1:8898/callback",
    "scopes": ["user-read-playback-state", "user-modify-playback-state"],
    "command": "/spotify auth <client id>"
  }
}
```

## Development

```bash
git clone https://github.com/brianshef-ninjaone/spotify-panel.git
cd spotify-panel
claude --plugin-dir .          # load the mod from this checkout
npm run check                  # parse, validate, type-check and test (see CONTRIBUTING.md)
```

Layout:

| Path | Purpose |
| --- | --- |
| `.claude-plugin/plugin.json` | Plugin manifest. |
| `.claude-plugin/marketplace.json` | Makes this repository installable as a marketplace. |
| `.claude-plugin/icon.png` | Plugin icon, rendered from `assets/icon.svg`. |
| `hooks/register.tsx` | The mod: polling, controls, `/spotify` command, pane rendering. |
| `types/index.d.ts` | The mod's state contract. |
| `scripts/auth.mjs` | One-shot PKCE sign-in helper for the Web API. |
| `scripts/round-cover.js` | AppKit script that rounds the cover art's corners. |
| `tests/pane.test.tsx` | Pane rendering tests across terminal, desktop, VS Code and mobile surfaces. |

## Privacy and security

No analytics, no telemetry. See [SECURITY.md](SECURITY.md) for what the mod stores and where it connects, and how to report a vulnerability.

## Disclaimer

This is an independent project. It is not affiliated with, endorsed by, or sponsored by Spotify. "Spotify" is a trademark of Spotify AB.

## License

[MIT](LICENSE)
