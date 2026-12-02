import sys, importlib
out = sys.argv[1]
for mod, fn in [("p_how","how-it-works"),("p_watch","watch"),("p_pay","how-payments-work"),("p_kiosk","kiosk-and-ai"),("p_over","system-overview")]:
    h = importlib.import_module(mod).HTML
    bad = [c for c in "\u2014\u2013" if c in h]
    assert not bad, (fn, bad)
    open(f"{out}/{fn}.html","w",encoding="utf-8").write(h)
    print(fn, len(h))
