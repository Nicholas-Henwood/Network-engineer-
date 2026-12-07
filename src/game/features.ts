/**
 * Build-time feature flags. A flag that is false removes its code from the bundle.
 *
 * FEATURE_WALKABLE: the first-person walkable world (Phase 4, desktop only). It must never
 * unlock content: every mission stays fully playable in the 2.5D navigation stack.
 */
export const FEATURE_WALKABLE: boolean = __FEATURE_WALKABLE__;

/** True only in the end-to-end test build, which adds a read-only test hook. */
export const E2E_BUILD: boolean = __E2E__;
