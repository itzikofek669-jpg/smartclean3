/**
 * How long opening the app or the website waits for the sign-in server.
 *
 * On every start Firebase asks that server who the saved session belongs to
 * (accounts:lookup), after renewing the session's token when it is over an hour
 * old, and it says nothing about who is signed in until the answers are in. It
 * gives a request that is never answered 30 seconds in a browser and 60 in the
 * app: on a connection that hangs, a signed-in person looked at an empty screen
 * all that time (found 23.12.2026, once in several runs of the website's flows,
 * then reproduced by holding the request back).
 *
 * Cut off here, it is to Firebase a network failure like any other: the saved
 * session stays, nobody is signed out, and it asks again when it next needs to.
 */
export const AUTH_WAIT_MS = 10000;

const ASKS_WHO = /\/accounts:lookup(?:\?|$)|securetoken\.googleapis\.com\/v1\/token/;

/** `real`, giving up on those two questions after `ms`. Every other request goes through as it is. */
export function fetchWithAuthLimit(real: typeof fetch, ms: number = AUTH_WAIT_MS): typeof fetch {
  return ((input: any, init?: any) => {
    const url = String(typeof input === 'string' ? input : input?.url ?? input);
    if (!ASKS_WHO.test(url) || init?.signal) return real(input, init);
    const limit = new AbortController();
    // Not cleared once the answer begins: a server can send its headers and
    // stall after them. Ending a request that is over changes nothing.
    setTimeout(() => limit.abort(), ms);
    return real(input, { ...init, signal: limit.signal });
  }) as typeof fetch;
}

/** For every request from here on. Before the first getAuth / initializeAuth; once. */
export function limitAuthWait(): void {
  const g = globalThis as any;
  if (g.authWaitLimited || typeof g.fetch !== 'function') return;
  g.authWaitLimited = true;
  g.fetch = fetchWithAuthLimit(g.fetch.bind(g));
}
