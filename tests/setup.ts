/**
 * Test preload — registers a DOM into the global scope.
 *
 * The runtime is browser code, so `dom.test.ts` and `controller.test.ts` need
 * real `document`, `Element` and `MutationObserver` implementations. Wired in
 * via `bunfig.toml` → `[test] preload`.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'

GlobalRegistrator.register()
