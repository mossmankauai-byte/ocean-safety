#!/usr/bin/env python3
"""Which browser gates a pull request can reach. Used by .github/workflows/dashboard-gates.yml.

    python3 .github/checks/gate-plan.py                      # in the workflow: prints step outputs
    python3 .github/checks/gate-plan.py --files changed.txt  # the same answer for a list of paths
    python3 .github/checks/gate-plan.py --verify scoring served.txt

The browser gates are slow and most pull requests change only static pages, which no gate
opens. So on a pull request a browser gate runs only when a file it reads has changed. Every
other event (the morning schedule, a manual run, a push to a work branch) runs everything, and
so does any pull request this file cannot read with certainty.

INPUTS is the list of what each gate reads from the checkout. It cannot go stale quietly: each
gate runs with read-log.js, which writes down every path the browser asks the gate's own local
server for, and --verify fails the run when one of them is not listed here. A new path can only
start being read through a change to a file that is already listed, and that change runs the gate.

Stdlib only.
"""
import fnmatch
import os
import subprocess
import sys

# A * also crosses folders here (fnmatch), so "icons/*" covers everything under icons/.
INPUTS = {
    # Beach scoring: scoring-check.js serves the checkout and opens /index.html once per island
    # under each fixed condition. Outside hosts are blocked, so this list is all it can read.
    "scoring": [
        "index.html",
        "data/*.js",          # island data, loaded on demand
        "icons/*",            # drawn tab, weather, layer and pin pictures
        "culture/*",
        "assets/fonts/*",
        "api/*",              # asked for and not found: the check runs with no live feed
    ],
    # Gate 1 (dashboard-ops.js) and Gate 4 (config-contract.js): both open /dashboard.html.
    # Gate 1 reads _redirects for the segment routes and opens the store tab, which frames
    # portal-demo/ (portal/ for a named partner). Gate 4 reads partner-config/ from disk.
    "dashboard": [
        "dashboard.html",
        "partner-config/*",
        "_redirects",
        "portal-demo/*",
        "portal/*",
        "assets/amenity/*",
        "assets/flyers/*",
        "assets/hotel-logos/*",
        "assets/stock/*",
        "assets/tour/*",
        "assets/vendor/*",
        "assets/shot-*",
        "assets/oceansafe-favicon.png",
        "assets/town-tab.jpg",
        ".netlify/*",         # Netlify's own script, asked for and not found on a local server
    ],
    # The review pop up of a tour company and its Store dashboard: tests/thanks/run.mjs opens both.
    "thanks": [
        "thanks.html",
        "ph.js",
        "favicon.ico",
        "tests/thanks/*",
        "tests/rentals/*",
        "netlify/functions/tour-report.mjs",
        "netlify/functions/os-detail.mjs",
        "portal/*",
        "portal-demo/*",
        "portal-shop/*",
        "assets/store-tours.js",
        "assets/store-rentals.js",
        "assets/store-flow.js",
        "assets/store-home.js",
        "assets/store-setup.js",
        "assets/store-import.js",
        "netlify/functions/store-import.mjs",
        "netlify/functions/data/store_owner.mjs",
        "tests/setup/*",
        "tests/store-import/*",
        "assets/store-notices.js",
        "assets/rentals.js",
        "assets/fonts/*",
        "api/*",              # the sample's weather and report: asked for and not found
        "assets/vendor/*",
        "icons/*",
    ],
}
# The checks themselves, the golden file, this file and the workflows: a change here runs everything.
EVERYTHING = [".github/*"]


def matches(path, patterns):
    return any(fnmatch.fnmatchcase(path, p) for p in patterns)


def plan(paths):
    """paths: the changed files, or None when they are not known. Returns {gate: (run, why)}."""
    out = {}
    for gate, patterns in INPUTS.items():
        if paths is None:
            out[gate] = (True, "not a pull request, or its files could not be listed")
            continue
        hit = [p for p in paths if matches(p, EVERYTHING)] or [p for p in paths if matches(p, patterns)]
        out[gate] = (bool(hit), hit[0] + (" and %d more" % (len(hit) - 1) if len(hit) > 1 else "") if hit else "none of its inputs changed")
    return out


def changed_on_pull_request():
    """On a pull request the checkout is GitHub's merge commit: first parent the base, second the
    head. Its difference from the first parent is what the pull request changes. Anything else
    (no merge commit, a shallow checkout, a git error) returns None, and None runs everything."""
    if os.environ.get("GITHUB_EVENT_NAME") != "pull_request":
        return None
    try:
        subprocess.run(["git", "rev-parse", "--verify", "--quiet", "HEAD^2"], check=True, capture_output=True)
        res = subprocess.run(["git", "diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD"],
                             check=True, capture_output=True)
    except (OSError, subprocess.CalledProcessError):
        return None
    paths = [p for p in res.stdout.decode("utf-8", "surrogateescape").split("\0") if p]
    return paths or None


def verify(gate, reads_file):
    """Every path the browser asked the gate's local server for must be listed as an input of that
    gate. A missing or empty log fails too: it means the log was not written, not that nothing was read."""
    try:
        asked = sorted({ln.rstrip("\n").lstrip("/") for ln in open(reads_file, encoding="utf-8")} - {""})
    except OSError:
        asked = []
    if not asked:
        print("FAIL · %s gate: no read log at %s, so its input list was not checked" % (gate, reads_file))
        return 1
    stray = [p for p in asked if not matches(p, INPUTS[gate])]
    for p in stray:
        print("FAIL the %s gate asked for %s, and a change to that path alone would not run the gate. "
              "Add it to INPUTS in .github/checks/gate-plan.py." % (gate, p))
    print(("FAIL" if stray else "PASS") + " · %s gate: %d paths read, %d not listed as inputs" % (gate, len(asked), len(stray)))
    return 1 if stray else 0


def main():
    args = sys.argv[1:]
    if args[:1] == ["--verify"]:
        sys.exit(verify(args[1], args[2]))
    if args[:1] == ["--files"]:
        paths = [ln.rstrip("\n") for ln in open(args[1], encoding="utf-8") if ln.strip()]
    else:
        paths = changed_on_pull_request()
    result = plan(paths)
    for gate, (run, why) in result.items():
        print("%s=%s" % (gate, "true" if run else "false"))
        print("%s: %s (%s)" % (gate, "run" if run else "skip", why), file=sys.stderr)
    print("browser=%s" % ("true" if any(run for run, _ in result.values()) else "false"))


if __name__ == "__main__":
    main()
