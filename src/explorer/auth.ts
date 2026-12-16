// "Sign in with Lichess": OAuth with PKCE, which needs no secret and no server.
// The token stays in this browser. No scopes are requested.
const CLIENT_ID = 'chess-opening-coach'
const TOKEN_KEY = 'coach.lichessToken'
const PENDING_KEY = 'coach.oauthPending'

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

const random = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)))

export async function challengeFor(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return base64url(new Uint8Array(digest))
}

const redirectUri = (): string => location.origin + location.pathname

export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY)

export const forgetToken = (): void => localStorage.removeItem(TOKEN_KEY)

export async function signIn(): Promise<void> {
  const verifier = random()
  const state = random()
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ verifier, state }))
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    code_challenge_method: 'S256',
    code_challenge: await challengeFor(verifier),
    state,
  })
  location.assign(`https://lichess.org/oauth?${params}`)
}

/** Completes a sign-in if Lichess has just sent the visitor back. */
export async function finishSignIn(): Promise<string | undefined> {
  const query = new URLSearchParams(location.search)
  if (!query.has('code') && !query.has('error')) return undefined
  const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null')
  sessionStorage.removeItem(PENDING_KEY)
  history.replaceState(null, '', redirectUri())

  if (query.has('error')) return 'Lichess sign-in was cancelled.'
  if (!pending || query.get('state') !== pending.state) return 'Lichess sign-in failed. Please try again.'

  try {
    const response = await fetch('https://lichess.org/api/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: query.get('code')!,
        code_verifier: pending.verifier,
        redirect_uri: redirectUri(),
        client_id: CLIENT_ID,
      }),
    })
    if (!response.ok) throw new Error(String(response.status))
    localStorage.setItem(TOKEN_KEY, (await response.json()).access_token)
    return undefined
  } catch {
    return 'Lichess sign-in failed. Please try again.'
  }
}

export async function signOut(): Promise<void> {
  const token = getToken()
  forgetToken()
  if (token) {
    await fetch('https://lichess.org/api/token', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {})
  }
}
