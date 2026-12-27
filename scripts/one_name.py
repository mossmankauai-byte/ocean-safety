#!/usr/bin/env python3
"""One name everywhere: OceanSafe, one word (Nick, December 26, 2026).

Google, Gemini and ChatGPT knew this site under several names, because the pages said one thing, the app
another and the home screen icon a third. This turns the two word form, and the one word form that ends in ty, into
OceanSafe in every page, builder, data file and test. --check stops a branch that would bring one back.

  python3 scripts/one_name.py          rewrite
  python3 scripts/one_name.py --check  list the files that still use the old form, exit 1 if any

Agency names such as Honolulu Ocean Safety are never touched. File names and addresses are left alone, and so
are the pilot terms, which name the company the way it signs.
"""
import pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OLD = re.compile(r"Ocean(?: |&nbsp;|\u00a0)Safe(?!ty)|OceanSafe[t]y(?!\.app)")
LEGAL = {"pilot-agreement.html"}
KINDS = {".html", ".py", ".mjs", ".js", ".json", ".css", ".md", ".txt", ".ics", ".yml", ".webmanifest", ".xml", ".toml"}


def main():
    check = "--check" in sys.argv
    files = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "-z"], cwd=ROOT, capture_output=True, text=True).stdout.split("\0")
    todo = []
    for f in filter(None, files):
        p = ROOT / f
        if p.suffix not in KINDS or f in LEGAL or not p.is_file():
            continue
        old = p.read_bytes().decode("utf-8", "surrogateescape")
        new = OLD.sub("OceanSafe", old)
        if new != old:
            todo.append(f)
            if not check:
                p.write_bytes(new.encode("utf-8", "surrogateescape"))
    print(f"{len(todo)} files {'still use an old name' if check else 'renamed'}")
    if check and todo:
        print("\n".join(todo[:40]))
        sys.exit(1)


if __name__ == "__main__":
    main()
