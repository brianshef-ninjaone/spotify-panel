// One-shot Spotify sign-in for the spotify-player mod (Authorization Code with PKCE).
//
// Usage: node auth.mjs <clientId> <port>
//
// It starts a server on 127.0.0.1 only, opens Spotify's consent page in the browser,
// waits for the redirect to http://127.0.0.1:<port>/callback, swaps the code for tokens,
// prints them as one line of JSON on stdout, and exits. There is no client secret:
// PKCE needs none. The redirect URI must be registered on the Spotify developer app.
import { createServer } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'

const [clientId, port] = process.argv.slice(2)
if (!clientId || !port) {
  console.log(JSON.stringify({ error: 'usage: auth.mjs <clientId> <port>' }))
  process.exit(0)
}

const redirect = `http://127.0.0.1:${port}/callback`
const verifier = randomBytes(48).toString('base64url')
const challenge = createHash('sha256').update(verifier).digest('base64url')
const state = randomBytes(8).toString('hex')

const authorizeUrl =
  'https://accounts.spotify.com/authorize?' +
  new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirect,
    code_challenge_method: 'S256',
    code_challenge: challenge,
    state,
    scope: 'user-read-playback-state user-modify-playback-state',
  })

const finish = payload => {
  console.log(JSON.stringify(payload))
  process.exit(0)
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', redirect)
  if (url.pathname !== '/callback') {
    res.statusCode = 404
    res.end()
    return
  }
  const code = url.searchParams.get('code')
  if (url.searchParams.get('state') !== state || !code) {
    res.end('Spotify sign-in failed. You can close this tab.')
    finish({ error: url.searchParams.get('error') ?? 'state mismatch' })
    return
  }
  try {
    const reply = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirect,
        client_id: clientId,
        code_verifier: verifier,
      }),
    })
    const tokens = await reply.json()
    res.end('Spotify is connected. You can close this tab and go back to Claude.')
    finish(tokens)
  } catch (error) {
    res.end('Spotify sign-in failed. You can close this tab.')
    finish({ error: String(error) })
  }
})

server.listen(Number(port), '127.0.0.1', () => {
  execFile('open', [authorizeUrl])
})

setTimeout(() => finish({ error: 'timed out waiting for the browser' }), 240000)
