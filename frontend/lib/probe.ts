/**
 * The one network call this plugin makes.
 *
 * Content is never fetched: page N is a real server-rendered URL and the
 * browser navigates to it. The only thing the client cannot see is HOW MANY
 * pages exist, so the host's existing loop fragment endpoint is used purely as
 * a counting oracle — we ask for a page and keep nothing but its `hasMore`
 * flag.
 *
 * `GET /_instatic/loop/<loopId>?page=N` answers `{ html, hasMore, pageNumber }`
 * (`server/handlers/cms/loop.ts`). It is same-origin and serves published
 * content; `credentials: 'same-origin'` matches the host's own runtime so a
 * site behind session auth behaves identically.
 *
 * The endpoint rejects loops that are not in `pagination: 'infinite'` mode
 * with a 400, which surfaces here as a `ProbeError` — see README →
 * "Requirements" for why the loop must stay in infinite mode.
 */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export class ProbeError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'ProbeError'
  }
}

/** Ask the server whether any page exists after the requested one. */
export async function probeHasMore(url: string, fetchImpl: FetchLike): Promise<boolean> {
  const response = await fetchImpl(url, {
    headers: { accept: 'application/json' },
    credentials: 'same-origin',
  })
  if (!response.ok) {
    throw new ProbeError(`Loop fragment request failed with ${response.status}`, response.status)
  }

  const body: unknown = await response.json()
  if (typeof body !== 'object' || body === null) {
    throw new ProbeError('Loop fragment response was not an object')
  }
  return (body as Record<string, unknown>).hasMore === true
}
