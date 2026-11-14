# Read this first

## Branch boundaries

- `main` is the production app. `ux-portal-prototype` is the prototype app.
- Production bug fixes may be committed and pushed to both branches.
- Land fixes on current `main` first, then apply only those fixes to the prototype.
- Never merge the prototype branch into `main`, or copy prototype features, UI, bundles, or other prototype changes into production.
- When working from the prototype checkout, use a separate worktree based on `origin/main` for production fixes. Rebuild bundles from that branch's own source; do not copy prototype bundles to `main`.
- Inspect branch status and diffs before committing or pushing. Preserve unrelated work.

## Session continuity

- Read `NEXT.md` for production work, `MOBILE_FOCUS_NEXT.md` for mobile Focus work, and any maintained prototype tracker before changing those areas.
- Update the appropriate tracker in the same commit as behavior changes or an immediate follow-up.
- For app changes, run relevant tests and `npm run build`; include generated bundles and bump service-worker caches for user-visible changes.
- Report which branch received each fix and distinguish a successful push from verified live deployment.
