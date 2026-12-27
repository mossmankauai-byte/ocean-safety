"""Places that look close on a map and have no road between them.

The town, trail, market and activity pages list what is close by in a straight line. Until Dec 26 2026
that made Keʻe the first beach "close to" Kalalau Lookout, 6.4 miles, with its lifeguard hours. The road
up to the lookout and the road out to Keʻe both end at the cliffs, and the drive from one to the other
goes most of the way around Kauaʻi.

A wall is two areas that face each other with no public road across. `apart(a, b)` is true when one
point is in each. The four coordinates of an area are south, north, west, east. The islands do not
overlap, so a point needs no island name.

After a change here: python3 scripts/build_trail_pages.py, build_place_pages.py and build_near_pages.py,
then python3 scripts/live_map.py and python3 scripts/test_close_by.py, which fails on a row that crosses one.
"""

WALLS = [
    # Kauaʻi. Kūhiō Highway ends at Keʻe, Kōkeʻe Road at Puʻu o Kila. The Nā Pali cliffs and the Alakaʻi are between.
    ("kauai", "the North Shore", (22.17, 22.30, -159.62, -159.30), "Kōkeʻe and the west side", (21.85, 22.17, -159.85, -159.55)),
    # Oʻahu. Farrington Highway stops short of Kaʻena Point on both sides, and the road over Kolekole Pass is on Army land.
    ("oahu", "the North Shore", (21.565, 21.75, -158.30, -157.95), "the Waiʻanae coast", (21.33, 21.565, -158.30, -158.11)),
    ("oahu", "Wahiawā", (21.48, 21.565, -158.08, -157.95), "the Waiʻanae coast", (21.33, 21.565, -158.30, -158.11)),
    # Maui. The park has two districts, the summit and Kīpahulu, and no road joins them.
    ("maui", "the top of Haleakalā", (20.69, 20.79, -156.29, -156.13), "Hāna and Kīpahulu", (20.55, 20.95, -156.13, -155.95)),
    # Hawaiʻi Island. The valleys between Pololū and Waipiʻo have no road.
    ("big-island", "Pololū and North Kohala", (20.13, 20.30, -155.95, -155.68), "Waipiʻo and the Hāmākua coast", (19.95, 20.20, -155.65, -155.30)),
    # Hawaiʻi Island. Chain of Craters Road ends at the lava, inside the national park.
    ("big-island", "the national park coast", (19.20, 19.36, -155.30, -155.04), "lower Puna", (19.30, 19.62, -155.03, -154.78)),
]


def _in(p, box):
    return box[0] < p[0] <= box[1] and box[2] <= p[1] < box[3]


def apart(a, b):
    """The wall between two points (lat, lon), or None."""
    for w in WALLS:
        if _in(a, w[2]) and _in(b, w[4]) or _in(a, w[4]) and _in(b, w[2]):
            return w
    return None
