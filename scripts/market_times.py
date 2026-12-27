#!/usr/bin/env python3
"""When a farmers market runs, read from its record the one way every page reads it.

A record has the market's day in `day`, or in `days` when several days keep the same hours, with `start_min`
and `end_min`. A day with hours of its own is in `also`: [{"days": [0], "start_min": 600, "end_min": 840}].
The app reads the same fields (mktSlots in index.html), and so does the connector (build_assistant_data.mjs).

Until Dec 26 2026 the pages read `day` alone. Hilo Farmers Market, open every day, was on the pages on Saturday
only, and "farmers markets open today" left it out six days a week.
"""

DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]


def hm(m):
    h, mm = divmod(int(m), 60)
    return f"{(h % 12) or 12}:{mm:02d} {'AM' if h < 12 else 'PM'}"


def week(d):
    """Where a day stands in a week that starts on Monday."""
    return (int(d) + 6) % 7


def slots(p):
    """[(days, start, end)] of one record: the days that share the main hours first, then the others."""
    if p.get("start_min") is None or (p.get("day") is None and not p.get("days")): return []
    rows = [{"days": p.get("days") or [p["day"]], "start_min": p["start_min"], "end_min": p.get("end_min")}] + (p.get("also") or [])
    return [(sorted((int(d) for d in r["days"]), key=week), int(r["start_min"]), r.get("end_min")) for r in rows]


def days(p):
    """Every day the market runs, Monday first."""
    return sorted({d for s in slots(p) for d in s[0]}, key=week)


def on(p, d):
    """(start, end) on one day of the week, or None when the market does not run that day."""
    return next(((a, b) for ds, a, b in slots(p) if d in ds), None)


def span(a, b):
    return hm(a) + (f" to {hm(b)}" if b else "")


def say_days(ds, short=False):
    """'Saturdays', 'Tuesdays and Thursdays', 'Monday to Saturday', 'Every day'. Short: 'Sat', 'Tue and Thu', 'Mon to Sat'."""
    ds = sorted(ds, key=week)
    if len(ds) == 7: return "Every day"
    names = [DAYS[d][:3] if short else DAYS[d] for d in ds]
    if len(ds) > 2 and week(ds[-1]) - week(ds[0]) == len(ds) - 1: return f"{names[0]} to {names[-1]}"
    if not short: names = [n + "s" for n in names]
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def when(p, short=False):
    """'Saturdays, 9:00 AM to 1:00 PM, and Sundays, 10:00 AM to 2:00 PM'. Short: 'Sat, 9 AM to 1 PM, and Sun, 10 AM to 2 PM'."""
    w = ", and ".join(f"{say_days(ds, short)}, {span(a, b)}" for ds, a, b in slots(p))
    return w.replace(":00 ", " ") if short else w


def runs(p):
    """The same after 'It runs': 'on Saturdays, 9:00 AM to 1:00 PM', 'Monday to Saturday, ...', 'every day, ...'."""
    w = when(p)
    if w.startswith("Every day"): return w[0].lower() + w[1:]
    return w if w.startswith(tuple(d + " to " for d in DAYS)) else "on " + w
