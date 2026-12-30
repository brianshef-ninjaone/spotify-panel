import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'spotify-player',
  component: 'Pane',
  requestId: 'spotify-player',
  props: {
    title: 'Spotify',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const PLAYING = {
  source: 'app',
  isPlaying: true,
  isShuffling: true,
  isRepeating: false,
  title: 'Blue in Green',
  artist: 'Miles Davis',
  album: 'Kind of Blue',
  positionSec: 75,
  durationSec: 337,
  artFile: '',
  artGen: 0,
  note: '',
} as const

test('the pane shows the track and a Pause button, on every surface', async ($, on) => {
  on('state.get', () => ({
    value: { value: { shape: 'track-2', value: PLAYING }, version: 1 },
  }))

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.find({ type: 'Text', text: /Blue in Green/ }))?.text).toBe('Blue in Green')
    expect((await ui.find({ type: 'Text', text: /Miles Davis/ }))?.text).toBe('Miles Davis')
    expect((await ui.find({ type: 'Text', text: /1:15/ }))?.text).toBe('1:15')
    expect((await ui.find({ type: 'Text', text: /5:37/ }))?.text).toBe('5:37')
    expect(await ui.find({ type: 'Button', key: 'shuffle' })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'next' })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'playpause' })).toBeTruthy()
    await ui.unmount()
  }
})

test('with nothing playing the pane says so and offers Play', async ($, on) => {
  on('state.get', () => ({ value: { value: undefined, version: 0 } }))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect((await ui.find({ type: 'Text', text: /Nothing playing/ }))?.text).toBe('Nothing playing')
  expect(await ui.find({ type: 'Button', key: 'playpause' })).toBeTruthy()
  await ui.unmount()
})

test('a value an earlier version stored is declined', async ($, on) => {
  on('state.get', () => ({
    value: { value: { shape: 'track-1', value: { name: 'old' } }, version: 1 },
  }))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect((await ui.find({ type: 'Text', text: /Nothing playing/ }))?.text).toBe('Nothing playing')
  await ui.unmount()
})
