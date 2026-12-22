# Organic traffic baseline, 21 December 2026

The starting line for the organic traffic build. Every later read is compared with this file. The weekly reads go in `docs/organic-rank-log.csv`, one row per query per Monday.

## Search Console, 15 September to 14 December 2026

| Measure | Value |
|---|---|
| Clicks | 397 |
| Impressions | 16,000 |
| Average position | 9.3 |
| Third-party pages linking to the site | 0 |

Source: the 21 December audit. Search Console and Bing access is not granted to this build yet, so there is no per-query or per-page export here.

## Visit counting (ph.js)

| | Sitemap URLs | Counted | Not counted |
|---|---|---|---|
| Before this change | 1,423 | 415 | 1,008 |
| After this change | 1,423 | 1,423 | 0 |

Measured by `python3 scripts/check_ph_coverage.py`, which now runs in CI on every pull request and every push to main. The audit estimated 1,099 uncounted files out of 1,876. The figure above is the measured one, taken from sitemap.xml.

## IndexNow backfill

Sent 21 December 2026 with `python3 scripts/indexnow_new_urls.py --all --sample 60 --send`. Response read back:

```
1423 urls in sitemap.xml
24 urls checked live; IndexNow status [200] for 1423 urls
```

## Conversion baseline

Not measurable yet. Before this change 1,008 of 1,423 pages sent no visit, and no page sends open_map_click, nearby_click, share_click, install_accept or operator_cta_click. The first real baseline is the first full week after this change is live on production. The proposed targets stay as written in the brief until that week is read.

## Rank log: 30 fixed queries

Read 21 December 2026 in Google, in a real Chrome browser in the US, first results page only, each site counted once. English queries used hl=en and gl=us. Japanese queries used hl=ja and gl=jp from a US connection, so read them as a guide and not as what a searcher in Japan sees. The 15 December column is the earlier read in `assets/sales-search.json`.

| # | Query | 21 Dec | 15 Dec | Our page |
|---|---|---|---|---|
| 1 | kauai beach conditions today | not on page 1 | not on page 1 |  |
| 2 | is it safe to swim at poipu beach today | 2 | 3 | /today/poipu |
| 3 | is hanalei bay open for swimming | 3 | 3 | /today/hanalei |
| 4 | poipu beach today | 6 | 4 | /today/poipu |
| 5 | is queens bath open today | 3 | 7 | /today/queens_bath |
| 6 | two step beach conditions today | 6 | 6 | /big-island/today/honaunau_two_step |
| 7 | kauai ocean safety | 9 | 9 | / |
| 8 | hawaii beach safety | not on page 1 | not on page 1 |  |
| 9 | maui beach conditions today | not on page 1 | not on page 1 |  |
| 10 | oahu beach conditions today | not on page 1 | not on page 1 |  |
| 11 | big island beach conditions today | not on page 1 | not on page 1 |  |
| 12 | hanauma bay conditions today | not on page 1 | not on page 1 |  |
| 13 | hawaii rip currents | not on page 1 | not on page 1 |  |
| 14 | is it safe to swim in hawaii today | not on page 1 | not on page 1 |  |
| 15 | sea turtles kauai | not on page 1 | not on page 1 |  |
| 16 | waikiki beach conditions today | not on page 1 | new query |  |
| 17 | is it safe to swim in oahu right now | not on page 1 | new query |  |
| 18 | lanikai beach conditions today | 7 | new query | /oahu/today/lanikai |
| 19 | hanauma bay open today | not on page 1 | new query |  |
| 20 | north shore oahu beach conditions today | not on page 1 | new query |  |
| 21 | kaanapali beach conditions today | not on page 1 | new query |  |
| 22 | is it safe to swim in maui today | 7 | new query | /maui/today/ |
| 23 | wailea beach conditions today | not on page 1 | new query |  |
| 24 | napili bay conditions today | not on page 1 | new query |  |
| 25 | hapuna beach conditions today | not on page 1 | new query |  |
| 26 | カウアイ島 ビーチ 今日 | 1 | new query | /ja/kauai/kalihiwai |
| 27 | ハナレイ湾 遊泳 今日 | 1 | new query | /ja/kauai/hanalei |
| 28 | ワイキキ ビーチ 波 今日 | not on page 1 | new query |  |
| 29 | ハワイ ビーチ 安全 | 6 | new query | /ja/ |
| 30 | ポイプビーチ 今日 | 4 | new query | /ja/kauai/poipu |

On page 1 for 12 of 30 queries. Not on page 1 for any of the four island head terms. safebeachday.com holds position 1 for all four.

## Index check: four hubs and 20 sample pages

Google showed its automated-traffic check on `site:` queries, and that check was not worked around. The Bing index column is read through html.duckduckgo.com with `site:oceansafety.app` plus the page's own words: yes means the exact URL came back on the first page, not seen means it did not, which is weaker than a confirmed no. The Google column is yes only where the URL appeared in a Google result in the rank log above. Replace this table with Search Console URL inspection once access is granted.

| URL | Kind | Bing index (via DuckDuckGo) | Seen in Google |
|---|---|---|---|
| /today/ | hub | yes | not read |
| /oahu/today/ | hub | yes | not read |
| /maui/today/ | hub | yes | yes |
| /big-island/today/ | hub | yes | not read |
| /today/hanalei | sample | yes | yes |
| /today/poipu | sample | yes | yes |
| /today/queens_bath | sample | yes | yes |
| /oahu/today/lanikai | sample | not seen | yes |
| /oahu/today/waikiki | sample | yes | not read |
| /maui/today/kaanapali | sample | yes | not read |
| /maui/today/napili_bay | sample | not seen | not read |
| /big-island/today/hapuna | sample | yes | not read |
| /big-island/today/honaunau_two_step | sample | yes | yes |
| /ja/kauai/hanalei | sample | not seen | yes |
| /ja/oahu/waikiki | sample | not seen | not read |
| /hi/kauai/poipu | sample | not seen | not read |
| /big-island/ | sample | yes | not read |
| /kauai-beaches | sample | yes | not read |
| /seasons/ | sample | yes | not read |
| /rentals.html | sample | yes | not read |
| /best/best-acai-bowl-kauai | sample | yes | not read |
| /oahu/guide/3-days-on-oahu | sample | not seen | not read |
| /maui/near/kaanapali | sample | not seen | not read |
| /native-species/acacia-koa | sample | not seen | not read |

Hubs: 4 of 4 seen in an index. Sample pages: 14 of 20 seen in at least one index, 6 not seen in either.

## Targets, 90 days after the head terms phase merges

| Target | Baseline | Goal |
|---|---|---|
| Clicks per 28 days | about 122 (397 over 91 days) | 400 |
| Island hubs in the top 10 for their head term | 0 of 4 | 4 of 4 |
| Sitemap URLs indexed | not known without Search Console | 90% |
| Sitemap URLs counted by ph.js | 415 of 1,423 before, 1,423 after | 100% |
| Third-party pages linking or naming | 0 | 10 |
