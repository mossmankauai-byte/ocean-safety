# Rolling back oceansafety.app

Netlify deploys `main` of this repo about a minute after a push. The service worker
(`sw.js`) keeps returning visitors on the cached build until `CACHE_VERSION` changes, so
every rollback also needs a new, higher `CACHE_VERSION`. Never go backward: a lower
version is the stale build trap noted at the top of `sw.js`.

## 1. A bad change, worker fine (the usual case)

1. On GitHub, open the merged pull request and press **Revert**. That opens a revert PR.
2. In that PR, set `CACHE_VERSION` in `sw.js` to the next number with a note, for example
   `v432-2026-12-10-revert-forecast`.
3. Merge it once the gates check passes. Live in about a minute; visitors get it on their
   next launch.

From a terminal instead:

    git checkout main && git pull
    git revert --no-edit <merge sha>
    # bump CACHE_VERSION in sw.js to the next number
    git commit -am "Revert <what>, sw <new version>"
    git push

Faster option, no code: Netlify dashboard, Deploys, pick the last good deploy, **Publish
deploy**. That pins the site to the old build until the next push to `main`, so still do
the revert above before anyone merges again.

## 2. The worker itself is broken

Signs: the app will not load for returning visitors, or a revert does not reach them.

1. Copy `tools/rollback/sw-killswitch.js` over `sw.js` and push to `main`.
2. Wait about 24 hours. Browsers check for a new worker on each page load and at least
   once a day, so stragglers take that long.
3. Put the real `sw.js` back with a new, higher `CACHE_VERSION` and push.

## 3. Check it worked

- `https://ocean-safety.netlify.app/sw.js` shows the new `CACHE_VERSION` (this avoids any
  home router that intercepts `oceansafety.app`).
- Open a beach sheet in a private window.
- Run the gates by hand: Actions, Dashboard gates, Run workflow.

## Drill log

| Date | What | Time to live |
|---|---|---|
| | | |
