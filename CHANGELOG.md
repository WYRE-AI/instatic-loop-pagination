# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-08-17

### Added

- Numbered pagination for Instatic `base.loop` nodes running in
  `pagination: 'infinite'` mode. Emits `‹ Previous 1 2 3 … 12 Next ›` in place
  of the host's "Load more" button.
- Page links target `?loop_<loopNodeId>_page=N`, the query parameter Instatic's
  publisher already resolves server-side. Page 2..N are therefore real,
  distinct, server-rendered URLs rather than a client-side content swap.
- Page-count discovery: an exponential probe followed by a binary search over
  the existing `/_instatic/loop/<loopId>` endpoint's `hasMore` flag, since
  neither the published markup nor that endpoint reports a total. O(log n)
  requests, seeded from the current render — zero requests when the reader is
  already on the last page, one on a two-page listing.
- `data-instatic-loop-total` is read opportunistically and skips discovery
  entirely. Stock Instatic does not emit it; `upstream/` carries an optional,
  verified patch that makes it do so.
- Discovered page counts cached in `sessionStorage` with a configurable TTL
  (`data-cache-seconds`, default 300, `0` to disable). Truncated counts are
  never cached.
- Accessible pager markup: `<nav>` landmark with a configurable `aria-label`,
  list semantics, `aria-current="page"` on the active page, real `<a href>` for
  every enabled control, `aria-label="Page N"` on numeric links (WCAG 2.5.3),
  non-focusable `<span aria-disabled="true">` for unavailable Previous/Next,
  and an `aria-hidden` ellipsis.
- Configuration via `data-*` attributes on the injected `<script>` tag:
  `data-label`, `data-window`, `data-previous-label`, `data-next-label`,
  `data-loops`, `data-max-pages`, `data-cache-seconds`, `data-endpoint`. All
  values fall back to defaults when malformed or out of range.
- Theme-agnostic stylesheet driven by `--instatic-pager-*` custom properties,
  sized in `em` and coloured from `currentColor`, with a
  `prefers-reduced-motion` guard and a focus ring that is never removed.
- Host "Load more" suppression with four independent defences: flipping
  `data-instatic-loop-has-more`, removing an already-attached button, a
  `MutationObserver` for one attached later, and a CSS rule scoped to
  `[data-instatic-pager-managed]` so the failure mode is "host behaviour
  unchanged" rather than "no way to reach page 2".
- 115 unit tests across 9 files covering the windowing rules, discovery probe
  counts and truncation, markup accessibility and HTML-injection safety, URL
  construction against the host's parameter contract, config coercion, cache
  expiry and corruption, DOM takeover, and the full controller flow including
  discovery failure and hostile storage.
- `bun run setup` vendors a pinned Instatic checkout (`6b055cf7`), since
  `@instatic/plugin-sdk` is not published to npm and the `instatic-plugin` CLI
  only exists inside the CMS repository.

### Notes

- Requires exactly one permission: `frontend.assets`.
- Asset injection is site-wide, which lifts `script-src` to `'self'` on every
  published page. See README → Permissions.
- The pager markup itself requires JavaScript; the pages it links to do not.
- Built and tested against corebunch/instatic `6b055cf7` (v0.0.16). Not yet
  installed into a running Instatic instance.

[Unreleased]: https://github.com/WYRE-AI/instatic-loop-pagination/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/WYRE-AI/instatic-loop-pagination/releases/tag/v0.1.0
