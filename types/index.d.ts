export type Track = {
  // Where the numbers came from: the desktop app, the Web API, or neither.
  source: 'app' | 'web' | 'none'
  isPlaying: boolean
  isShuffling: boolean
  isRepeating: boolean
  title: string
  artist: string
  album: string
  positionSec: number
  durationSec: number
  // The cover art as a PNG file the mod saved, or '' when there is none.
  artFile: string
  // Changes whenever the file under the same path holds a new picture.
  artGen: number
  // A short line for the person when there is nothing to show or something to fix.
  note: string
}

declare module 'claude-code' {
  interface PluginState {
    'spotify-player': { track: Shaped<Track> }
  }
}
