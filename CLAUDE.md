# OceanSafe site

Claude Code reads this file automatically, including every headless run the
click-to-edit editor spawns (`tools/editor/serve.mjs`). It is the shared brief:
whoever is editing, their Claude gets the same rules.

## The files here

Single-file HTML. `index.html` and `dashboard.html` are each several hundred KB
with their CSS and JS inline. Never read one whole. Grep for the markup, then
read at an offset around the hit.

- `index.html` is the guest app.
- `dashboard.html` is the operator Dashboard. One file, five segments, chosen by
  the route: `_redirects` rewrites `/hotel` to `?seg=hotel`. `window.OS_SEGMENTS`
  near the top is the only place a segment differs. A change outside that object
  hits all five.
- `d.html` is partner home, not a dashboard. `p.html` is the public partner page.
- `netlify/edge-functions/share-preview.js` rewrites the link preview tags of a shared
  place link (`/?island=kauai&beach=hanalei`) on the way out, so a share shows that
  place. It reads only the first 16 KB of `index.html`: keep the `og:` and `twitter:`
  meta tags there, in the shape they have now (`<meta property="og:title" content="...">`).
  It also reads the place's own page (`today/`, `trails/`, `activities/`, `markets/`): the
  `name` and `hasMap` in its JSON-LD, and for a beach the search description, which is a dated
  sentence from `scripts/prerender_conditions.py` on a day with a surf alert or a closed gate, then
  either the stock line ("Swimming conditions today: ...") or the page's own warning ("... is not
  a swimming beach."). Surf alerts come from `/api/wx?k=alerts` through the app's own matcher, with
  each beach's zone and shore from `netlify/functions/data/beach_shores.mjs`, and a flood warning or
  advisory by the coordinates in the page's JSON-LD. `PLACES` in the same file, written by
  `scripts/build_assistant_data.mjs`, holds the shores of a trail or an activity by the sea, how far a long
  trail goes, and the 23 beaches with a second card on the Family tab: those have no page of their own, so a
  share of one gets the preview of the beach. The State's water advisories come from `/api/water?k=adv`, with
  the day they were read. After a change to any of these, run `node tests/share-preview/run.mjs`. It runs every real page.
- What the Share buttons send is in `index.html` under `// SHARING`. A State water advisory goes out by
  name and day in the words of the card (`_advSays`). After a change there, to a verdict, or to the alert
  code, run `node tests/share/run.mjs`: it reads every message in three languages under past alerts and
  made up advisories, and clicks Share inside another site's page.
- Share on a place card sends the card itself, as a picture with a short text and the link, where the phone's share menu takes one. `share-card.js` reads the open
  card (`#sc`) and draws it on the phone; its head says what is left out and why (the sunscreen check, anything paid, buttons, what is wrong an hour later). The
  call, its day and its hour come from the message (`shCardOf` in `index.html`), so the two never differ. A photo without a credit stays out. After a change to
  that file bump `OS_SHARECARD_V`. After a change to it, or to the markup of a card (tiles, chips, notices, `data-sc`), run `node tests/share/card.mjs`: it
  shares every card of four islands (four to eight minutes, `--only=kauai` for one).
- Text your group on the beach pages is `convert.js`. The words on each button come from the page
  itself: `data/convert-pages.json` picks the line and `scripts/build_convert.py` writes it, and stops
  when the page no longer says it. After a change to any of these, run `node tests/share/pages.mjs`.
- The answer under the title of the four island pages (`today/index.html` and the other three) and the
  four snorkel conditions pages is written by `scripts/calm_now.inc.js`, for the daily job and for the
  browser alike, in two parts: the answer (`#calm-now`: the surf alert, the Weather Service surf forecast by shore from
  `scripts/surf_forecast.py`, the lowest surf right now) and the list (`#calm-list`: every beach, lowest surf first). The bulletin behind it can carry a slip: two of
  the eight of Dec 26 2026 did, and one gave Kaʻū the lower surf of Kona. `scripts/surf_forecast.py` ends a part where the next
  zone code starts and takes a part it cannot read from the bulletin before. After a change to any of these, run
  `node scripts/calm_now.mjs --asset`, then `node tests/calm/run.mjs` and `python3 scripts/test_prerender_conditions.py`.
- 31 beach pages say what lifeguards or observers saw that morning, from the Weather Service's Surf Observations (`scripts/surf_seen.py`, once a day at
  3:15 PM, so the evening run writes it and the line goes 24 hours after it was seen). It stands in the glance box on a day without an alert only, and the browser
  hides it when one comes up. Our own number on a beach page is the height of the open sea, and is called that: from Dec 22 to 28 2026 the page of Waikīkī gave
  some 4 ft on seven mornings on which 0 to 2 were seen. The app has a height of its own for each beach (`effShore`), which these pages do not use. A beach whose
  park is closed comes out of `PLACES`. After a change run `python3 scripts/test_prerender_conditions.py`.
- The live map near the top of the pages people land on from search is written by `scripts/live_map.py` between `<!-- live-map -->` marks and
  loaded by `live-map.js`. The daily builders write their pages afresh, so the daily job runs the script after them.
  The frame is the app itself: `/?ref=w-page` plus a view (`at=` a beach, or with `tab=` a trail, activity or market,
  `near=lat,lon` a hotel or town, `side=` a shore, `show=` a filter, `tab=` and `sub=` a tab, `ll=` a point, `pins=` a list:
  the food, trail and things to do lists show exactly the places they name, food trucks, bars, coffee and shops included. `pins=` without a
  `tab=` is a list of beaches: the beach lists in `<island>/best/` and the snorkel pages open on exactly theirs, hazard beaches too, until a
  visitor taps a filter). In `index.html`
  that mode is `OS_PAGE`: no header, no offers, nothing counted until a real tap, click, key or drag on the map. Half of
  browsers get the map until the count is read in January 2027: open a page with `?lm=a` to see it and `?lm=b` to hide it
  (not on the four landing pages, which hand any question mark on to the app). `/hawaii-map/` and the trail, activity and
  market pages show it to everyone and stay out of that count. The count is on /sales, "Live map on our own pages". After a change to any of
  these, or to a builder whose pages carry the map, run `python3 scripts/live_map.py`, then
  `node tests/live-map/run.mjs` (`--all` opens every view, about two minutes).
- The four island cards of the picker (`#islandGate`) name a surf alert in force on the island where the surf number would
  be, and never carry a green dot. After a change there or to the alert code, run `node tests/nws/picker.mjs`.
- The text under "Crawlable static content" in `index.html` is what search engines and assistants read as the home page.
  It says first what else is on the map, then gives each island the same kinds of links. Among its beaches are the ones people search most and those
  Google had never read (December 2026), and no closed park. No counts there: nothing rebuilds it daily. The home page's day in the sitemap goes by this
  text alone. The three start pages name each other as translations: `/` with `/ja/` and `/hi/beaches`, and `/kauai/` with `/hi/`.
- The four guides on the best time to visit an island (`GUIDES` in `scripts/build_best_time.py`) get their table of the year, two quick facts, the answers on the
  quietest and the cheapest month and three lines of sources from that script. It reads the NOAA file of the month pages and
  `scripts/data/visitor_months.json`: the State's visitors on the island on an average day (`per_day`) and its average price of a hotel night, for each month
  of 2025. A crowd is never measured by how many came in the month: February is short and winter visitors stay longer, so by arrivals it reads as quiet, as our Kauaʻi guide
  said for three hours on Dec 28 2026. The State's first count of a month is not its last: October 2025 on Kauaʻi went from 117,752 visitors to 104,168. The
  corrected ones stand in the releases of the year after, beside the new month, and `first_counts` names the months still waiting for theirs. The rest of a guide is
  written by hand, in the page and in `scripts/data/guide_content_<island>.json` alike (Kauaʻi's in the page alone), and the script stops at a sentence there that
  calls a month quiet, busy, cheap or expensive against the numbers. Until Dec 28 2026 the Kauaʻi guide sent people to the south shore for calm water in summer, when
  swells come from the south, and the one for Hawaiʻi Island held the hurricane outlook, the Ironman and the free park days of 2026. For a new year change the
  lists, `first_counts`, `year` and `read` together, run the script and read the four guides again, dates of festivals and races too. The same numbers for all
  four islands side by side stand on `/hawaii/best-time-to-visit-hawaii` (`best_time` in `scripts/build_hawaii_pages.py`). Its build stops when a sentence about
  all islands or all months no longer holds, and the script's `--check` compares its two tables with the file.
- The 48 month pages (`guide/kauai-in-<month>.html` and the same on the other three islands) get their
  title, the weather table by area, the sea temperature line and five question sections from
  `scripts/build_month_weather.py`. It reads `scripts/data/month_weather.json`: NOAA 1991 to 2020 normals
  by weather station and the NOAA Coral Reef Watch sea temperature record, fetched by
  `scripts/fetch_month_weather.py`. It writes between `<!-- mw:... -->` marks, can run again, and keeps the
  guide lists, `llms.txt` and the guide data on the same title. The same script writes the year tables on the four
  `<island>-weather-month-by-month` guides (`<!-- mw:year -->`), each month linked to its page. A column head there is
  short, so `YEAR[...]["where"]` says in words which station it is. A wave height stands on these pages only by
  side and by beach (the wave calendar, further down): an average for the whole ocean around an island says nothing about one shore. Half the titles name the areas and half do not: a test to
  read in Search Console on Jan 15 2027, explained above `title_of`. After a change to any of these, or after
  `scripts/generate_island_guides.mjs` rewrites a month page, run `python3 scripts/build_month_weather.py`,
  then `python3 scripts/test_month_weather.py`.
- A page in `sitemap.xml` never sends the visitor on to the app as it loads. Google files such a page
  under "Page with redirect" and leaves it out of search, which is what happened to the trail, market
  and activity pages until Dec 26 2026. The way to the map is a link, a button or the live map block.
  `python3 scripts/check_no_jump.py` fails the build if one does, and names the two kinds of page that may.
- `robots.txt` has a group for Google alone. Our pages link into the app at some 1,900 addresses (`/?island=kauai&beach=hanalei`), each the same
  document of 1.6 MB with the home page as its canonical. From Dec 23 to 26 2026 they were 42 of the 78 pages in Google's own list of its visits, and it had never
  read those of Sharks Cove or Kūhiō Beach. So Google may not open them. A partner's address (`ref=`) it may, so that the link counts, and every other
  crawler may open all of them, because a link that somebody shares needs its preview. A crawler goes by one group alone: a line for everybody stands in
  both. After a change there run `python3 scripts/test_robots.py`, which reads the rules the way Google does, against every page and link of ours.
- `feed.xml` names the 300 pages that changed last, newest first, for Google and for feed readers. `scripts/build_feed.py` writes it from the days in
  `sitemap.xml`, and the daily job runs it as its last builder. A pull request leaves the file alone, unless it takes a page out of the sitemap that stands
  in it: then `--check` in the page checks says so. After the deploy the job tells the hub that the feed names (WebSub). Whether Google reads our pages sooner
  for it shows in its list of pages it has never read: 142 on Dec 24 2026, to compare on Jan 15 2027.
- The lists by one dish, one kind of shop or one trail fact on Maui, O'ahu and Hawai'i Island (fish tacos, happy hour,
  gifts and souvenirs, easy hikes, trails that allow dogs) come from the same records the map shows, and each states
  its one fact at the top. A place is on a dish list only when the words on its card name the dish: a tag alone does
  not count. A list is not a ranking and its title never says "best" on these three islands: only Kaua'i lists may name
  a pick (`best/DELIVERY.yml`). Dish lists are `DISHES` in `scripts/build_food_pages.py`, gift lists are
  `scripts/build_gift_pages.py`, trail lists are `LISTS` in `scripts/build_trail_pages.py`. A place name goes through
  `name_of`, never `clean`, which once left "Star Noodle" blank as a review word. Trail lists are on all four islands,
  Kaua'i included, and every trail page links the lists it is on. A trail list near a town (Hilo, Kona) is measured:
  within 25 miles in a straight line from the trail's pin, nearest first, the distance on every row, and a line saying
  the drive is longer. A side of the island is not a town or a district: the Kohala side in the records holds Waipi'o and
  Kīholo, and South Maui holds four Haleakalā summit trails, so no list is named for either. After a change to a food,
  shop or trail record or to one of these, run `python3 scripts/build_gift_pages.py`, `python3 scripts/build_food_pages.py`
  and `python3 scripts/build_trail_pages.py` in that order, then `python3 scripts/live_map.py`, because they write each
  page whole and the map goes back in last, then `python3 scripts/test_list_pages.py`.
- The 77 Kaua'i lists in `/best/` are written from `scripts/data/kauai_lists.json` by `scripts/build_kauai_lists.py`. One page there is kept by
  hand, the comparison of two lūʻau (`best/best-luau-kauai-smith-s-vs-kalamaku.html`): change it with the list of seven, `best/best-luau-kauai.html`. Every row says where its facts were read and on which day (`checked`): at the
  place's own website, or, where the cloud session cannot open that site, through web search with the source named. Never write that a website was
  read when only a search result was. The same file lists the places found closed (RumFire, The Beach House, both Uncle's Shave Ice shops, Banana Joe's, Kauai Handmade,
  Shaka Zipline and more), and no page in `/best/` may name one of them as a row. Where a list gives an order, it is the 2026 Readers' Choice vote of HAWAIʻI
  Magazine and says so. When every row has a card of one kind (food and shops, trails, or activities), the page's live map shows exactly those places. A row links to the place's card on the map only while the card agrees with the
  website: `map: false` holds the link back, with the reason beside it. The script also sets each page's search title and description from
  `scripts/data/ctr_meta_overrides.json` (65 and 160 characters at most), the page's name on `best/index.html` and its day in `sitemap.xml`.
  To change a row, read the place's website again, change the file and its `checked` day, then run `python3 scripts/build_kauai_lists.py` and
  `python3 scripts/test_kauai_lists.py`. How to start a new list is at the top of the builder. A tour company
  has no card on the map, so its row links to the company. A lūʻau, a show or a garden has one (`ACTS`), so the lists of lūʻau, for children, for
  rain and for wheelchairs hold activity rows (`kind` is `act`). The helicopter list gives the days of past crashes and no count, and praises
  nobody's safety. Nights and prices of lūʻau change with the season and with the year: Smith's is $170 since January 1, 2027 and its nights are those
  of November to January, the lūʻau of the Grand Hyatt is paused, and Tahiti Nui's listings disagree.
- Most food rows on those lists hold no facts of their own since Dec 27 2026: a row without `src` takes its hours, phone and website from the place's
  card in `index.html`, and its town, its address and where and when its hours were read from `places` in `scripts/data/kauai_lists.json`. So when a
  place changes its hours, change its card and the day in `places`, run the builder, and every list it is on follows. A row with a `text` says what
  the place has for that list, and a claim about a dish needs a menu or a listing that names it. The lists of places open late and open on Sunday and
  Monday night stop the build when a card's new hours no longer fit. The opening lines of the eleven town pages name who is open early, late, on
  Sunday and on Monday from the cards (`{by 8}`, `{past 21}`, `{Sun 18}`), and leave out a place whose listings differ on the days. A new food card goes
  on the page of its town and on the list of its dish, and the number in a title is the number of rows. A place that closes: its card comes off the
  map, its rows and its `places` entry come out, and it goes into `closed` with `where`, `text`, `by`, `source_label` and, in `instead`, one or two open
  places close to it. That alone puts it on `best/kauai-restaurants-closed.html`, which is the one page there that names closed places. Every list
  is linked from another list, and a town's page in `kauai/near/` links the list of its places to eat (`EAT` in `scripts/build_near_pages.py`). After a
  change run `python3 scripts/build_kauai_lists.py`, `python3 scripts/live_map.py`, `python3 scripts/build_llms_lists.py` (it names every Kaua'i list and
  guide in `llms.txt`) and `python3 scripts/test_kauai_lists.py`.
- A tour card sells what its GetYourGuide number sells, whatever its title says. Until Dec 27 2026 18 of the 22 tour cards of Maui and Oʻahu named another
  tour, company or harbor than the one behind their booking box, and two numbers sold nothing we could find. `scripts/data/tours_sold.json` holds, for all
  45, what the number sells, who runs it, whether guests meet at one place, are picked up or choose, and where that was read. To add or change a tour, read
  its page first, then write the table, the card (`TOURS_LIBRARY` in `index.html`, `tours` in `data/*.js`) and its Japanese and Hindi, and run
  `node tests/tours/run.mjs`. Only a tour with one meeting place has a pin (`lat`, `lon`, `n`).
- On which days, in which months and until which hour a tour runs is its `runs` field, read by `_tourRuns` in `index.html` by the clock in Hawaiʻi. It is a
  field and not a rule on purpose: a phone can hold an older `index.html` with a newer island file, and a rule name that app lacks stops the whole island.
  So the island files call only the nine rule names they always had. Out of season a tour is off the list and off the map, on another day its badge says
  "Another day". `off` holds single days it does not run (`12-25` for every year, `2027-11-25` for one), `also` the extra ones it does, and `ahead` how many
  days before one has to book. Once every tour of today has left, the list opens on tomorrow. The federal holidays of the Moliʻi Fishpond tour are written in
  for 2027 only.
- The tour rules read rain in millimeters for the whole day (`precip`, from Open-Meteo), as the rain chip does: over 2 is rain, over 8 is heavy rain. Until
  Dec 27 2026 their limits were 0.2 to 0.6, set for an hour, and took the helicopter and the kayak off the list on some 86 of 99 days on Kauaʻi. A day without
  a surf reading counts as 99 feet, which keeps boats off the list and is never called rough water (`_roughOut`). A reason says what the rule checked, not
  that the water is calm. The Dashboard has its own copy of Kauaʻi's rules (`TOURS` in `dashboard.html`): the same check compares the two. A top pick that
  comes with a warning has an amber box, never the green one with a tick. The tour offered under a day plan is a plain yes for that day, one that meets
  within about an hour's drive of the first stop when there is one, and a tap opens the list on that day and that tour.
- A boat goes by the sea it sails, not by the one point its island is read at. `sea` on a tour (`TOURS_LIBRARY`, `tours` in `data/*.js`) lists the shores it
  runs along, each as `[forecast zone, degrees the shore faces, side of the island, share]`, or `beach_id` names the one beach it stays at. The first two say
  which surf alert is about it, the side whose forecast it reads (`_tourSea` in `index.html`). With a share it is that part of the open sea there, for a boat
  that goes out into it. Without one it is the height that reaches a shore facing that way, for one that stays in the lee. The largest counts. `sea: []` is a
  river, which no surf alert closes. The values were fitted to 181 days of the University of Hawaiʻi's wave model along each route: the numbers, and how to
  fit a new tour, are in the project's files, `seo-research/boat-tours-sea-dec-28-2026.md`. Until Dec 28 2026 the sail off Kāʻanapali went by the sea at Kahului
  and was off the list on 73 of those days, with its own sea over the limit on 4, and the Nā Pali boat missed 35 of its 53 rough days. A card gives the height behind
  its call, and says "Calmer" only under 2 feet of it (`_tourCalm`). A tour without `sea` falls back to the island's number, so an older island file still
  works. The Dashboard has the same (`tourSea`, `tourAlert`), with the shores in `TOUR_AT`. In the two older copies the day strip shows no number beside a surf
  alert, so the add-on keeps it for the boats in `f.held`. After a change run `node scripts/build_dashboard_places.mjs`, `python3 scripts/sync_nws_copies.py`,
  then `tests/tours/run.mjs`, `tests/dashboard/run.mjs`, `tests/plan-shore/run.mjs` and `tests/nws/copies.mjs`.
- Eight pages say how today and the days ahead look for a boat trip or a helicopter flight, two for each island (`/kauai/tours/na-pali-boat-conditions-today`,
  `/maui/tours/maui-helicopter-weather-today` and so on). The call is the app's own: `scripts/tour_day.mjs` takes the functions out of `index.html` and the rules off
  the tour cards, `scripts/tour_day.inc.js` holds every word of the answer, and `scripts/build_tour_day_pages.py` writes the page around it, once with the daily job and
  again in the browser (`assets/tour-day.js`). The answer is
  drawn: one word with a sign, a scale with our limits on it, a wave beside a person, a bar for each day. No color stands without its word, and the table of all numbers is folded
  under the pictures (Nick on Dec 28 2026: tables were hard to digest). A page never says that a boat or a flight is running, calls none safe and counts no crashes. From 5 PM it speaks of
  tomorrow. A tour stands under the forecast, only with a good day in it, and none does under an alert for the whole island. The Hilo flights go by the weather at
  Hilo there, and by that of Kona in the app. After a change to a tour rule, to the alert code or to `_tourSea` run `node scripts/tour_day.mjs --asset`,
  `python3 scripts/build_tour_day_pages.py`, `python3 scripts/build_page_cards.py --no-draw`, `python3 scripts/live_map.py`, then `node tests/tours/day.mjs`.
- A company card (the six in `P`) and the tour desk of the Dashboard say where guests check in, read at the company's own page. A new activity goes into
  `ACTS` with `hours` that are the times one can start (a dinner show at 5pm is then never the 3pm stop of a day plan), a price that fits its small tile, and
  Japanese and Hindi for price, hours and tip.
- On which days the sun goes down into the ocean at a beach, or comes up out of it, behind another island or behind land is worked out by
  `scripts/sunset_months.py` and `scripts/sunrise_months.py`, never read from `facing`: Waikīkī faces south and has the sun in the ocean all winter.
  They take the outline of the island and the heights of the islands and islets in front of it (`scripts/data/neighbor_heights.json`, from the US
  Geological Survey model and, for the islets, the 50 m grid of the Hawaiʻi Mapping Research Group, both served by PacIOOS). A sunrise is a sunset
  on a map turned around, so the second script asks the first, and a rule or a word is changed there. A day counts when at least half of the beach
  sees it. Trees, buildings and clouds are not in it, and the pages say so. The results are in `scripts/data/sunset_dates.json` and
  `sunrise_dates.json`, and these read them: the two lists of each island (`sun_list` in `scripts/build_best_pages.py`, where each function takes the
  script it asks as `m`), "Can you see the sunset from ...?" and "Can you see the sunrise from ...?" on 152 beach pages (`sun_qa` in
  `scripts/build_today_pages.py`, placed on all four islands by `scripts/add_sunset_faq.py`, whose `ORDER` is the order of every question that a
  script places), the question on the 48 month pages (`sunset` in `scripts/build_month_weather.py`; the sunrise waits there until the title test is
  read) and, by hand, the sunset list in `scripts/data/kauai_lists.json`. `GATES` in each script holds the hour a park closes or opens, by the agency
  that runs it. A beach whose park is shut at that hour on most days with the view stands last on its list, under a heading that says so: the County
  parks on Hawaiʻi Island open at 7am, after sunrise all year. `NEVER` holds the places that are not offered at that hour (Queen's Bath, China Walls,
  Kehena). No lifeguard is on duty at sunrise, and a lifeguard's hours are never given as if they lasted until sunset. `GAPS` gives the days on which
  the sun comes up between the two Mokulua islands, seen from Lanikai. After a pin moves, a park changes its hours or a beach is added, run both scripts
  with `--write`, the three builders, `python3 scripts/add_sunset_faq.py`, `python3 scripts/live_map.py`, then `python3 scripts/test_sunset.py`, which
  reads both.
- In which months the waves are smallest and biggest at a beach, and how high, is in `scripts/data/wave_months.json`, worked out by
  `scripts/fetch_wave_months.py` from the University of Hawaiʻi's wave model (PacIOOS): the sea half a mile off each beach, from August 2019 on, because the
  model was changed in July 2019 and gave the trade wind shores a third of the waves before. `scripts/wave_months.py` holds every word that is said of it, once.
  These say it: the question "When are the waves smallest and biggest at ...?" on 151 beach pages (`scripts/build_today_pages.py`, placed on all four islands by
  `scripts/add_wave_faq.py`), the question on the 48 month pages with its table and the table of the year on the four surf season guides
  (`scripts/build_month_weather.py`), the two halves of the year and "When is ... calm?" on the 16 pages of one side of an island (`scripts/build_shore_pages.py`),
  the height on each row of the eight season pages (`scripts/build_season_pages.py`), and `/hawaii/waves-by-month` with its table file
  `hawaii/waves-by-month.csv` and the January heights on `/hawaii/calm-beaches-in-winter` (`scripts/build_hawaii_pages.py`). `scripts/add_wave_app.py` carries
  the numbers into the app ("Best time of year?" on a beach card, `WAVE_MONTHS` and `waveYear` in `index.html`) and into `waves_by_month` of the facts that
  ChatGPT and Claude get. Until Dec 28 2026 83 of our beach pages tied no season to the waves, and the last page said that the calmer water in January is on the
  south side of every island. That came from the State's winter line for all south facing shores, "Flat-to-small waves.", and it is wrong for Kaʻū, Pohoiki,
  Sandy Beach and Shipwreck Beach, which have as much sea in winter as in summer: a page that quotes the line names them behind it (`winter_line`), and the app
  quotes it only at the three beaches without numbers. A height always comes with the place it stands for (open water, half a mile out), a small one is never
  called calm, and none of it is a forecast. After a beach is added or its pin moves by more than 300 m, fetch again (an hour, with numpy and netCDF4). After any
  change run these five builders with the scripts that go after them, `python3 scripts/live_map.py`, `python3 scripts/add_wave_app.py`, then
  `python3 scripts/test_wave_months.py`, `python3 scripts/test_month_weather.py` and `node tests/lang/run.mjs`.
- What our pages say of box jellyfish is written once, in `scripts/jellyfish.py`: the days, 8 to 12 after each full moon, worked out from the moon, the 61 times since
  2018 that a warning for them went up (`scripts/data/jellyfish_signs.json`, each with its first day, its beaches and its report), and what to do about a sting.
  These carry it: the calendar of each island (`scripts/build_shore_pages.py`), `/hawaii/box-jellyfish-calendar` with its table file `hawaii/box-jellyfish-signs.csv`
  (`scripts/build_hawaii_pages.py`), and the question "Are there box jellyfish at ...?" on the page of each beach that a warning named
  (`scripts/build_today_pages.py`, placed on all four islands by `scripts/add_jelly_faq.py`). Until Dec 28 2026 four of these pages told people to scrape a sting
  with a card, which tests at the University of Hawaiʻi found makes it worse. First aid is a lifeguard, vinegar, tweezers and heat, never scraping and never ice, with no
  minutes, no temperature and no word on seawater, because the sources differ on those. A day on the calendar is a pattern, never a forecast, and a day off it
  is never called free of them. The daily job builds all of it, because the next days change with the date. To add a warning, put it into the file, then run
  `python3 scripts/build_shore_pages.py`, `python3 scripts/build_hawaii_pages.py --only=box-jellyfish-calendar`, `python3 scripts/add_jelly_faq.py`,
  `python3 scripts/live_map.py`, `python3 scripts/build_page_cards.py --no-draw` and `python3 scripts/test_jelly_pages.py`, which also reads every page and card of the
  site for other advice on a sting.
- Where people learn to surf, and what a lesson costs, is on `/<island>/best/<island>-beginner-surf-beaches` for all four islands, and side by side on
  `/hawaii/beginner-surf-beaches`. The 46 surf schools are in `scripts/data/surf_schools.json`, each read at its own website through web search on the day in `read`.
  `scripts/surf_schools.py` holds every word made of them and writes what the connector says of a beach (`netlify/functions/data/surf_lessons.json`). A price or an
  age is what the school itself lists, "Not listed" where it gives none. Where a school contradicts itself the page has the stricter age, and `note` has the rest.
  The schools stand in alphabetical order, none is called the best, none is said to hold a permit, and we earn nothing from the links. The beaches are `LEARN` in
  `scripts/build_best_pages.py`: a school teaches there, or the record itself names a beginner break. A break for experts stands under `not_first` and in no row. The
  height of the waves comes with its place (open water, half a mile out). Until Dec 28 2026 the statewide page said that our records name no beginner break on
  Kauaʻi or Hawaiʻi Island, and the connector answered a question on surfing on Kauaʻi with Pakala, a break for experts. To change a school: read its website again,
  change its line, run what the head of `scripts/surf_schools.py` names, then `python3 scripts/test_surf_schools.py`. It reads each price and age back from the pages
  and fails 400 days after `read`: go through every school again then, and look for closed ones.
- Which beaches lend a beach wheelchair or have a mat for one is in `scripts/data/beach_access.json`, read at each agency through web search on the day in `read`, and
  `scripts/beach_access.py` holds every word made of it: `/hawaii/wheelchair-accessible-beaches`, and "Can you get on the sand with a wheelchair at ...?" on the beaches with a chair
  or a mat (`scripts/build_today_pages.py`, placed on all four islands by `scripts/add_access_faq.py`). `chair` is `lent`, `asked` (the agency says to call on its status) or `out`. A line says who lists
  the chair and which number to call, never that it is there, and a closed park is on none. After a change run `python3 scripts/build_hawaii_pages.py --only=wheelchair`,
  `python3 scripts/add_access_faq.py`, `python3 scripts/live_map.py`, then `python3 scripts/test_beach_access.py`, which fails 200 days after `read`.
- No list of snorkel beaches or turtle spots names Kōloa Landing. It is a boat ramp for divers: slippery, deep within a few steps, no lifeguard and
  open to south swell. Until Dec 26 2026 three lists called it calm all year.
- A park that the agency running it has closed carries `park_closed:{by,on,url}` on its beach record and its activity
  record in `index.html`, set by hand from the agency's own notice (`on` is the day of the notice). Salt Pond Park on
  Kaua'i has it since Dec 26 2026 (County parks notice updated Dec 18, after Hurricane Lowell). The app gives such a beach
  no go: "Park closed" as its verdict, a grey pin, no lifeguard hours, no kids pick, no day plan stop, and
  `.github/checks/scoring-check.js` fails if a plan holds one. The same field is read by `scripts/prerender_conditions.py`
  and `scripts/today_script.py` (search description, glance box, no "calmer nearby" link to it), `scripts/calm_now.inc.js`
  (its own group on the island pages), the shore, near, best, season, statewide and language page builders (a list leaves
  the beach out and says so in one line), the connector (`netlify/functions/mcp.mjs`, where a closed park is also no kids
  pick) and the partner widget (`scripts/build_embed_data.mjs` writes the closure into `embed/badge.js` and
  `embed/multi.js`, which say it before anything else; `node tests/nws/cards.mjs` reads both). Whether a lifeguard tower is
  staffed inside a closed park is not something a parks notice says: claim neither way. The day the notice comes off:
  take `park_closed` off both records with the `caution`, `lg_hours`, `parking`, `hours` and `tip` wording that names the
  closure, restore the tip of `hanapepe_salt_ponds` and the `lg_hours` of `pakala`, take `OPEN_NOTES["salt_pond"]` out of
  `scripts/build_today_pages.py` and run `python3 scripts/add_open_today_faq.py`, take the entry out of `closed` in
  `scripts/data/kauai_lists.json` and the Salt Pond lines out of `say` and `guard` in `data/convert-pages.json` (pick a
  new line for Text your group), then run `node scripts/build_assistant_data.mjs`, `node scripts/calm_now.mjs --asset`,
  `python3 scripts/sync_nws_copies.py`, `python3 scripts/build_convert.py`, `node scripts/build_embed_data.mjs`,
  `python3 scripts/add_wave_faq.py`, `python3 scripts/add_wave_app.py`, `python3 scripts/build_month_weather.py` and the
  builders above. Pages kept by hand that
  name the closure hold "lists Salt Pond Park", "park is closed" or "Park closed": `today/salt_pond.html`,
  `today/kekaha.html`, `today/pakala.html`, `today/polihale.html` (these three also lost their "Calmer beach nearby" link
  to Salt Pond, which is in the pages as of commit `eb0a3d7f`), `today/dangerous-beaches.html` (its two "Swim instead"
  rows too), `kauai-beaches.html`, `best/safest-beach-kauai-for-kids-and-toddlers.html`, six month guides and
  `guide/where-to-stay-on-kauai.html` (those seven guides also in `scripts/data/guide_content_kauai.json`). A link the page
  hides is still read by search engines and assistants, so a closed park's link comes out of the page.
- State Parks posts closures in two places that do not match: the notices page (`dlnr.hawaii.gov/dsp/important-park-notices`) and
  a red bar at the top of every `dlnr.hawaii.gov/dsp` page. Read both. A park that is closed until further notice gets
  `park_closed` (above). One that nobody has confirmed either way (Polihale: gate locked in September 2026, not among the parks
  the State listed as reopened on Nov 12, nothing later) or that shuts for a day or two with the surf (Keawaʻula, which is
  Yokohama Bay) gets a dated `caution` on its record and a line in `OPEN_NOTES` (`scripts/build_today_pages.py`). The line opens
  the page's "Is it open today" answer: `scripts/add_open_today_faq.py` writes it, by hand and in the daily job, and a line
  written as `(text, "2026-12-31")` comes off after that day. A list holds both kinds, the lasting line first. `LIST_NOTES` beside it is the short form for a row on a list page.
  A new or changed card line needs its Japanese and Hindi in `data/i18n-ja.js` and `data/i18n-hi.js` (and in
  `scripts/data/lang-beach-text.json` when the beach has a page in those languages). After a change here run
  `python3 scripts/test_open_notes.py` and `node tests/lang/run.mjs`.
  The day Polihale reopens, take out: its lines in `OPEN_NOTES` and `LIST_NOTES` (then run `python3 scripts/add_sunset_faq.py` too, which
  repeats the second), the `caution` on the `polihale` record, the
  second sentence of the intro and the last sentence of "How do you get to Polihale?" on `today/polihale.html` (page and data),
  and the gate in `guide/is-polihale-open-today.html`,
  `guide/where-to-stay-on-kauai.html` (both also in `scripts/data/guide_content_kauai.json`) and
  `guide/kauai-driving-times-between-towns.html`. The day the Waiʻanae side of the Kaʻena Point trail reopens: the status on
  `kaena_point_waianae` and the tip of the activity `kaena_point_trail` in `data/oahu.js`. Uluwehi (Secret)
  Falls: the State told tour companies by email that the trail would reopen on December 16, 2026 (Kauaʻi Now, December 19), and its own web pages
  still said closed on December 26. Every place that names it gives both. The day the State's page says it is open: `kayakwailua` and tour `726812` in `index.html` with their Japanese
  and Hindi, `kayak` in `dashboard.html`, the opening lines of `best/best-ziplines-adventure-on-the-east-side.html` (in `scripts/data/kauai_lists.json`), and
  `guide/is-secret-falls-open-today.html` with its copy in `scripts/data/guide_content_kauai.json`. Then the builders of the pages that carry them.
- The counties post park closures on four pages, and a hurricane, a storm or high surf can shut a beach park for months: Kauaʻi on its Parks and Recreation
  page at kauai.gov and in its press releases, Maui at mauicounty.gov/3252 (Park Closures and Updates), Hawaiʻi County at
  `parks.hawaiicounty.gov/facilities-parks/parks-and-facilities-closures` with a calendar of monthly maintenance days (Kahaluʻu, Pohoiki), and Honolulu in its
  parks news at `honolulu.gov/dpr/news`. Read on Dec 26 2026 through web search. Two parks had no word of a reopening and carry a dated `caution` with a line in
  `OPEN_NOTES` and `LIST_NOTES`: Hanamāʻulu (Kauaʻi, closed for maintenance through Dec 4) and Onekahakaha (Hilo, closed for debris cleanup on Nov 30). The
  lot at Kalepolepo Park in Kīhei is closed too, which is in the `parking` of `sugar_beach_kihei`. Take each line out when the County says it is open.
- `/hawaii/beach-closures-<island>` answers "are the beaches open today", one page for each island. `scripts/data/closures.json` holds each beach park that a county
  or the State has closed, or closed and never called open again, with who says so, where, and the day all of it was read (`read`). `scripts/closures.py` holds
  every word that is made of it. A beach of ours takes its text from its line in `OPEN_NOTES`, so that its own page and this one say the same. We found no agency
  with a live feed, so the lists are read by hand, and the local news with them: Miloliʻi stood as closed on the County's list ten days after it had opened
  again. "Is <beach> open today?" on all 154 beach pages is answered from the same file (`open_today`): what an agency says of the place, its own schedule (Hanauma
  Bay, day by day), or that we found no closure for it on the day of `read`. Until Dec 28 2026 it said that we have no feed of closures. The daily job writes the parts that go by the day (a bay that shuts on Tuesdays, a line with a last day) with the surf alerts of the island and the State's
  water advisories (`closures_now` in `scripts/prerender_conditions.py`), and the browser reads those two again when the page is opened. "Open" is never said of a
  beach on no list: only that we found it on none, and on which day. After a change to the list, to a `park_closed`, to `OPEN_NOTES` or to the `status` of a trail run
  `python3 scripts/build_hawaii_pages.py --only=beach-closures`, `python3 scripts/live_map.py`, `python3 scripts/add_open_today_faq.py`, then `python3 scripts/test_closures.py`
  and `python3 scripts/test_open_notes.py`. The first check also fails 60 days after `read`: go through every list again, then change the day.
- `guide/kauai-after-hurricane-lowell.html` names each beach park, trail, hotel and harbor on Kauaʻi that Hurricane Lowell (September 7, 2026) left closed,
  with the agency and the day. Its text is in `scripts/data/guide_content_kauai.json`, its search title and description, which name the month and what
  is still closed, in `scripts/data/ctr_meta_overrides.json`. When one opens again, its card, its line in `OPEN_NOTES` or its row in `closed`
  (`scripts/data/kauai_lists.json`) changes, and `python3 scripts/test_after_storm.py` fails until this page says so too: change page and file alike, and
  the day in the opening lines. The hotels, the harbors and the restrooms stand in no record of ours: read their sources again (January 15, 2027). Every
  Kauaʻi beach page links it (`STORM` in `scripts/build_today_links.py`), and so do the Kauaʻi start page, the home page's text and some fifteen guides.
- The highway past Hanalei is one lane near Lumahaʻi, day and night, until June 2027 (State Department of Transportation, December 8, 2026; the lower slope
  is due in March). `ONE_LANE` and the line of `lumahai` in `scripts/build_today_pages.py` come off the pages by themselves after June 30. The sentence on seven
  cards does not: `parking` of `kee`, `haena`, `tunnels`, `wainiha`, `lumahai` and of the trail `kalalau_2mi`, and the `tip` of the activity `limahuli`,
  each with its Japanese and Hindi. It also stands in the parking answers of those five beach pages, in `scripts/data/lang-beach-text.json`, in the Hāʻena
  list of `scripts/data/kauai_lists.json` and in the guides on Hāʻena, the Kalalau Trail, driving times and the storm. `scripts/test_after_storm.py` fails from
  July 15, 2027 until the sentence is off the cards or the day is moved.
- A lifeguard station the county has closed for now (Punaluʻu, Dec 26 2026: no water service, so no lifeguards and no restrooms)
  is `lg:"none"` on the beach record, with an `lg_hours` that opens "No lifeguard for now.", the county's own words in `caution`
  and `danger`, a line in `OPEN_NOTES`, and the beach in `TOWER_SHUT` (both in `scripts/build_today_pages.py`): the lists of
  beaches with lifeguards then leave it out and say so in one line. `TOWER_NOTES` beside it is for a tower the county names as
  short of staff (Spencer, Onekahakaha, Carlsmith and the north tower at Hāpuna, County Fire Commission, August 2026): the line is
  in the page's lifeguard answer and in the `tip` or `danger` of the record. The State list of guarded beaches does not show either
  case, so read the county's news too. `python3 scripts/test_tower_lines.py` fails when a list, a beach page or an island page gives
  a lifeguard to a beach whose record says none. It also holds every set of hours those places print against the record, and every
  count ("Of the 45 Maui beaches OceanSafe tracks, 9 have a daily lifeguard") in guides, start pages, search descriptions and the tables that compare two islands: a
  beach counts while its record has a lifeguard and its park is open, and as "daily" only while its tower is staffed every day. Until Dec 28 2026 some fifteen
  pages still said ten for Maui and for Hawaiʻi Island. The day the Punaluʻu station reopens, take back from git history (the change is
  the commit that added this paragraph): `lg`, `lg_hours`, `danger`, `caution`, `tip` and `parking` of `punaluu`, the last words of
  the `desc` and `rule` of `punaluu_bay_mouth_rip`, the price, tip and tags of `hi_punaluu_black_sand`, the two tables above, the
  black sand answers in `scripts/build_best_pages.py` and `scripts/build_hawaii_pages.py`, the Punaluʻu line in
  `data/convert-pages.json`, and "closed for now (December 2026)" in `scripts/data/guide_content_hawaii.json` with its eight guide
  pages, in `big-island/llms.txt` and in `big-island/today/dangerous-beaches.html`.
- No card and no page calls a beach, its water or a swim safe, or the safer choice. Say what is true instead: guarded or not, sheltered by what,
  usually calm in which season. The record is the place to fix it: the `REWORD` table in `scripts/build_today_pages.py` changes the pages and leaves
  the map wrong, which is how fourteen cards said "safe" until Dec 26 2026. A rip current card (`CHANNELS` in `index.html`, `channels` in `data/*.js`)
  is read on a phone at the water's edge: `desc` and `rule` stay under 520 characters each, and the sources they were written from go in
  `source_notes`, which nobody is shown. A count of deaths needs a source that says that number, so give the dates that a county, the police or
  the press reported, or none. `python3 scripts/test_safe_words.py` reads every card and page.
- The picture on `today/dangerous-beaches` (its share picture too) is drawn from the records: `scripts/island_maps.py` says what stands on it and where, and
  `node scripts/draw_island_maps.mjs` makes the files, with Playwright. The first one was drawn by hand and sent people to Salt Pond until Dec 28 2026, three months
  after the park closed. After a change to a beach that stands on it, or to the rows of that page, run the second and `python3 scripts/test_island_maps.py`, which
  fails while a file is older than its drawing. `test_safe_words.py` reads the words that stand for a picture as well.
- The beach map of each island to print (`/kauai/beach-map` and the same on the other three: a page, a PDF, a PNG and a WebP of one sheet, and a picture for link
  previews) is drawn by the same two scripts. `scripts/build_beach_map_pages.py` writes the page around it. The sheet marks the lifeguard towers, the hazard beaches
  and the parks that are closed, and says on which day it was made. In the PDF each name opens the page of its beach. The live map under the sheet is shown to everyone. After a change to a
  beach's name, pin, lifeguard, closure or hazard mark run `node scripts/draw_island_maps.mjs`, `python3 scripts/build_beach_map_pages.py` and `python3 scripts/test_island_maps.py`. The
  drawing stops when a beach is missing, two lines cross or two names touch: move a column (`columns()`) or shorten a name (`SHORT`). The code on the sheet opens
  the live map with `qr=map`, which the count of scans on /sales knows (`scripts/data/map_codes.json`). A tap on one of our own PDF, PNG or CSV files is
  counted as `file_open` (`ph.js`), under "What they did" on /sales.
- A rip current card puts the current where it is, and its arrow (`dir_deg`) points the way the water runs. Until Dec 26 2026 the ʻAnini card had the
  channel at the east end and told people to stay west of it. The channel is at the west end. Before changing `lat`, `lon` or `dir_deg`, draw the point on
  a map with the shore, and write where each fact was read in `source_notes`. Every `type` needs a label in `typeLabel` (`openChannelSheet` in
  `index.html`), and `desc`, `rule` and the label need their Japanese and Hindi. A severity of .7 or more with `tidal_amplify` turns the beach's own pin red
  on every falling tide (`isDangerCondition`), which is why ʻAnini holds .65. The spinal injury counts on the cards and the beach records are the State
  Health Department's, each with its years: two tables cover different years, so a count without them reads as a contradiction. After a change run
  `node scripts/build_assistant_data.mjs`, `build_today_pages.py`, `build_shore_pages.py` and `build_lang_pages.py`, `python3 scripts/live_map.py`, then
  `python3 scripts/test_rip_cards.py`.
- An answer in a page's structured data is the answer on the page, word for word. A page corrected by hand has the sentence twice: once in the `FAQPage`
  block in the head, once in the text. `python3 scripts/test_faq_data.py` compares all of them.
- Maui County's lifeguard hours change with the season: 7:30am to 6:15pm from September 16 to March 15, and 8am to 6:45pm from March 16 to September 15
  (its Ocean Safety page, mauicounty.gov/463, read Dec 26 2026). The State list still shows 8am to 4:45pm, so for Maui it is not the source. The eight County
  beaches hold `8am to 6:15pm daily`, which is true on every day of the year and is what the app, the pages and "Text your group" can all read, and
  `TOWER_NOTES` in `scripts/build_today_pages.py` gives the two seasons. Big Beach (Mākena) is a State park tower and keeps 8am to 4:45pm. The tower at
  Hāna Bay is staffed only on Fridays of the County's summer and winter program for children, so its record is `lg:"none"` and the beach is in
  `TOWER_SHUT`. The guides that count Maui's guarded beaches are in `scripts/data/guide_content_maui.json`, each with its page.
- A tower that has no lifeguard on some days is `lg:"seasonal_active"`, and whatever speaks of it says so: "not staffed every day" where `lg_hours` gives the
  days, "not always staffed" where the sources differ (`some_days` in `scripts/build_today_pages.py`). On Hawaiʻi Island the County staffs Spencer on weekends
  and holidays only, and Carlsmith, Leleiwi and Onekahakaha on those days and in the summer break. It staffs Kohanaiki, Pohoiki and, by its own list, Kua Bay
  every day. The State's list gives the first four every day and leaves out the last three, so on this island the County is the source (the questions and answers
  of its Parks department, `parks.hawaiicounty.gov`, by web search on Dec 28 2026). Until then the map promised a lifeguard on every day at the first four and
  none at the last three. `COUNTY_DAYS` and `COUNTY_HOURS` in the same script hold what the pages say of them. Hours in a row beside a beach open with the word
  lifeguard (`row_hours`), because bare hours read as the hours it is open. The maps to print mark such a tower with a half filled dot. Nine beach pages of
  Hawaiʻi Island and nine of Kauaʻi come from `scripts/build_new_beach_pages.py --rebuild` and not from `build_today_pages.py`. After a change to `lg` or
  `lg_hours` run the page builders, `node scripts/draw_island_maps.mjs`, `python3 scripts/build_beach_map_pages.py` and
  `node .github/checks/scoring-check.js "$PWD" --update`, then `python3 scripts/test_tower_lines.py`, which reads the beach pages, the lists, the towns, the
  neighbors on the pages of trails, activities and markets, and the guides.
- A tower whose days nobody has confirmed at all is `lg:"none"` with an `lg_hours` that opens "Do not count on a lifeguard" (Chun's Reef, and White Plains, where the
  Navy has guards of its own). Its lines on the lists, on the pages and in Japanese and Hindi give those words (`tower` in `scripts/build_lang_pages.py`), and a short
  label says "No lifeguard", which is the cautious side.
- A trail the State or a county has closed says so wherever a visitor meets its name. It is set in one place, `status:{k,t,u}` on the trail's record:
  `k` is `closed`, `partial` or `check`, `t` is the notice with its day, `u` is where it was read. `scripts/build_trail_pages.py` puts it in the page's own title and search description, and the
  town, place and list builders put open trails first and the notice on the row. After a change to a `status`, run
  `node scripts/build_assistant_data.mjs`, the builders in `build_trail_pages.py`, `build_near_pages.py`, `build_place_pages.py` and
  `build_kauai_lists.py`, then `python3 scripts/live_map.py` and `python3 scripts/test_closed_trails.py`. Pages kept by hand that name one:
  `guide/is-waimea-canyon-open-today.html` and `things-to-do-big-island.html`, with their copies in `scripts/data/guide_content_*.json`. The trail line of
  `things-to-do-oahu.html` and `things-to-do-maui.html` leaves such a trail out (`scripts/build_things_to_do.py`).
- What a page calls close by is measured in a straight line and says so, and a place on the far side of a mountain, a cliff or a river is left
  out. `scripts/no_road.py` holds those walls for each island, as pairs of areas: Keʻe and Kōkeʻe, Wailea and ʻUlupalakua (3 miles on the map,
  40 by road), Mānoa and Kailua, Waipiʻo and Pololū, and so on. The list was drawn up on Dec 26 2026 by measuring the drive between every two of our
  places under 15 miles apart on open road data: a wall stands where the drive is some two and a half times the straight line and nine miles longer
  or more. The road data itself is not in the repo, because of its licence. The town, place and trail builders and the daily job (`nearest` in
  `scripts/prerender_conditions.py`) read the list. After a change there run the three builders, `python3 scripts/live_map.py` and
  `python3 scripts/test_close_by.py`.
- A trail's pin stands where the walk starts, at the lot or the gate, never at the lookout or the far tip: the card and the page give directions to
  it. Until Dec 26 2026 the pin of the Kaʻena Point trail from Mokulēʻia stood at the tip, and directions led to the closed Waiʻanae side.
- "Calmer nearby?" on a Kauaʻi beach page, and the readings in that same line, never offer a beach whose record is `warning_only`: a reader takes
  the line as somewhere to swim instead. The daily job leaves those out (`calmer` in `scripts/prerender_conditions.py`), and
  `python3 scripts/test_close_by.py` reads every beach page for one.
- The road to Māhāʻulepū crosses Grove Farm land, and the company opens it to the public on Saturday, Sunday and Monday only, until 6pm (its
  website, read Dec 26 2026). The days are written in: `parking` of `mahaulepu` in `index.html` with its Japanese and Hindi, `OPEN_NOTES` and
  `LIST_NOTES` in `scripts/build_today_pages.py`, and "How do you get to Māhāʻulepū?" on `today/mahaulepu.html` (page and data). It is no sunset
  spot: the road closes first.
- What a park charges people who do not live in Hawaiʻi is in one file, `scripts/data/visitor_fees.json`: 24 places, 14 of them state parks,
  read at the State, county and national park sites on the day in `read` (a row read on another day has its own). `scripts/build_hawaii_pages.py` writes `hawaii/state-park-fees.html`
  from it and `scripts/build_near_pages.py` writes the line on the three lists of free things to do. The cards hold the price in their own words
  (`price`, `parking`, `tip` in `index.html` and `data/*.js`, each with its Japanese and Hindi in `data/i18n-ja.js` and `data/i18n-hi.js`),
  and `cards` in the file says which. A resident price is not the price: a park that charges visitors is never "Free" and never on a free list.
  To change one: read the park's own page, change the file and its day, change the cards it names, then run
  `python3 scripts/build_hawaii_pages.py --only=state-park-fees`, the builders of the pages those cards are on, `python3 scripts/live_map.py`
  and `python3 scripts/test_visitor_fees.py`, which reads every card and page. Hāʻena is booked at gohaena.com, not on the State's site. The two zoos and
  Foster Botanical Garden are in the file since Dec 27 2026: until then the Hilo zoo, which has charged visitors since August 1, 2025, stood on our list of
  free things to do on Hawaiʻi Island. The County raises that price by a dollar a year.
- The 93 activity cards of Maui, Oʻahu and Hawaiʻi Island (`acts` in `data/*.js`) were looked up one by one on Dec 27 2026: about 25 had an old price or
  old hours, and the day plan goes by the hours. Where each fact was read, and on which day, is in `source_notes`. The price stands whole in a small tile:
  40 characters at most. `hours` hold no hyphen, because the app turns one into "to". Two times and no day of the week draw the bar that says open or
  closed, the words "24 hours" always do, and any other text stands as written. The plan reads "Closed on the first Thursday of each month" too
  (`_firstShut` in `index.html`). The first sentence of a `tip` says what the place is and where, because the town pages show that sentence alone. Price,
  hours and tip need their Japanese and Hindi: `node tests/lang/run.mjs` asks for all three on every activity card of the four islands, and
  `node tests/plan-shore/land.mjs` reads the days. After a change run `node scripts/build_assistant_data.mjs`, `build_place_pages.py`, `build_near_pages.py`,
  `build_trail_pages.py`, `build_things_to_do.py`, `build_hawaii_pages.py` for a waterfall or a price in the file above, `python3 scripts/live_map.py` and
  `node scripts/page_alert.mjs --asset`. The four rainy day pages follow with the daily job (`build_map_pages.py`).
- "Is ... open today?" on 82 activity pages is answered by `scripts/opening_hours.py` from two places. The hours are the card's own, read into days and
  times by the app's `_readHours`. `scripts/data/hours_read.json` holds what a card has no room for: the holidays, where and on which day the hours were
  read, and a reason for each page that does not ask. Nothing rebuilds these pages daily, so `assets/open-today.js` adds the sentence for today by the
  clock in Hawaiʻi, in `data-nosnippet`. A page says "by its regular hours", never "open now": a storm or work can close a place, and nobody tells us.
  A card names its holidays in a sentence of its own, ". Closed Thanksgiving and Christmas Day", and never gives other hours for one there, because
  a clause with times and no weekday counts for every day. Until Dec 28 2026 twelve cards left theirs out, so the plan for New Year's Day offered places that are shut.
- On Thanksgiving, Christmas Day and New Year's Day a place is called open only where we have read that it is, and no farmers market is: few say what
  they do. `_holidayShut`, `_publicHoliday` and `_bigHoliday` in `index.html` hold the rule for the day plan, the bar that says open or closed and the
  markets, `holiday` in `scripts/build_map_pages.py` for the market and rainy day pages, `bigHoliday` in `netlify/functions/mcp.mjs` for the connector.
  After a change to the `hours` of an activity or to `hours_read.json` run `python3 scripts/build_place_pages.py`, `python3 scripts/live_map.py` and
  `python3 scripts/test_opening_hours.py`, which holds every page to its card on every day through the end of next year. A page knows the holidays until the
  end of the year after it was built: the check fails 60 days before they run out, so run the first two once each fall.
- `/hawaii/open-on-holidays` says what is open on New Year's Day, Thanksgiving and Christmas Day on all four islands. For the rest of the year it opens with the State holidays.
  `scripts/holiday_page.py` writes it, and the daily job builds it every day, because it turns by itself 45 days before each of the three. A place with a card comes from its card and from
  `hours_read.json`, so that this page and the page of the place say the same. `scripts/data/holiday_facts.json` holds the rest, each with where it was read: places without a card, the big
  shops, the buses, and the days off as the State and the federal government print them. A day we have read nothing about says "Ask", and no market is called open. A few answers are written
  once (Costco, Diamond Head, Pearl Harbor, the national parks), and the check says when the data no longer bears them out. After a change to one of these files run
  `python3 scripts/build_hawaii_pages.py --only=open-on-holidays`, `python3 scripts/live_map.py` and `python3 scripts/test_holiday_page.py`, which builds the page for fourteen days of 2026
  to 2028. From October 15 of each year it fails until the shops and places have been read again for the winter and `read` says so.
- `things-to-do-maui.html` and `things-to-do-oahu.html`, and the same two guides in `scripts/data/guide_content_*.json`, are written from the cards by
  `scripts/build_things_to_do.py`: every place by area with the start of its tip, each sentence that names a danger, its price and its hours, then the
  trails, what is free and what is fine in the rain. Both had been written once in December 2026 and stood still: they promised a monk seal at an aquarium
  that has none and counted 10 trails where the map has 19 and 26. `--check` writes nothing and fails when a page is behind the cards, and the page checks
  run it. `things-to-do-kauai.html` and `things-to-do-big-island.html` are kept by hand.
- A farmers market is one record and one pin, however many days it runs: `day` is the first day, `days` every day that keeps
  `start_min` to `end_min`, and `also` the days with hours of their own. Never read `day` alone. The app reads all three through
  `mktSlots`, the pages through `scripts/market_times.py`, the connector through `times` in its data, the Dashboard through
  `marketSlots`. Until Dec 26 2026 the pages and the connector read `day`, and Hilo Farmers Market, open daily, was missing from
  "open today" six days a week. The 44 markets were read that day at the organizer, at the County's list of markets open after
  Hurricane Lowell or at two calendars. A tip holds no review score. A market that stops: take the record out (`FMARKETS` in
  `index.html`, `fmarkets` in `data/*.js`), put its name, its page and a line for the reader in `scripts/data/markets_gone.json`,
  send its page to the island's market list in `_redirects`, take it out of `sitemap.xml` and delete the page. After any change run
  `node scripts/build_assistant_data.mjs`, `build_place_pages.py`, `build_map_pages.py`, `build_near_pages.py`,
  `build_trail_pages.py` and `build_kauai_lists.py`, then `python3 scripts/live_map.py` and `python3 scripts/test_markets.py`,
  and `node scripts/build_dashboard_places.mjs`. The Kauaʻi list
  `best/best-farmers-markets-kauai-and-what-days.html` takes its days and hours from the records. To read again: Princeville (a
  trial through February 2027), the North Shore Country Market and Queen Kaʻahumanu (their calendars ended on Dec 30 2026), and
  Hanalei and Keālia, which the County's October 2026 list does not name.
- A restaurant or bar that its own website says is closed comes off the map: the record is removed from `index.html` with
  a two line comment naming the website and the day it was read, and stays in git history for the day it reopens (RumFire
  Poipu Beach, The Beach House, Java Kai in Hanalei, Banana Joe's and Kauai Handmade, Dec 26 2026). Marking it closed in `hours` is not enough: the day plan reads hours it
  cannot parse as open.
- The day plan goes by `hours`. `_readHours` in `index.html` reads the text clause by clause, and a plan offers a place only on a day and at an hour
  the text gives: 9 for coffee and breakfast, 12:30 for lunch, 6 for dinner, 10 and 3 for a thing to do. A text, a day or a time it cannot read counts
  as open. Write `7am to 1:30pm Tue to Sun, closed Mon`, with "to" and no dash, and put a doubt behind a comma ("some listings say later"). Shave
  ice, sweets, juice and coffee are never a lunch (`_PLAN_SNACK` goes by `type`). The area in `r` has to be one of the island's own ("East Side", never
  "Lihue"): five Līhuʻe places were in no plan and no list until Dec 26 2026. `.github/checks/scoring-check.js` fails when a plan holds a place on a
  day its hours call it closed.
- On Maui, Oʻahu and Hawaiʻi Island a closed shop, restaurant or truck is in `scripts/data/places_closed.json`, with who says so and on which day
  (Kauaʻi's are in `closed` of `scripts/data/kauai_lists.json`). Its records are out of `data/*.js`, and its `line` stands under the intro of every
  food or gift list that would hold it, because guidebooks still send people there. A place that expects to open again may keep one card, in `acts`,
  with hours that open "Closed for now": the app reads those words (`_shutNow` in `index.html`), so no day plan and no row of places nearby offers it,
  `scripts/export_places.mjs` takes its tags off, so no list for kids or rain holds it, and its page asks "Is it open?" first. Punaluʻu Bake Shop is
  one, since Hurricane Lala flooded it in August 2026. Puʻukoholā Heiau is the other: the National Park Service closed the site in December 2026 for a power
  outage, and `pages` in its entry names the three pages kept by hand that say so. The day it opens its hours are "8:30am to 4:30pm daily, holidays included",
  its price "Free", and it gets an entry in `hours_read.json`. The restaurants, trucks, bars and shops of the three islands were looked up on Dec 26 2026, the
  supermarkets only in part. The search that finds a closure: the name with yelp.com as the only site, because Yelp puts CLOSED or TEMP. CLOSED and the
  month in the title. A listing lags, so say who says it. The day a place opens: put its records back from git history, the old hours, price and tip on the card, take it out of the file, then run
  `node scripts/build_assistant_data.mjs`, `build_gift_pages.py`, `build_food_pages.py`, `build_place_pages.py`, `build_near_pages.py`,
  `python3 scripts/live_map.py` and `python3 scripts/test_list_pages.py`.
- A page builder run by hand writes more than the change you made. Afterwards run
  `python3 scripts/build_page_cards.py --no-draw` and `python3 scripts/live_map.py`, and after
  `scripts/build_best_pages.py` or `scripts/build_season_pages.py` run `python3 scripts/add_list_map_question.py` first.
  Then read the diff: put back a page that changed only in its date, and put back a title where the builder's differs
  from the one on the page (later scripts shortened those). `scripts/build_lang_pages.py` and the fact list builders
  rewrite every page they own, so keep only the pages your change is on. The other builders leave a page alone when nothing but its date,
  its live map and its share picture would change (`write_page` in `scripts/build_today_pages.py`). Until Dec 28 2026 they did not, and 33
  pages the daily job builds said "Updated" with a new day each morning.
- Last of all, before the commit, run `python3 scripts/sitemap_lastmod_from_git.py`. It gives each page whose text changed the day of that change, in
  `sitemap.xml` and on the page, because Google goes by those days when it decides what to read again. Until Dec 27 2026 442 of 1,683 were older than
  the last change of their page, some by five months. A change of a dozen words counts, a new header or script does not. Its check is
  `python3 scripts/test_sitemap_lastmod.py`. The daily job runs it too, for the pages that it has just written.
- Bing hears of our pages through IndexNow (`scripts/indexnow_new_urls.py`), and every address we send counts against the ones it reads, some 60 a day in
  December 2026. A push sends the pages that are new or whose day in the sitemap moved. The daily job sends the ones that say something else in a search result
  than before (a surf alert that starts or ends), and the four island pages once a day. Until Dec 29 2026 it was every page whose file had changed: some 12,000
  notices in four days, about 10,000 of them for a text that was the same, while Bing held 353 of our 1,700 pages. After a change there or to one of the two
  workflows run `python3 scripts/test_indexnow.py`. The count is in Bing Webmaster Tools, IndexNow, Indexing Insights: compare it on Jan 5 and Jan 15 2027.
- A pin is read by more than the map. A beach gets the State's water advisories within 500 m of its pin and the bacteria tests of the State's
  stations within 600 m of it, a partner's widget asks for wind and waves at it, the pages measure "close by" from it, and the Dashboard gives directions
  to it. Until Dec 26 2026 some 320 of 750 pins stood too far from the place they name, 68 of them beaches: ʻAnini, Kekaha and 16 more had no State test
  because of it. A beach pin goes on the sand by the lifeguard tower, or where most people get in. Read the spot at the State's own testing station
  (`scripts/build_water_stations.py` knows where they are), at the agency, or from the street address, and draw it on a map before you trust it: two
  of our sources had the same wrong point. After moving one run `node scripts/build_assistant_data.mjs`, `python3 scripts/build_water_stations.py`,
  `node scripts/build_embed_data.mjs`, `node scripts/build_card_points.mjs` and `build_embed_data.mjs` again, `node scripts/build_dashboard_places.mjs`,
  `python3 scripts/sync_nws_copies.py` (a beach page asks for its reading at its own copy of the pin, and tells search engines the same spot),
  `python3 scripts/build_today_links.py` (the two nearest beaches at the foot of that page), the page builders, `python3 scripts/live_map.py`, then `python3 scripts/test_pins.py`.
- A partner card reads its wind and its waves at a point it may share with other beaches (`netlify/functions/data/card_points.mjs`), and that point is
  never more than 4 km from the beach. Until Dec 27 2026 two beaches shared one whenever the models gave them the same numbers. Then Open-Meteo changed
  its cells, Sugar Beach in Kīhei showed the 8 feet of Kahului on a day with 2 of its own, and two Kauaʻi beaches showed nothing. `node tests/nws/cards_feed.mjs`
  measures every distance. The file is written by `node scripts/build_card_points.mjs`, which needs a network that lets it reach Open-Meteo's wave model.
- A link in a mail opens the page of the free widget ready to copy: `/embed/?island=maui&beach=baldwin&for=Blue+Reef+Dive+Shop` fills in the island, the beach and
  the name of the business, which makes the site's tag (`island=any` for a site about all four). The name of a person never goes into such a link. `&kind=post` opens the fourth tab, a text to copy, the address
  of the app on that island and a picture, for a group that cannot add code: the post of the Kihei Community Association with such a link sent 32 people in two days (December 2026), and nobody
  had copied a code that week. Its words stand once, in `POST` in the script, are true on a card without a reading ("at many beaches"), and the tab says that some links in the app earn a
  commission. After a change to `embed/index.html` run `node tests/embed/run.mjs` (6 seconds).
- The Dashboard prints its own copies of the Kauaʻi records (`EXP`, `INFO` and `DATA` in `dashboard.html`), and `creator-dash.html` picks from
  `creator-pois.json`. Never edit those by hand: `node scripts/build_dashboard_places.mjs` writes every value again from the record with the same id and
  takes out a place the map no longer has. Ten beaches had old lifeguard hours there. Run it after any change to a Kauaʻi record.
- `steward.html` (the edition for nonprofits, four islands) and `p/demo.html` (what a rental car company is shown) are older copies of the app. The same script
  writes the map's Kauaʻi lists into both, word for word, with its tours, their rules and its market times. The other three islands come from `data/*.js`, as
  on the map. Until Dec 27 2026 both held the lists of the summer: Salt Pond as an open beach for kids, closed restaurants, tours that sell another tour. What
  the map says of a surf, storm or flood alert, a State water advisory or a closed trail is added around their old functions by
  `scripts/nws_surf_copies.inc.js`. So a new rule in the app needs a line there too. A place that is closed (`park_closed`) is not on them at all. `node
  tests/nws/copies.mjs` (10 seconds) opens every card and every Swap list of both and holds them to the map.
- A surf alert counts from 24 hours before it starts. In that time nothing on a beach it covers reads green or "calm", its pin, its shore chip and the
  kids picks included, and the card says when the alert starts (`nwsAhead`, `c.nws_soon` and `nwsHold` in `index.html`). The wave height stays. A card
  under an alert also names the one that follows (`nwsNext`): on Dec 27 2026 an Advisory ran until midnight and a Warning took over. Only the island
  picker and the chip at the top of the map speak of alerts in force alone. An end at midnight reads "until Sun Dec 27, 11:59 PM" and a start then
  "Mon Dec 28, 12:01 AM" (`nwsWhen`), because "Mon, 12 AM" is taken for either night.
- A trail or an activity by the sea names the surf alert on its card, as a beach does. It carries `sea`, the shores it lies on or its path runs along,
  each as `[forecast zone, degrees the shore faces]`, or `beach_id` when the place is one of our beaches: then the card says word for word what that
  beach's card says, the State's water advisory included. `nwsPlace` in `index.html` reads both, and "Best trails now" leaves out a trail while an alert
  covers its shore, starts there within 24 hours or could not be checked. Until Dec 27 2026 only a beach did it: 19 trails, among them Kalalau and Kaʻena
  Point, and 37 activity cards, 26 of them beaches with a second card on the Family tab, said nothing under a High Surf Warning. A new trail or activity
  gets one of the two, or a reason in `OUT` of `scripts/test_sea_places.py`, which measures every pin and path against the coast. After a change run it
  and `node tests/nws/places.mjs`, which opens all 218 cards on 20 made up days. A place on two shores names a Warning at the other one, and not when the
  one that follows on the first already is a Warning by that hour. That rule stands in `nwsPlace`, in `mark` (`scripts/page_alert.inc.js`) and in `alertOn`
  (the link previews).
- A tsunami, a hurricane and a tropical storm alert go by island, not by shore, and come before everything else. Until Dec 27 2026 no card and no page of
  ours read one: on a made up day with a Tsunami Warning and small surf the app said "Calm conditions today". `NWS_RANK` in `scripts/nws_surf.inc.js`
  puts all nine alerts in order of strength, and `NWS_WORDS` holds what every surface says of the seven that go by island: the call, why, and what to do,
  after the Weather Service's own definitions. Change a word there and in the two dictionaries, nowhere else, then run the scripts of the next paragraph.
  One without an end of its own runs until the Weather Service takes it back: it counts for a day after our last answer, a storm for two. While one is
  out (`nwsHalt()` in `index.html`, all but the two storm watches) the app offers nothing to do on that day: no beach, trail, tour or day plan, no
  directions to the shore, no lifeguard hours, and no tide under a tsunami alert, because a sea that draws back then is no falling tide. Under a storm
  watch nothing is green, today stays open and the two days after it get no plan. A new card, list or button asks `nwsHalt()` before it sends anyone
  anywhere, and holds `nwsBigHere()` when it covers the bar under the header. The lobby screen (`?mode=screen`) shows the alert in place of the beaches,
  the Dashboard in place of its picks, the connector as `what_to_do`. A Hurricane Watch beside a Tropical Storm Warning adds its two sentences and never
  its own call, which is the weaker one.
  `tests/nws/big.json` holds seven made up days. After a change run `node tests/nws/big.mjs`, which opens the app on each of them on four islands, and
  the tests of the next paragraph, which read the same days, with `tests/mcp/run.mjs`, `tests/tours/run.mjs` and `tests/lang/screens.mjs`.
- A flood alert goes by an area and not by a shore, and a flash flood is the danger on the trails and in the valleys here. Until Dec 27 2026 nothing of ours
  read one: on a made up day with a Flash Flood Warning over Hanalei the app put Kalalau under "Best trails now". `scripts/nws_flood.inc.js` holds the five alerts,
  their words and the rule for which place they speak of, and stands word for word in `index.html`. A place counts within 3 km of the area, a trail as far as
  it is long (12 km at most). A watch covers whole counties, so it is only on places by a stream. The area comes with `/api/wx?k=alerts` (`trimAlerts` in
  `netlify/functions/wx.mjs`). `stream` on the record of a trail, an activity or a beach says that a stream crosses the trail, runs by the place or reaches the
  sea there, and needs a source: `scripts/test_stream_places.py` fails when the words of a card name a stream and the record has neither `stream` nor a reason in
  `OUT` there. On a tour `stream` is the place on the river as [lat, lon], and every entry of `WALKS` and `PLAN_BIKE` has its own place as `at`.
- What a flood alert does: no beach in its area is green or a kids pick, and one where a stream reaches the sea has brown water. "Best trails now" and the day
  plan leave out the area, and any trail by a stream while one is anywhere on the island. A Flash Flood Warning is also in the bar under the header, on the
  lobby screen and on every page of its island. A watch changes no call at a beach. A storm alert comes before it, high surf after a warning and before an
  advisory. The Dashboard looks up Kauaʻi's places at their own pins (`floodPin`, `TOUR_AT`), the partner cards say it through `nwsWet` in
  `scripts/embed_nws_card.inc.js`, the older copies through `scripts/nws_surf_copies.inc.js`, the preview of a shared link by the pin on the place's own page. An alert ends on any quarter hour, so its time is written with
  minutes, in Japanese and Hindi too. `tests/nws/flood.json` holds six made up days. After a change to the rule, to a `stream` or to a word run
  `python3 scripts/sync_nws_copies.py`, `node scripts/build_assistant_data.mjs`, `node scripts/build_embed_data.mjs`, `node scripts/calm_now.mjs --asset` and
  `--pages`, `node scripts/page_alert.mjs --asset`, `node scripts/build_dashboard_places.mjs`, then `python3 scripts/test_stream_places.py`,
  `node tests/nws/flood.mjs` (20 seconds) and the tests that read the same days: `cards.mjs`, `today.mjs` and `pages.mjs` in `tests/nws/`, and those in
  `tests/calm`, `tests/share`, `tests/share-preview`, `tests/mcp`, `tests/tours`, `tests/dashboard` and `tests/lang`.
- The pages people land on from search (764 with the live map: trails, activities, markets, lists, food, towns, guides, months, seasons, statewide) and
  the 319 pages in Japanese and Hindi name the alert in force right under their title. Until Dec 27 2026 none of them did. `scripts/page_alert.inc.js`
  holds what is said on which page: a tsunami or a storm alert on every page of its island; a surf alert on the page of a place it covers, in the words
  of that place's card in the app; on a page whose text links to such places, their names; on a page about the sea that names none, how many of our
  beaches are under one; on a page about food, a market or another month, nothing. No page says that there is no alert, and a check that failed changes
  nothing. `scripts/page_alert_live.inc.js` reads from the page itself what it is about. `node scripts/page_alert.mjs --asset` puts the two together with
  the matcher, our beaches, the trails and activities by the sea and the app's own words in the two languages, into `assets/page-alert.js`,
  `page-alert-ja.js` and `page-alert-hi.js`. `live-map.js` loads the first on every page with the map block that has no alert line of its own (the beach
  pages and the pages with the calm list have one), the language builders write the tag of the others. Run `--asset` after a change to the matcher, to the
  name, zone or facing of a beach, to `sea` or `beach_id`, or to a word of an alert in either dictionary, then `node tests/nws/pages.mjs`: it opens every
  page and compares each box with the app on the days of the other alert tests (`--only=/trails/` for a part).
- What ChatGPT and Claude get from us (`netlify/functions/mcp.mjs`) names the alert too. Until Dec 27 2026 only the live readings of a beach did: a list of
  beaches, trails, things to do or rip currents, the facts of one beach and the tide times came without a word on a High Surf Warning or a Tsunami Warning.
  `bookOf` in that file holds the rule. `say_first` opens the answer, `alert` stands on the row of each place, places with none come first, and `alerts` is
  for the card. Under an alert to keep away from the shore no answer says where to swim, one on tides gives no times (tsunami), and the card has no lifeguard
  hours and no button to a beach. An answer from our records reads the alerts at most once a minute and waits 2.5 seconds for them. The line of a place comes
  from the functions of our pages: `node scripts/page_alert.mjs --asset` writes them to `netlify/functions/data/nws_lines.mjs`. The card is
  `netlify/functions/card/beach-card.html`: after an edit run `node scripts/build_assistant_data.mjs`, which copies it to `data/card.json`. After a change to
  any of these run `node tests/mcp/run.mjs` and `node tests/mcp/buttons.mjs` (with `--alerts` only the cards under an alert, ten seconds).
  A change to `docs/server.json` on main is published to the public MCP registry.
- The same file reads the State's water advisories (`stateWater`, five minutes in memory, and the last good list for three hours). `water_advisory` stands on
  the row of a beach that one closes, and such a beach comes after the others. `water_advisories` holds each with its place, its day and what to do. In an
  answer on one beach right now an empty list means that none was open at `water_advisories_read`, so "is there a brown water advisory at Hanalei" has an
  answer. `stay_out` on one beach says that a surf alert, a flood by a stream or an advisory closes it, and then no sentence on where to swim follows. A list
  that could not be read is named in `unavailable`, never taken for none. Beside an alert to keep away from the shore nothing of it is said.
- The State's water advisories (brown water, bacteria, a sewage spill) come from `/api/water`: `?island=` with the rivers and the bacteria tests, `?k=adv` with the
  open ones of all four islands. Until Dec 27 2026 only the app and the Dashboard read them, and seven were open on Kauaʻi. `scripts/state_water.inc.js` holds
  what a page needs: which are for a beach (`dohFor`), whether one closes it (`dohStop`: one of its own, or brown water over the island where a stream reaches the
  sea), the sentences of its card (`dohSays`) and the dated line (`dohLine`). They are the words and the rule of `_W_ADV`, `waterFor`, `waterStop` and
  `_stateAdvNotice` in `index.html`: change both. A beach page names one in its boxes, in the box at the top and in the message of Text your group, and does not
  read calm while the list cannot be read and named one the last time. The calm lists leave out a beach that one closes. A page people land on from search names
  the beaches it links to, a page about one island all of them, pages in Japanese and Hindi count them. The daily job writes the line, the lists and a dated start
  of the search description. That none is open is said dated and inside `data-nosnippet` only, and no page calls water clean.
- The partner cards, the link previews, the connector and the two older copies of the app have the same rule since then. `scripts/sync_nws_copies.py` writes it
  to `netlify/functions/data/state_water.mjs` for the previews and the connector and into the copies, `scripts/build_embed_data.mjs` puts it into the cards
  (`wetSay` in `scripts/embed_nws_card.inc.js`). A card never sends anyone into the water at a beach that an advisory closes, high surf or not, and the card of
  a whole island counts the beaches with one. `node tests/nws/cards.mjs`, `copies.mjs` beside it, `tests/share-preview/run.mjs` and `tests/mcp/run.mjs` read
  made up lists on every beach.
- The four pages `/hawaii/brown-water-advisory-<island>` give every place on the State's list, ours or not. The block at the top is `scripts/water_now.inc.js`,
  for the daily job and the browser alike. The rest is `scripts/build_hawaii_pages.py`, with a count of how often each beach has had one since May 2023 from
  `scripts/data/brown_water_history.json`: `node scripts/brown_water_history.mjs` reads the State's closed ones again, a few times a year. After a change to any of
  this run `python3 scripts/sync_nws_copies.py`, `node scripts/water_now.mjs --asset`, `node scripts/calm_now.mjs --asset` and `--pages`,
  `node scripts/page_alert.mjs --asset`, then `node tests/water/run.mjs`, `node tests/water/pages.mjs` (the pages against the app on made up days, 45 seconds, with no
  other browser test going), `tests/calm/run.mjs`, `today.mjs` and `pages.mjs` in `tests/nws/`, `tests/share-preview/run.mjs` and
  `python3 scripts/test_prerender_conditions.py`. Both page tests find their pages through `tests/nws/site.mjs`.
- `/hawaii/high-surf-warning-today` answers its own question: each alert by island and shore, until when, with a link to every beach it covers
  (`alertsNow` in `scripts/page_alert.inc.js`). The daily job writes the answer and a dated start of the search description into the page
  (`high_surf_now` in `scripts/prerender_conditions.py`), the browser writes it again from the alerts it has just read. `scripts/build_hawaii_pages.py`
  keeps the answer that stands in the page. A search description never holds a tsunami or a storm alert and never says that there is none.
- The beach rows of the Waikīkī lists (`zones` of Oʻahu in `index.html`) print no condition of their own: `b` names our record of the beach, and the row
  says what its card says. Until Dec 27 2026 sixteen of them were "calm" on any day. The tip of a row opens with the lifeguard, because a phone shows two
  lines of it, and has its Japanese and Hindi.
- Which beach an alert covers is decided in `scripts/nws_surf.inc.js`, which stands word for word in `index.html`. After a change there or in the alert
  block of `index.html` run `python3 scripts/sync_nws_copies.py` (Dashboard, 154 beach pages, `steward.html`, `p/demo.html`),
  `node scripts/build_embed_data.mjs` (the partner cards are built from `scripts/embed_badge.tpl.js` and `scripts/embed_multi.tpl.js`: an edit in
  `embed/badge.js` is lost), `node scripts/calm_now.mjs --asset`, `node scripts/page_alert.mjs --asset`, then `node scripts/calm_now.mjs --pages` (the
  island and snorkel pages hold the answer and the address of their script). The tests share the days in `tests/nws/cases.json` and what each beach has on them in `expected.json`,
  written by `node tests/nws/run.mjs --update`: the alert, `_then` the one that follows and `_due` the one to come. Run `run.mjs`, `calls.mjs`,
  `cards.mjs`, `picker.mjs`, `pages.mjs`, `copies.mjs` and, with no other browser test going, `today.mjs` in `tests/nws/`, then `tests/calm/run.mjs`,
  `tests/share/run.mjs`, `tests/share-preview/run.mjs`, `tests/dashboard/run.mjs` and `python3 scripts/test_prerender_conditions.py`.
- The way a beach faces (`facing`) and the further ways its waves come in (`swell_facing`, one direction or a list) are measured, never taken from the name of
  its shore. `effShore` in `index.html` takes the largest height of them all. Until Dec 27 2026 the 13 beaches with a wrong direction read the sea of another
  shore, and at 37 a second way in was missing. Kapalua Bay stood as open to the southwest and read 1 foot on days when north swell broke in the bay. The
  directions were chosen against a year of the University of Hawaiʻi's nearshore wave model (PacIOOS SWAN, every second day): compare it with `effShore`
  without the reef factor on both sides, or every reef beach comes out wrong. The tables, the evidence and the beaches left as they are stand in the project's
  files, `seo-research/swell-directions-dec-27-2026.md`. `swell_side` names another side's offshore point for a beach that its own side's point does not see
  (Pololū). A surf alert still goes by `facing` alone. The Weather Service's forecast by shore goes by both (`shores` in `scripts/surf_forecast.py`), and so
  does the line about the winter swell on the beach pages of Maui and Oʻahu (`winter` in `scripts/build_today_pages.py`). The word for a shore, north, east,
  south or west facing, comes from `facing` in every list. After a change run `python3 scripts/test_facing.py` (with an id it prints how the coast runs
  there), `node .github/checks/scoring-check.js "$PWD" --update` and `node tests/nws/run.mjs --update`, and read what changed in both before you keep it.
- A beach with `reef:true` loses 60 percent of short waves, and nothing of a long swell that comes straight in (`reefFactor` in `index.html`), because such a
  swell breaks on the reef. Until Dec 29 2026 the flat cut stood for every swell but a south one on a south facing reef: Pipeline read 3.5 feet with 10 to 14 in the
  forecast, and ʻAnini could be green under 8 feet of long swell. The rule was chosen against 49 reports by the County lifeguards (`api.weather.gov`, product OMR,
  which keeps seven days) and 181 days of the University of Hawaiʻi's wave model at all 81 reef beaches. The numbers, the scripts and what is still open are in the
  project's files, `seo-research/ideas/lifeguard-surf-observations.md`. The seconds in `REEF` are those of our feed, an average period, some 1.4 times shorter than
  the peak period of a surf report. A later day is read from its largest height and its longest period, so it stands some 0.4 feet above its own worst hour.
  `reef_barrier` on a record keeps the cut: at Kualoa a barrier reef lies far out in front, at Pokaʻi Bay a breakwater. A south swell on a south facing reef still has its older, slower ramp
  (`T0` to `T1`) and reads about a foot low: check it against a summer of lifeguard reports before April 2027. After a change to `REEF`, to `reefFactor` or to a `reef`
  run `python3 scripts/sync_nws_copies.py`, `node scripts/build_embed_data.mjs` and `node scripts/tour_day.mjs --asset`, change `dashboard.html` by hand, then run
  the test of the next paragraph, `node tests/tours/run.mjs` and `node tests/dashboard/run.mjs`.
- The wave height is worked out the same way in five places, and `node tests/plan-shore/run.mjs` holds the other four to the map: the partner cards
  (`scripts/embed_surf.inc.js`, the directions in `scripts/build_embed_data.mjs`), the two older copies of the app (`WAVE HEIGHT COPY` and `BEACH SCORE COPY`,
  written by `scripts/sync_nws_copies.py`) and the Dashboard (`effShore(R,b)` there, `sf` and `sh` in its table). The Dashboard reads the sea off each shore of
  Kauaʻi, now and by the hour, from `/api/wx?k=hours&island=kauai` (`hours` in `netlify/functions/wx.mjs`). Until Dec 27 2026 it read one point off Līhuʻe for
  the whole island and gave Hanalei under 1.5 feet on days when the map gave 4 or more.
- The line at the top of a beach card is the app's one answer about getting in the water, and nothing else the app says about that beach is bolder.
  Until Dec 27 2026 that line changed with the filter (with Snorkel on, most cards said "Stay out" on a flat day), a quick answer said "look good" under
  a caution, a saved beach read "Calmer today" at 5 feet of surf, and the mark for surfing was green at any height. `outWhy` (the reason to stay out)
  and `listStatus` (green in a list only when swimming or snorkeling scores green) hold the rule, and a mark in `_intentV` is never green by default.
  A wave height has one word in the app and on the Dashboard: `surfWord` (Flat, Small, Moderate, Big surf). "Calm" and "calmer" are calls, never
  heights. A sentence on the card needs an element of its own, or it stays in English in Japanese and Hindi. `node tests/nws/calls.mjs` opens every card
  on four islands at seven wave heights and reads it in all three languages.
- `new Date()` is the clock of the phone, and half of the visitors plan from another time zone. `hstNow()` in `index.html` is Hawaiʻi's clock,
  and `hstClock()` writes an hour of it, with "Hawaiʻi time" behind it on a phone elsewhere. Until Dec 27 2026 someone in New York saw night on
  every pin from 1 PM in Hawaiʻi, another tide, and tomorrow's forecast as today's. The tide on a card is NOAA's own hourly predictions
  (`LIVE.tide_day`, `tideAt`), never a drawn wave. `node tests/clock/run.mjs` opens the app in five time zones at nine moments and holds the list of
  lines that may read the phone's clock (`PHONE`): a new one needs its reason there.
- A wind, a UV index and a current have one word each in the app, as a wave height has: `windWord`, `uvWord`, `channelLevel`. No current is green, and only
  a wind from the northeast or the east under 22 mph is called trade winds. The map's filter colors the pins of the map and nothing else: the
  Family tab, the day plan and the Outlook ask `waterScore`, which rates a beach for swimming and snorkeling.
- The color of a side of the island (`regionStatus`, in the shore bar and the Outlook) is made of the calls of its own beaches: green with at least half
  of its swim and snorkel beaches green and 3 feet or less beside it, red over 6 feet or with no beach to go in at. On Kauaʻi's west side and on Oʻahu's
  leeward side the height beside it is that of the most exposed beach, so calm lagoons never turn 8 feet green. Until Dec 27 2026 it counted six
  activities, sunset among them, and a side was green at 2 feet of surf with every beach on it under a caution. The day plan says "water
  looks calm" only of a green side. `_planWaterRank` decides which beach it may name: never a ledge, a surf break or a beach for walking, and on a
  later day none where the forecast is over the height at which a card says stay out. `node tests/nws/calls.mjs` compares all of it with the cards.
- A day plan that keeps people on land has its stops on land. `_planLandPick` takes a walk or the bike path (Kauaʻi), then an activity, then an easy or
  moderate trail. Never a beach with a second card among the activities (`beach_id`). In big surf or brown water nothing with a shore of its own (`sea`,
  `_PLAN_SHORE_WALK`), after a day of heavy rain no trail but the easy ones of Kauaʻi's west side, and what stands under a roof first. Nothing on a shore
  that an alert covers that day (`_planShoreNws`). With nothing left the day has one stop less. Until Dec 27 2026 a plan could say "We kept the day on
  land" and send people to Hoʻokipa or Lanikai, on eleven of the twelve sides of Maui, Oʻahu and Hawaiʻi Island. The Swap list of a stop goes by the same
  rules, and holds a beach only when `_planWaterRank` lets a plan name it. A record whose `r` is a town or a district (Honolulu, Central Maui) belongs to
  the side that names it in `also` (`ISLANDS`), after that side's own places: without it 34 places were in no plan. A plan shows 80 characters of the
  `note` of a walk (`WALKS`) and reads its `hours`, never the hours in its text. Kōkeʻe Natural History Museum is out of `WALKS` until someone
  confirms that it is open again after Hurricane Lowell. After a change run `node tests/plan-shore/land.mjs` and `node tests/plan-shore/run.mjs`.
- A saved place (the heart, "Save this day") is in one set for all four islands, `kbg_saves_v1`, by kind and id. It shows on the island whose lists have it
  (`_savedItem` in `index.html`), and the badge, the greeting at the start and "Clear all" go by what this island's list shows. Nothing is deleted because a
  list does not have it: it can be another island's, a partner's pin that has not landed yet, or a restaurant that opens again. The table of kinds
  (`KBG_SAVED_KIND_META`) asks for its lists when it needs them, because `repointIslandGlobals` swaps them. Until Dec 27 2026 it held Kauaʻi's, so on Maui,
  Oʻahu and Hawaiʻi Island a heart lit up and the place was gone at once. No id may stand on two islands. `steward.html` and `p/demo.html` have copies.
  After a change run `node tests/saves/run.mjs`: it taps one place of every kind on four islands, reloads, changes the island and comes back.
- The translation layer in `index.html` swaps one text node at a time. So a sentence that changes stands in an element of its own, and a text with a number
  needs a pattern (`I18N_PAT`): what a pattern catches is looked up in the dictionary only. `data-k` on an element names the entry to look up first, for a
  short word with two meanings. Labels (`aria-label`, `title`, `placeholder`) are translated when their element is added: one that is set later goes
  through `shT(...)` where it is written. It leaves `script` and `style` alone, because a script that arrives in pieces after the dictionary would not run
  once a piece is translated. Until Dec 27 2026 the safety notice every visitor accepts and the box jellyfish and runoff warnings came
  out in English in Japanese and Hindi. After a change to a text of the app run `node tests/lang/run.mjs`, then `node tests/lang/screens.mjs`,
  which opens the app's own screens in both languages and lists every text still in English.
- The translation layer never looks up the text of a script or a style block. The page's last script (the sunscreen check of a beach card)
  comes after the one that loads the dictionary, and until Dec 27 2026 a Japanese pattern (`(.+?) · (.+)`) matched its text when the dictionary
  landed before the end of the page: the text went back on one line, its first `//` comment took the rest and the script never ran. A pattern is
  anchored at both ends and `.+` takes anything, so a new one can match more than the text it was written for. After a change to the layer or
  to the end of the page run `node tests/lang/late.mjs`, which holds the end of the page back until the dictionary has been sent.
- The Today tab and the Home card of the Dashboard have code of their own for calls the guide also makes, so a fix in `index.html` does not
  reach them. Until Dec 27 2026 the tab never named a surf alert, put a park the County had closed and two trails the State had closed in front of
  hotel staff as good picks, and on another island read Kauaʻi's beaches with that island's surf. What an agency says now comes before the weather
  there. `OS_NOTICES` in `dashboard.html` holds the surf alerts, the State's water advisories and the river gauges: under an alert no wave height is
  shown, an answer older than 45 minutes never reads as "no alert", and a boat or a beach names an alert that starts within 24 hours and is not green
  until then, as in the guide. A closed park or trail (`park_closed` and `status`, copied from the records by the script above) is in no list and stands in the
  line "Not today". So is a sight that its card calls shut on this weekday or holiday, or for the rest of the day (`hoursShut`): until Dec 28 2026 the tab called
  the Kauaʻi Museum good for a rainy Sunday, when it is shut. The rule for which beach an alert covers and the functions that read the hours are copies
  that `python3 scripts/sync_nws_copies.py` writes, the second ones into the two older copies of the app too. The picks are for Kauaʻi only,
  as the tables are. After a change to the tab, to the alert rule or to a closure, run `node tests/dashboard/run.mjs`: it opens the tab on made up days,
  without a browser.
- A card prints no review score (Yelp, AllTrails, Google) and no note to ourselves ("verify", "coordinates"): the score is old the next day, and 140 cards
  had one. Where a fact was read goes in `source_notes`. A place that no source knows comes off: the map had an ʻAnini fishing pier that is not
  there and four food trucks nobody lists. `python3 scripts/test_pins.py` reads every card for both.
- No text a person reads holds a long dash, and `python3 scripts/test_long_dashes.py` reads all of them: the sitemap pages, the app, the Dashboard,
  the two older copies, the records, the dictionaries and the scripts on partners' pages. Until Dec 28 2026 some 900 texts had one. A builder took them out
  for the pages, so the pages read right and the map did not. Comments and regular expressions are left alone, and a dash that stands by itself is the mark
  for "no reading". `pcHours` in `index.html` turns a dash or a hyphen into "to" only between two times or two days: eight cards had printed a phone number as
  "(808) 967 to 7366", and `node tests/lang/run.mjs` now holds every phone number and web address in the opening hours.
- A full stop inside a record decides what the pages show of it. The top of a beach page is the `tip` in whole sentences up to 240 characters, and what is left
  stands under "The one thing to know". A row on a town page is the first 170 characters without any sentence about a death, and the answers take the first
  sentences of `danger`. So a new full stop can cut a warning off a page. Keep the advice in its sentence with a semicolon, and give it a sentence of its own when
  the one it stands in names a death. After changing a text, read what the pages make of it. The Japanese and Hindi beach pages take their words from
  `scripts/data/lang-beach-text.json` first and from the app's dictionary second.
- A builder takes today's date in Hawaiʻi time (`TODAY` in `scripts/build_today_pages.py`), never from the machine clock.
  The cloud and the daily job keep UTC, where it is already tomorrow after 2 PM in Hawaiʻi, and until Dec 26 2026 pages
  built in the afternoon said "Updated" with tomorrow's date.
- The screen holds still while a page loads, and each piece of that is a measured number. In the app the header, the filter row
  and the forecast strip keep their room before the live answer lands: `LIVE DATA ROOM` in the CSS of `index.html`, and the
  script in `<head>` that sets `os-norow` for a tour link and for a map in our own pages that gets no filter row. After a change
  to the header, a chip, the filter row or the strip, run `node tests/speed/run.mjs`: it opens the app on a slow connection it
  makes up, because on a fast one everything lands before the first paint and reads as zero, and it fails when the map or a
  button on it moves by more than 2px. On the pages, `assets/brand.css` draws device fonts at the width of
  DM Sans and Fraunces until those arrive (measure again if either font changes), and a species photo has its width and height
  on the tag from `scripts/data/species_photo_sizes.json`: after adding a species or changing its photo run
  `python3 scripts/species_photo_sizes.py`. The page checks run it with `--check`.
- The app asks for live conditions, surf alerts and water advisories from a script in `<head>` (`EARLY CONDITIONS`) while the
  page is still arriving, and `_early()` hands each answer to the request that would have asked for it, only when the address
  is the same letter for letter. So an address changes in both places: the head script, and `fetchLiveFeed`, `nwsFetch` or
  `waterFetch`. `_early` stands inside the surf alert block because `scripts/sync_nws_copies.py` copies that block into
  `steward.html` and `p/demo.html`. An early request the server refused is not sent a second time. `node tests/speed/run.mjs`
  counts the requests of a start: a kind asked twice means the two places no longer name the same address.
- While the Weather Service's feed is down, `/api/wx?k=alerts` is an error (502) that holds the newest list our server has read, as `last` with its
  own time, for a day at most (`alerts()` in `netlify/functions/wx.mjs`). A copy of that function that has just started hands on
  `netlify/functions/data/last_alerts.json`, which the daily job writes (`scripts/last_alerts.mjs`). The app, its two older copies, the Dashboard and the
  partner cards name the alerts on it, say that the check failed and when that list was read, and nothing turns green or calm. Until Dec 28 2026
  they had only the first half of that: the feed was down for half an hour that morning, in the middle of a High Surf Warning, and a phone that
  opened the app for the first time was not told of it. A list that a phone has read later than that one counts for more, and an alert without an end of
  its own runs from the hour of the list. Pages, link previews and the connector do not read `last`: a page keeps the alert that the daily job wrote into
  it. After a change run `node tests/nws/last_alerts.mjs` (5 seconds), then `run.mjs`, `picker.mjs` and `cards.mjs` beside it and `tests/dashboard/run.mjs`.
- `sw.js` keeps the app document once and opens it with no signal at every address of the app (`isAppPage`). When
  `CACHE_VERSION` changes it asks the host for each file's headers alone and downloads only a file whose ETag changed. It asks
  with HEAD because a 304 does not carry what `_headers` sets, and the stored page would keep yesterday's security headers.
  With no signal it has the small pictures that were on screen before, so a card opened for the first time lacks its own. `NO BROKEN
  PICTURES` in `<head>` leaves their places empty instead of showing the browser's broken picture, and `node tests/speed/run.mjs` checks it.
  "New version available" is for a page that a new version takes over while it is open. Until Dec 27 2026 every first visit got it too, over
  the Directions button of a beach card. The same test checks both.
- On a pull request a browser gate of "Dashboard gates" runs only when a file it reads has changed. The lists are `INPUTS` in
  `.github/checks/gate-plan.py`. A gate that reads a file not on its list fails at its `--verify` step, which names the file:
  add it to `INPUTS`.
- The Hawaiian night sky is the third tile of the Culture layer (`culture/sky.js`, fetched on the tap, or by `/?theme=culture&sky=1`). Names, texts and sources
  are in `culture/sky/names.json`, star places in `culture/sky/stars.json` (`node scripts/build_sky_data.mjs <d3-celestial data folder>`). A name needs a source that
  has it, and `kind` says whether it is an old name or one given in modern times. The words are ours: Stellarium's Hawaiian star lines are CC BY-SA and Bishop
  Museum's sky maps may not be adapted, so neither is copied. Nobody from a Hawaiian organization has reviewed the texts yet (December 2026). A star's house on the
  star compass goes by its declination, as in the tables of the Polynesian Voyaging Society. **Nothing there asks anyone to look at the sun or to point the camera at it.** By day a phone is
  lined up by the moon or by its own shadow, which falls exactly opposite the sun, and within 30 degrees of the sun the picture and the names go away. It
  opens with one play button and asks for the phone's place at once (`locate`), so that play has nothing to wait for: after a refusal or 8 seconds it goes on from the
  middle of the island, and a place of the last 12 hours is used again. That place is kept on the phone alone, to a tenth of a degree. "Looks off?" is the line up. A computer, or a phone that
  keeps its sensors to itself, gets the night from dusk to dawn in 20 seconds instead (`night`), and a computer a code to open the sky on a phone. A card has `find`, `story`, `nav`,
  `star`, `near` and `ly` in the names file, each fact from a source in `src`; the best time to see a star is worked out (`season`), never written. `west` in the names file holds the 57 bright stars without a Hawaiian name in our sources: where their western name comes from, what they are, where to look. `chant` is the line of the
  Kumulipo (chant fourteen, Beckwith's text and reading) that hangs the star in the sky: only for a name that stands there. The card wears the clothes
  of the ahupuaʻa card (`card` in `sky.js`): a framed chart of its patch of sky with names to tap, and the tabs Culture, Science, See it, Wayfinding and Sources. Its numbers are in
  `culture/sky/science.json` (`scripts/build_sky_science.py`, from the Hipparcos catalogue): light in suns, heat and rank are worked out from them. The distance stands under each name on
  the map and in the camera view (`farOf`), and a name keeps its side of the star while the sky moves. The
  Milky Way, the ridges and the face of the moon (`culture/sky/*.webp`) are paintings made with fal and laid where the real ones stand. Stars, lines and planets are always
  drawn from the data, never from a picture, and no picture there shows a canoe or a person. The layer is in English only. After a change bump `OS_CULTURE_V` and run `node tests/sky/run.mjs` (25 seconds; `--shots=DIR` saves pictures). A real compass and camera
  can only be tried on a phone.
- A tour company (`segment` is `tours`) has one page on the Store dashboard, `tour.html`, in `portal-shop/`, `portal/` and `portal-demo/`. All of it is
  `assets/store-tours.js`: the QR code to `/thanks/<slug>` with its review links, the link for booking confirmations, the monthly report. `app.js` sends such a
  company there and leaves shops alone. How it looks is `assets/store-flow.js`: the teal band, tabs and cards of the hotel Dashboard, with the values of
  `dashboard.html` (Nick on Jan 1 2027: it has to match the other Dashboards). Home, Guest activity, QR codes and Take the tour are `assets/store-home.js`, laid
  out as `/concierge` (Nick the same evening: "take what we need and harness to this"): the status bar, four numbers, needs attention, conditions now, what guests opened, the guide
  itself. Its alerts are read by `assets/store-notices.js`, which `python3 scripts/sync_nws_copies.py` writes from `OS_NOTICES` in `dashboard.html`: never edit it by hand. `thanks.html` is what the guest sees, with the links from `get_thanks_page` (oceansafe-store, migration 0039). Every guest
  gets the same question: no stars first, no reward, always a way past it, because Google takes reviews down otherwise. The rule for which links are
  taken stands in three places, `thanks.html`, `assets/store-tours.js` and the migration: change all. We count taps on a review link and never say a review was written. The report
  (`netlify/functions/tour-report.mjs`) answers the owner alone and shows no count under 10. It takes `days=7`, 30 or 90, or a month. A line
  under a number is drawn only when every step of it has 10 people, and the hours, the codes and the line may fail without taking the rest along. `/tourdemo` is the page with a made up company. `/tourdemo?for=Blue+Reef+Tours&island=maui` puts a name on it for a company to look at. That sample says so on every tab and
  shows no link to copy: pasted into a real booking system it would send guests to a page that counts nothing. After a change run
  `node tests/thanks/run.mjs` (10 seconds).
- The Rentals tab of that page (`assets/store-rentals.js`) and the Rent gear button on the map (`assets/rentals.js`, loaded only for guests of a tour company's own link)
  use what the store had: a rental is a product whose title ends in its length ("Snorkel set, 1 day"), a booking is an order with `rental_return_due`. No money, deposit
  or phone number passes through us. Paying in the app is switched off for real accounts (`PAY_OPEN` in both files, off until Nick opens it), so every guest calls the company. Once it is on, it is for the islands in `SELLABLE_ISLANDS` of `index.html` alone. The tests run with it on. No gear can
  be booked while an alert keeps people off the shore (`nwsHalt`). Off Kauaʻi the tab speaks of no Square and no bookings, and without a phone number there is no button.
  `&pay=1` shows the demo as on Kauaʻi. Guests of a tour company are offered no other company's tour (`_noTours` in `index.html`): a new place that sells tours asks it. Gear without a
  photo shows one of our drawings, picked by its name (`DRAWN` in `assets/rentals.js`). "Write a text" makes a reminder, a late note or a thank you with the review link, and opens it in the company's own
  texts: OceanSafe never sends a text and never keeps a guest's number. Home holds the app itself in a small frame, with `desk=1` so that it is not counted. After a change run `node tests/rentals/run.mjs` (20 seconds).
- Settings and the first time setup of a tour company are `assets/store-setup.js`: business info, payments, bringing over items and rentals. The setup opens by itself once in a
  browser, after the password was asked, and never on `/tourdemo` (`?setup=1` opens it there). Square links through `square-connect-start`. Its answer comes back to `/portal/dashboard.html`, and
  `toTourPage` in the three `app.js` hands it on. Stripe (`connect-onboard`) brings no items. Clover has no link, because it has to approve an app of ours first: never promise it. An item with a
  length at the end of its title is a rental, any other is for sale, and the guest's sheet shows both. What comes in stays hidden until the company has said what each item is. `catalog-sync`
  writes Square's names again on each run, so the lengths chosen here are put back after it (`fromSquare`). A website or a file goes through `assets/store-import.js` and `/api/store-import`.
  None of it switches on paying in the app (`PAY_OPEN`). After a change run `node tests/setup/run.mjs` (20 seconds) with the two tests above.
- A visitor on /sales and in the widget report is everybody on our own address except our own browsers (`?team=1`) and the known robots, which stand once, in
  `netlify/functions/data/robots.mjs`. On Dec 30 2026 a robot from Singapore was a third of the people we counted that day. The robots so far came as desktop
  browsers and not all of them are known, so a number that goes to somebody outside is counted on phones (`&dev=Mobile`). After a change there or to a query of
  one of the counters run `node tests/usage/robots.mjs`: it reads every query they send.
- The operator surface is called the **Dashboard** in anything a person reads.
  "Console" is retired from user-facing copy.

## Editing rules

- Change the element asked about and the CSS or JS that belongs to it. Nothing else.
- Do not reformat, re-indent or tidy surrounding code. The diff should be readable
  as one idea.
- Match the code and copy already around you.
- **No em dashes or en dashes** in any copy, comment or commit message. Use a
  period, a comma, a colon, or two sentences.
- No emoji as an interface icon. Inline SVG.

## Scope

Anything on this branch is fair game, pricing included. Prices, tiers and plan
framing are being reworked, so the old numbers are not canon and are not worth
preserving. Change what the request asks you to change.

Two things still hold, because they are factual rather than commercial:

- Islands are Kaua'i, Maui, O'ahu and Hawai'i Island. No others.
- No efficacy or impact claim. There is no defensible OceanSafe number for
  drownings, rescues or incidents prevented, so do not write one.

## After an edit to index.html

It is cached by the service worker. `sw.js` `CACHE_VERSION` has to be bumped or
the change never reaches a guest. The editor lists this for you under
**Before this ships**. Flag it in your reply, do not bump it yourself.

## Deploying

You do not, and neither does the editor. Edits stay on the branch. A session ends
with a handoff document, the owner agrees the changes, and only then does a
separate pass apply and ship them. That, plus a one-line rollback to
`editor-restore/<branch>`, is what makes the wide scope above safe. Say what you
changed in one sentence and stop.
