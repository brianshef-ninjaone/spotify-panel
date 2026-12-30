# Security policy

## What this mod handles

- **Spotify Web API tokens.** After `/spotify auth`, an access token and a refresh token are
  stored in the mod's own `$.store` on your machine. They are sent only to
  `accounts.spotify.com` and `api.spotify.com`.
- **No client secret.** Sign-in uses the PKCE flow with a public client id. There is nothing
  secret to put in this repository or into a prompt.
- **Local listener.** `scripts/auth.mjs` listens on `127.0.0.1` only, for up to 240 seconds,
  during sign-in, then exits.
- **Local automation.** On macOS the mod sends AppleScript to the Spotify app. The first
  time, macOS asks whether to let Claude control Spotify.

## Reporting a vulnerability

Please use GitHub's private vulnerability reporting for this repository
(Security tab, "Report a vulnerability"). Do not open a public issue for a security problem.
