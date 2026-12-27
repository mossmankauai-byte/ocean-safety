"""Places that look close on a map and are a long drive apart.

The town, trail, market and activity pages list what is close by in a straight line. Until Dec 26 2026
that made Keʻe the first beach "close to" Kalalau Lookout, 6.4 miles, with its lifeguard hours. The road
up to the lookout and the road out to Keʻe both end at the cliffs, and the drive from one to the other
goes most of the way around Kauaʻi. The winery at ʻUlupalakua had Big Beach 3 miles away, and the drive
is about 40: no public road goes down that side of Haleakalā.

A wall is two areas that face each other with a mountain, cliffs or a river between, and no public road
across. `apart(a, b)` gives the wall when one point is on each side. A side is one box or more, and the
four numbers of a box are south, north, west, east. The islands do not overlap, so a point needs no
island name.

How the list was drawn up on Dec 26 2026: the drive between every two of our places less than 15 miles
apart was measured on an open road map, and each group where the drive is some two and a half times the
straight line, and nine miles longer or more, got a wall. A detour shorter than that stays on the pages,
which say that the distances are straight lines and the drive is longer.

After a change here: python3 scripts/build_trail_pages.py, build_place_pages.py and build_near_pages.py,
then python3 scripts/live_map.py and python3 scripts/test_close_by.py, which fails on a row that crosses one.
"""

WAILUA_HILLS = [(22.05, 22.13, -159.44, -159.37), (22.02, 22.05, -159.395, -159.365)]
KOKEE = [(22.02, 22.17, -159.72, -159.55)]
SUMMIT = [(20.69, 20.79, -156.29, -156.13)]
WINDWARD = [(21.353, 21.47, -157.87, -157.66), (21.318, 21.353, -157.74, -157.66)]

WALLS = [
    # Kauaʻi. Kūhiō Highway ends at Keʻe, Kōkeʻe Road at Puʻu o Kila. The Nā Pali cliffs and the Alakaʻi are between.
    ("kauai", "the North Shore", [(22.17, 22.30, -159.62, -159.30)], "Kōkeʻe and the west side", [(21.85, 22.17, -159.85, -159.55)]),
    # Kauaʻi. The road to Polihale runs along the shore, below the cliffs that Kōkeʻe Road climbs from Waimea.
    ("kauai", "Polihale", [(22.05, 22.13, -159.80, -159.74)], "Waimea Canyon and Kōkeʻe", KOKEE),
    # Kauaʻi. The trailheads and the falls above Wailua are reached from the east side only.
    ("kauai", "the hills above Wailua", WAILUA_HILLS, "Kīlauea, Princeville and Hanalei", [(22.17, 22.30, -159.62, -159.40)]),
    ("kauai", "the hills above Wailua", WAILUA_HILLS, "Waimea Canyon and Kōkeʻe", KOKEE),
    # Kauaʻi. The Wailua River: one bridge, at the mouth.
    ("kauai", "Wailua Falls", [(22.02, 22.042, -159.395, -159.365)], "the north bank of the Wailua River", [(22.042, 22.13, -159.45, -159.34)]),
    # Kauaʻi. The Hāʻupu ridge.
    ("kauai", "Māhāʻulepū", [(21.885, 21.925, -159.425, -159.395)], "Līhuʻe and Nāwiliwili", [(21.925, 22.00, -159.42, -159.32)]),
    # Oʻahu. Farrington Highway stops short of Kaʻena Point on both sides, and the road over Kolekole Pass is on Army land.
    ("oahu", "the North Shore", [(21.565, 21.75, -158.30, -157.95)], "the Waiʻanae coast", [(21.33, 21.565, -158.30, -158.11)]),
    ("oahu", "Wahiawā", [(21.48, 21.565, -158.08, -157.95)], "the Waiʻanae coast", [(21.33, 21.565, -158.30, -158.11)]),
    # Oʻahu. The Koʻolau cliffs. The Pali and Likelike highways and the H-3 go through, none of them from the top of these valleys and ridges.
    ("oahu", "Mānoa and Tantalus", [(21.295, 21.34, -157.823, -157.775), (21.34, 21.353, -157.805, -157.775)], "the windward side", WINDWARD),
    ("oahu", "the ridges of East Honolulu", [(21.26, 21.318, -157.77, -157.715)], "the windward side", WINDWARD),
    ("oahu", "Pearl City, Mililani and Wahiawā", [(21.40, 21.56, -158.08, -157.90)], "the windward side", [(21.42, 21.65, -157.90, -157.80), (21.56, 21.65, -157.99, -157.90)]),
    ("oahu", "the hills above Pūpūkea", [(21.62, 21.66, -158.03, -157.99)], "Kahuku, Lāʻie and Hauʻula", [(21.55, 21.72, -157.99, -157.88)]),
    # Maui. The park has two districts, the summit and Kīpahulu, and no road joins them.
    ("maui", "the top of Haleakalā", SUMMIT, "Hāna and Kīpahulu", [(20.55, 20.95, -156.13, -155.95)]),
    # Maui. The road to the summit climbs from Pukalani: 24 miles from the gardens in Kula that lie under 5 miles away.
    ("maui", "the top of Haleakalā", SUMMIT, "the rest of Maui", [(20.50, 21.06, -156.72, -156.29), (20.79, 21.06, -156.29, -156.13)]),
    # Maui. No public road goes down from Kula or ʻUlupalakua to the south shore.
    ("maui", "Kula and ʻUlupalakua", [(20.62, 20.80, -156.41, -156.29)], "Kīhei, Wailea and Mākena", [(20.55, 20.775, -156.47, -156.41)]),
    ("maui", "ʻUlupalakua", [(20.62, 20.70, -156.41, -156.38)], "north Kīhei and Māʻalaea", [(20.775, 20.82, -156.53, -156.44)]),
    # Maui. The West Maui Mountains.
    ("maui", "ʻĪao, Wailuku and Waiheʻe", [(20.84, 21.00, -156.56, -156.495)], "West Maui", [(20.805, 21.04, -156.72, -156.56)]),
    ("maui", "ʻĪao Valley", [(20.87, 20.90, -156.56, -156.53)], "Ukumehame", [(20.78, 20.805, -156.62, -156.55)]),
    # Hawaiʻi Island. The valleys between Pololū and Waipiʻo have no road.
    ("big-island", "Pololū and North Kohala", [(20.13, 20.30, -155.95, -155.68)], "Waipiʻo and the Hāmākua coast", [(19.95, 20.20, -155.65, -155.30)]),
    # Hawaiʻi Island. The way from Waimea to Waipiʻo goes round by Honokaʻa.
    ("big-island", "Waimea", [(19.98, 20.06, -155.72, -155.62)], "Waipiʻo", [(20.09, 20.14, -155.62, -155.57)]),
    # Hawaiʻi Island. Chain of Craters Road ends at the lava, inside the national park.
    ("big-island", "the national park coast", [(19.20, 19.36, -155.30, -155.04)], "lower Puna", [(19.30, 19.62, -155.03, -154.78)]),
]


def inside(p, side):
    return any(s < p[0] <= n and w <= p[1] < e for s, n, w, e in side)


def apart(a, b):
    """The wall between two points (lat, lon), or None."""
    for w in WALLS:
        if inside(a, w[2]) and inside(b, w[4]) or inside(a, w[4]) and inside(b, w[2]):
            return w
    return None
