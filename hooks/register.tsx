import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Track } from '../types'

// A mini Spotify player in a pane, drawn after Spotify's own macOS miniplayer: a dark card
// with the cover art, title and artist, a thin progress bar with times, and a row of
// controls with a white play button and green shuffle and repeat when they are on.
//
// Source order, each poll: the Spotify desktop app (AppleScript, no sign-in), then the
// Spotify Web API once the person has run `/spotify auth <client id>`. Controls go to
// whichever source the last poll read.

const PANE = 'spotify-player'
const POLL_MS = 3000
// The redirect URI to register on the Spotify developer app: http://127.0.0.1:8898/callback
const AUTH_PORT = 8898

// Spotify's own palette.
const BG = '#121212'
const CARD = '#282828'
const TRACK = '#4D4D4D'
const WHITE = '#FFFFFF'
const MUTED = '#B3B3B3'
const GREEN = '#1DB954'

type Auth = {
  clientId: string
  refresh: string
  access?: string
  expiresAt?: number
}

const empty: Track = {
  source: 'none',
  isPlaying: false,
  isShuffling: false,
  isRepeating: false,
  title: '',
  artist: '',
  album: '',
  positionSec: 0,
  durationSec: 0,
  artFile: '',
  artGen: 0,
  note: 'Press Play in Spotify, or run /spotify to refresh.',
}

// Change the tag when Track's fields change: it declines what an earlier version stored.
const track = atom({ plugin: 'spotify-player', key: 'track' } as const, empty, {
  shape: 'track-2',
})

// `application "Spotify" is running` does not launch the app; the `tell` below it would.
// `round` inside the tell fails with -1700, so numbers go out as text and JS rounds them.
const READ_SCRIPT = [
  'if application "Spotify" is running then',
  '  tell application "Spotify"',
  '    set s to player state as string',
  '    if s is "stopped" then return "stopped"',
  '    set t to current track',
  '    set u to ""',
  '    try',
  '      set u to artwork url of t',
  '    end try',
  '    return s & linefeed & (name of t) & linefeed & (artist of t) & linefeed & (album of t) & linefeed & (player position as string) & linefeed & ((duration of t) as string) & linefeed & (shuffling as string) & linefeed & (repeating as string) & linefeed & u',
  '  end tell',
  'else',
  '  return "notrunning"',
  'end if',
].join('\n')

const APP_STATEMENT = {
  playpause: 'playpause',
  next: 'next track',
  previous: 'previous track',
  shuffle: 'set shuffling to not shuffling',
  repeat: 'set repeating to not repeating',
} as const

type Action = keyof typeof APP_STATEMENT

type Engine = EngineInterface

const clock = (sec: number) => {
  const whole = Math.max(0, Math.round(sec))
  const s = String(whole % 60).padStart(2, '0')

  return `${Math.floor(whole / 60)}:${s}`
}

// AppleScript prints numbers in the person's locale, so "60.2" may arrive as "60,2".
const seconds = (text: string | undefined) => Number((text ?? '').replace(',', '.')) || 0

// What one source saw: the track (without its cover file yet), the cover's URL, a note.
type Read = { track: Track | null; artUrl: string; note: string }

async function readApp($: Engine): Promise<Read> {
  const run = await $.process.run(['osascript', '-e', READ_SCRIPT], {
    timeoutMs: 5000,
  })

  if (run.exitCode !== 0) {
    // -1743 is macOS refusing Automation access: the person has to allow it once.
    const note = run.stderr.includes('-1743')
      ? 'Allow Claude to control Spotify: System Settings > Privacy & Security > Automation.'
      : `The Spotify app did not answer: ${run.stderr.trim().split('\n')[0]?.slice(0, 120) ?? 'no detail'}`

    return { track: null, artUrl: '', note }
  }

  const out = run.stdout.trim()
  if (out === 'notrunning') {
    return { track: null, artUrl: '', note: 'The Spotify app is not running.' }
  }
  if (out === 'stopped') {
    return { track: null, artUrl: '', note: 'The Spotify app is open but stopped.' }
  }

  const [state, title, artist, album, position, duration, shuffling, repeating, artUrl] =
    out.split('\n')

  return {
    track: {
      source: 'app',
      isPlaying: state === 'playing',
      isShuffling: shuffling === 'true',
      isRepeating: repeating === 'true',
      title: title ?? '',
      artist: artist ?? '',
      album: album ?? '',
      positionSec: seconds(position),
      durationSec: seconds(duration) / 1000,
      artFile: '',
      artGen: 0,
      note: '',
    },
    artUrl: artUrl ?? '',
    note: '',
  }
}

// The access token, refreshed when it is about to lapse; null when never signed in.
async function accessToken($: Engine): Promise<string | null> {
  const auth = (await $.store.get('auth')) as Auth | undefined
  if (!auth?.refresh) return null

  const now = await $.clock.now()
  if (auth.access && (auth.expiresAt ?? 0) > now + 30000) return auth.access

  const reply = await $.http.fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body:
      'grant_type=refresh_token' +
      `&refresh_token=${encodeURIComponent(auth.refresh)}` +
      `&client_id=${encodeURIComponent(auth.clientId)}`,
  })
  if (!reply.ok) return null

  const fresh = JSON.parse(reply.text) as {
    access_token: string
    expires_in: number
    refresh_token?: string
  }
  const saved: Auth = {
    ...auth,
    access: fresh.access_token,
    expiresAt: now + fresh.expires_in * 1000,
    refresh: fresh.refresh_token ?? auth.refresh,
  }
  await $.store.set('auth', saved)

  return saved.access ?? null
}

async function readWeb($: Engine): Promise<Read> {
  const token = await accessToken($)
  if (!token) {
    return {
      track: null,
      artUrl: '',
      note: 'Not signed in to the Web API: run /spotify auth <client id>.',
    }
  }

  const reply = await $.http.fetch('https://api.spotify.com/v1/me/player', {
    headers: { authorization: `Bearer ${token}` },
  })
  if (reply.status === 204) {
    return { track: null, artUrl: '', note: 'Nothing is playing on any Spotify device.' }
  }
  if (!reply.ok) {
    return { track: null, artUrl: '', note: `Spotify's Web API answered ${reply.status}.` }
  }

  const data = JSON.parse(reply.text) as {
    is_playing: boolean
    shuffle_state?: boolean
    repeat_state?: string
    progress_ms: number | null
    item: {
      name: string
      duration_ms: number
      artists?: { name: string }[]
      album?: { name: string; images?: { url: string }[] }
      show?: { name: string; images?: { url: string }[] }
    } | null
  }
  if (!data.item) {
    return { track: null, artUrl: '', note: 'Nothing is playing on any Spotify device.' }
  }

  return {
    track: {
      source: 'web',
      isPlaying: data.is_playing,
      isShuffling: data.shuffle_state === true,
      isRepeating: data.repeat_state !== undefined && data.repeat_state !== 'off',
      title: data.item.name,
      artist: data.item.artists?.map(one => one.name).join(', ') ?? data.item.show?.name ?? '',
      album: data.item.album?.name ?? '',
      positionSec: (data.progress_ms ?? 0) / 1000,
      durationSec: data.item.duration_ms / 1000,
      artFile: '',
      artGen: 0,
      note: '',
    },
    artUrl: data.item.album?.images?.[0]?.url ?? data.item.show?.images?.[0]?.url ?? '',
    note: '',
  }
}

// The cover is fetched once per track, squared to 192px, given Spotify's rounded corners by a
// small AppKit script, and held here as base64: the desktop app draws an Image from bytes
// the mod hands it, not from a path. The atom holds only that a cover exists and which one.
let coverUrl = ''
let coverGen = 0
let coverB64 = ''

async function cover($: Engine, url: string): Promise<{ file: string; gen: number }> {
  const env = await $.process.hookEnv()
  const dir = env.CLAUDE_PLUGIN_DATA
  const root = env.CLAUDE_PLUGIN_ROOT
  if (!url || !dir || !root) return { file: '', gen: 0 }

  const file = `${dir}/cover.png`
  if (url === coverUrl && coverB64 !== '') return { file, gen: coverGen }

  const jpg = `${dir}/cover.jpg`
  const square = `${dir}/cover-square.png`
  const fetched = await $.process.run(['curl', '-sL', '--max-time', '8', '-o', jpg, url], {
    timeoutMs: 12000,
  })
  if (fetched.exitCode !== 0) return { file: '', gen: 0 }

  const made = await $.process.run(['sips', '-Z', '192', '-s', 'format', 'png', jpg, '--out', square], {
    timeoutMs: 8000,
  })
  if (made.exitCode !== 0) return { file: '', gen: 0 }

  // A failure here leaves the square cover, which is still a cover.
  const rounded = await $.process.run(
    ['osascript', '-l', 'JavaScript', `${root}/scripts/round-cover.js`, square, file, '192', '22'],
    { timeoutMs: 10000 },
  )
  const finished = rounded.exitCode === 0 && rounded.stdout.trim() === 'ok' ? file : square

  const encoded = await $.process.run(['base64', '-i', finished], { timeoutMs: 5000 })
  if (encoded.exitCode !== 0) return { file: '', gen: 0 }

  coverB64 = encoded.stdout.replace(/\s+/g, '')
  coverUrl = url
  coverGen += 1

  return { file, gen: coverGen }
}

async function poll($: Engine) {
  const app = await readApp($)
  const web = app.track ? null : await readWeb($)
  const found = app.track ? app : web?.track ? web : null
  // The app's note says what to fix there; the Web API's says how to sign in. Show the
  // app's first, and the Web API's only when it has more to say than "not signed in".
  const note =
    web?.track === null && web.note.startsWith('Not signed in')
      ? app.note || web.note
      : app.note || web?.note || ''

  if (!found?.track) {
    await update($, track, () => ({ ...empty, note }))
    return
  }

  const art = await cover($, found.artUrl)
  const next: Track = { ...found.track, artFile: art.file, artGen: art.gen }
  await update($, track, () => next)
}

async function controlApp($: Engine, action: Action): Promise<boolean> {
  const run = await $.process.run(
    [
      'osascript',
      '-e',
      'if application "Spotify" is running then\n' +
        '  tell application "Spotify"\n' +
        `    ${APP_STATEMENT[action]}\n` +
        '  end tell\n' +
        '  return "ok"\n' +
        'end if\n' +
        'return "none"',
    ],
    { timeoutMs: 5000 },
  )

  return run.exitCode === 0 && run.stdout.trim() === 'ok'
}

async function controlWeb($: Engine, action: Action, now: Track): Promise<string> {
  const token = await accessToken($)
  if (!token) return 'Not signed in to the Web API: run /spotify auth <client id>.'

  const base = 'https://api.spotify.com/v1/me/player'
  const call =
    action === 'playpause'
      ? { url: `${base}/${now.isPlaying ? 'pause' : 'play'}`, method: 'PUT' }
      : action === 'shuffle'
        ? { url: `${base}/shuffle?state=${!now.isShuffling}`, method: 'PUT' }
        : action === 'repeat'
          ? { url: `${base}/repeat?state=${now.isRepeating ? 'off' : 'context'}`, method: 'PUT' }
          : { url: `${base}/${action}`, method: 'POST' }
  const reply = await $.http.fetch(call.url, {
    method: call.method,
    headers: { authorization: `Bearer ${token}`, 'content-length': '0' },
  })
  if (reply.ok) return ''

  return reply.status === 403
    ? 'Spotify only lets Premium accounts control playback through the Web API.'
    : `Spotify's Web API answered ${reply.status}.`
}

async function control($: Engine, action: Action) {
  const now = await read($, track)
  let note = ''

  if (now.source === 'web') {
    note = await controlWeb($, action, now)
  } else if (!(await controlApp($, action))) {
    note = await controlWeb($, action, now)
  }

  await poll($)
  if (note) await update($, track, one => ({ ...one, note }))
}

// One timer at a time, and a failed poll never ends it (a refused period ends the interval).
let timer: { cancel: () => void } | undefined
let isPolling = false

async function tick($: Engine) {
  if (isPolling) return
  isPolling = true
  try {
    await poll($)
  } catch {
    // The next period tries again.
  } finally {
    isPolling = false
  }
}

// Polls only once the pane has been opened.
async function start($: Engine) {
  if (!timer) timer = $.clock.every(POLL_MS, () => tick($))
  await tick($)
}

const svg = (viewBox: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`

const stroke = (color: string) =>
  `fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`

// Hand-drawn glyphs in one family: 2px rounded strokes for the toggles, solid shapes for transport.
const ICON = {
  shuffle: (color: string) =>
    svg(
      '0 0 24 24',
      `<path ${stroke(color)} d="M3 7h3c2.5 0 4 1.5 5.5 4s3 4 5.5 4h3M3 17h3c1.7 0 3-.8 4-2.2M14 8.6C15 7.6 16 7 17.5 7H20M18 4l3 3-3 3M18 12l3 3-3 3"/>`,
    ),
  repeat: (color: string) =>
    svg('0 0 24 24', `<path ${stroke(color)} d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>`),
  previous: svg('0 0 24 24', `<path fill="${WHITE}" d="M6 5h2v14H6zM20 5v14L9 12z"/>`),
  next: svg('0 0 24 24', `<path fill="${WHITE}" d="M16 5h2v14h-2zM4 5v14l11-7z"/>`),
  play: svg(
    '0 0 48 48',
    `<circle cx="24" cy="24" r="24" fill="${WHITE}"/><path fill="#000" d="M19 15.5v17a1 1 0 0 0 1.5.87l14-8.5a1 1 0 0 0 0-1.74l-14-8.5A1 1 0 0 0 19 15.5z"/>`,
  ),
  pause: svg(
    '0 0 48 48',
    `<circle cx="24" cy="24" r="24" fill="${WHITE}"/><rect x="16" y="15" width="6" height="18" rx="1.5" fill="#000"/><rect x="26" y="15" width="6" height="18" rx="1.5" fill="#000"/>`,
  ),
  note: svg(
    '0 0 24 24',
    `<path fill="none" stroke="${MUTED}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM19 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z"/>`,
  ),
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'spotify',
      description: 'Open the Spotify pane. Also: auth <client id>, play, next, prev, logout',
    })

    return next(e)
  })

  on('command.run', { command: 'spotify' }, async ($, e) => {
    const [word = '', arg = ''] = e.args.trim().split(/\s+/)

    if (word === 'play' || word === 'pause') {
      await control($, 'playpause')
      return { text: 'Toggled play and pause.' }
    }
    if (word === 'next' || word === 'prev') {
      await control($, word === 'next' ? 'next' : 'previous')
      return { text: word === 'next' ? 'Skipped to the next track.' : 'Back to the previous track.' }
    }
    if (word === 'logout') {
      await $.store.delete('auth')
      return { text: 'Signed out of the Spotify Web API. The desktop app needs no sign-in.' }
    }

    if (word === 'auth') {
      const saved = (await $.store.get('auth')) as Auth | undefined
      const clientId = arg || saved?.clientId || ''

      if (!/^[A-Za-z0-9]{16,64}$/.test(clientId)) {
        return {
          text:
            'To sign in to the Web API, make a free app at developer.spotify.com/dashboard, ' +
            `add the redirect URI http://127.0.0.1:${AUTH_PORT}/callback, then run /spotify auth <client id>. ` +
            'The client id is public; there is no secret to enter.',
        }
      }

      const env = await $.process.hookEnv()
      const run = await $.process.run(
        [
          '/bin/zsh',
          '-lc',
          'exec node "$0" "$@"',
          `${env.CLAUDE_PLUGIN_ROOT}/scripts/auth.mjs`,
          clientId,
          String(AUTH_PORT),
        ],
        { timeoutMs: 260000 },
      )

      let tokens: { refresh_token?: string; access_token?: string; expires_in?: number; error?: string }
      try {
        tokens = JSON.parse(run.stdout.trim().split('\n').pop() ?? '{}')
      } catch {
        return { text: `Sign-in did not finish: ${run.stderr.slice(0, 200) || 'no answer from the helper'}` }
      }
      if (!tokens.refresh_token) {
        return { text: `Sign-in did not finish: ${tokens.error ?? 'no token came back'}` }
      }

      const now = await $.clock.now()
      await $.store.set('auth', {
        clientId,
        refresh: tokens.refresh_token,
        access: tokens.access_token,
        expiresAt: now + (tokens.expires_in ?? 3600) * 1000,
      } satisfies Auth)
      await poll($)

      return { text: 'Spotify Web API connected. It is the fallback when the desktop app is closed.' }
    }

    await $.ui.open({ id: PANE, title: 'Spotify' })
    await start($)

    return { text: 'Spotify pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button, Image } = ui
    // Only some surfaces draw an Svg (the desktop does). Where there is none, a Button keeps
    // its words and the icon is left out, so the controls stay usable and named.
    const Svg = 'Svg' in ui ? ui.Svg : undefined
    const icon = (source: string, alt: string, size: number) =>
      Svg ? <Svg source={source} alt={alt} width={size} height={size} /> : null
    const now = await read($, track)
    const hasTrack = now.title !== ''
    const percent = now.durationSec > 0 ? Math.min(100, Math.round((now.positionSec / now.durationSec) * 100)) : 0

    // A rounded bar is an Svg: a Box has no corner radius. It is drawn at its own width and
    // the surface shrinks it to the pane, ends and all, so the width here is a guess.
    const barWidth = Math.max(160, Math.round((e.props.bodyColumns ?? 40) * 8))
    const fillWidth = Math.round((barWidth * percent) / 100)
    const bar = svg(
      `0 0 ${barWidth} 6`,
      `<rect width="${barWidth}" height="6" rx="3" fill="${TRACK}"/>` +
        (fillWidth > 0 ? `<rect width="${Math.max(6, fillWidth)}" height="6" rx="3" fill="${WHITE}"/>` : ''),
    )

    return (
      <Box flexDirection="column" backgroundColor={BG} padding="md" gap="md">
        <Box gap="md" alignItems="center">
          {now.artFile !== '' && coverB64 !== '' ? (
            <Image
              key={`cover-${now.artGen}`}
              source={{ png: coverB64 }}
              columns={14}
              rows={7}
              alt={`Cover art for ${now.album}`}
            />
          ) : (
            <Box width={14} height={7} backgroundColor={CARD} alignItems="center" justifyContent="center">
              {icon(ICON.note, 'No cover art', 32) ?? <Text color={MUTED}>No cover</Text>}
            </Box>
          )}
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            {hasTrack ? (
              <Box flexDirection="column">
                <Text bold color={WHITE} size="body" wrap="truncate">
                  {now.title}
                </Text>
                <Text color={MUTED} size="footnote" wrap="truncate">
                  {now.artist}
                </Text>
              </Box>
            ) : (
              <Text color={MUTED}>Nothing playing</Text>
            )}
          </Box>
        </Box>
        {hasTrack && now.durationSec > 0 && (
          <Box flexDirection="column">
            {Svg ? (
              <Svg source={bar} alt={`${clock(now.positionSec)} of ${clock(now.durationSec)}`} />
            ) : (
              <Box width="100%" height={0.3} backgroundColor={TRACK}>
                <Box width={`${percent}%`} height={0.3} backgroundColor={WHITE} />
              </Box>
            )}
            <Box justifyContent="space-between">
              <Text color={MUTED} size="caption" tabular>
                {clock(now.positionSec)}
              </Text>
              <Text color={MUTED} size="caption" tabular>
                {clock(now.durationSec)}
              </Text>
            </Box>
          </Box>
        )}
        <Box justifyContent="center" alignItems="center" gap="md">
          <Button key="shuffle" plain label={now.isShuffling ? 'Shuffle: on' : 'Shuffle: off'} onPress={() => control($, 'shuffle')}>
            {icon(ICON.shuffle(now.isShuffling ? GREEN : MUTED), 'Shuffle', 22)}
          </Button>
          <Button key="previous" plain label="Previous" onPress={() => control($, 'previous')}>
            {icon(ICON.previous, 'Previous', 24)}
          </Button>
          <Button key="playpause" plain label={now.isPlaying ? 'Pause' : 'Play'} onPress={() => control($, 'playpause')}>
            {icon(now.isPlaying ? ICON.pause : ICON.play, now.isPlaying ? 'Pause' : 'Play', 44)}
          </Button>
          <Button key="next" plain label="Next" onPress={() => control($, 'next')}>
            {icon(ICON.next, 'Next', 24)}
          </Button>
          <Button key="repeat" plain label={now.isRepeating ? 'Repeat: on' : 'Repeat: off'} onPress={() => control($, 'repeat')}>
            {icon(ICON.repeat(now.isRepeating ? GREEN : MUTED), 'Repeat', 22)}
          </Button>
        </Box>
        {now.source === 'web' && (
          <Text color={MUTED} size="caption">
            via Spotify Web API
          </Text>
        )}
        {now.note !== '' && (
          <Text color={MUTED} size="caption">
            {now.note}
          </Text>
        )}
      </Box>
    )
  })
}
