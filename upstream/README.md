# Optional upstream patch

**You do not need this.** The plugin ships working numbered pagination against
stock Instatic. This directory exists because there is one small thing the CMS
could do that would make the plugin strictly better, and it seemed worth
writing down rather than just complaining about it.

## The gap

`renderLoop()` already holds `data.totalItems` for every loop it renders. The
publisher's own prefetch computes it, and the code comment there says what it
is for:

> `server/publish/loopPrefetch.ts:33`
> `pageNumber` is 1-indexed. `hasMore` enables the infinite-loading sentinel;
> `totalItems` powers the future numeric paginator block.

But it is never emitted. The published markup carries only:

```
data-instatic-loop  data-instatic-loop-page  data-instatic-loop-mode
data-instatic-loop-has-more  data-instatic-loop-page-size
```

and the fragment endpoint drops it too — `server/handlers/cms/loop.ts:169`
returns `jsonResponse({ html, hasMore, pageNumber })`, with `result.totalItems`
in scope on the line above.

Verified against the live site on 2026-08-17:

```console
$ curl -s "https://conduit.wyre.ai/_instatic/loop/Oz1G1FKV5FyxdlFDNKeZP?page=2" \
    | python3 -c "import sys,json;print(sorted(json.load(sys.stdin).keys()))"
['hasMore', 'html', 'pageNumber']
```

So a client that wants to render "1 2 3 … 12" has to *find* the 12. This plugin
does that with an exponential-then-binary search over `hasMore` — O(log n)
requests instead of O(n), seeded from the current page's markup so the common
blog case costs zero or one request. It works, and it is more machinery than
the problem deserves.

## The patch

`0001-emit-loop-total-pages.patch` adds one attribute,
`data-instatic-loop-total`, carrying the derived page count. The plugin reads
it opportunistically (`frontend/lib/dom.ts` → `ATTR_TOTAL`) and skips discovery
entirely when present. No new query, no new request — the number is already in
memory at that point in the render.

The count is derived host-side rather than shipped raw because the host is the
side that knows both `pageSize` and the author's `offset`; making every client
re-derive `ceil((totalItems - offset) / pageSize)` would duplicate that
arithmetic and get it subtly wrong.

## Applying it

```console
$ git -C /path/to/instatic apply /path/to/upstream/0001-emit-loop-total-pages.patch
$ cp upstream/loopTotalPages.test.ts /path/to/instatic/src/__tests__/publisher/
$ cd /path/to/instatic && bun test src/__tests__/publisher/
```

`loopTotalPages.test.ts` is the test that proves the patch: exact page count,
offset subtraction, the empty-listing floor, and a `pageSize: 0` guard against
dividing by zero.

Run against corebunch/instatic @ `6b055cf7` on 2026-08-17:

```console
$ git apply --check --verbose ../upstream/0001-emit-loop-total-pages.patch
Checking patch src/core/publisher/renderLoop.ts...

$ bun test src/__tests__/publisher/loopRender.test.ts
 12 pass  0 fail   45 expect() calls

$ bun test src/__tests__/server/loopPrefetch.test.ts src/__tests__/loops/
 52 pass  0 fail  160 expect() calls

$ bun test src/__tests__/publisher/patchTotalPages.test.ts
 5 pass  0 fail  7 expect() calls
```

The patch was then reverted — this repository's `.instatic/` checkout is
unpatched, and every build and test result reported in the README was produced
against stock Instatic.

## Not included

Adding `totalItems` to the fragment endpoint's JSON would be the natural
companion change, and would help consumers that are not this plugin. It is
deliberately left out to keep the patch to a single reviewable hunk: with the
attribute present, this plugin never calls the endpoint at all.
