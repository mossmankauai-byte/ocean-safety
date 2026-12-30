# On-page basics: what the sources say, and how to fill the rest (2026-12-29)

Every source below was opened on 2026-12-29. Anything not read is marked unverified.
The branch already held a first round of changes (33863c79e) when this research was ordered. Part 3 tests that round against the sources.

## 1. What the sources say

**Titles and descriptions have no length limit.**
- Google: "there's no limit on how long a <title> element can be". The title link is cut to fit the device width. [1]
- Google says the same of meta descriptions. [2]
- So 60 and 160 are display guides, not rules. Google publishes neither number. They are house limits here, worth keeping because the end of a longer line may not be seen.
- Google often writes the snippet from the page itself and uses the meta description only when it describes the page better. [2]
- Titles that vary by one piece of information ("boilerplate" titles) are bad. The site name may be left out when Google already shows it. [1]
- Similar descriptions on every page are not helpful. Generating them from data is "appropriate and encouraged" on large sites, when they are readable, diverse and use page-specific data. [2]
- A title must be in the language of the page, Hindi included. [1]

**FAQ data earns nothing in Google Search now.**
- From August 2023 FAQ results showed only for well-known government and health sites. [3]
- From 7 May 2026 they do not appear in Google Search for anybody, and the documentation page has since been removed. [4]
- Unused structured data causes no problem and has no visible effect, so there is no need to remove what exists. [3]
- Google's AI features need no structured data and no special markup. [5]
- Data must match what a reader can see on the page. [6]
- Effect on Bing, ChatGPT or Perplexity: unverified, not read.

**Alt text.**
- Every `img` needs the attribute. With none, some screen readers read out the file name. [7]
- `alt=""` is correct when a picture is decoration, sits beside a link text that already says it, or is described by the words next to it. [7] [8]
- A picture that is the only thing in a link or button needs text that says where it goes. [9]
- A picture that adds meaning needs a short description. Google advises against filling alt text with keywords. [10]

**Many similar pages.**
- Scaled content abuse is many pages made mainly to manipulate rankings that give little value, however they are made. Translating other content with little value added is one of the examples. [11]
- Doorway abuse includes substantially similar pages that are closer to search results than a browsable hierarchy. [11]
- The dashboard lists a "January 2027 core update" posted 16 December 2026 with no duration. Whether it has started is unverified. [12]

## 2. What 100% should mean here

| Basic | 100% means | Not a goal |
|---|---|---|
| Title | present, unique, 60 or fewer, place first | the same phrase on every page |
| Description | present, unique, 160 or fewer, and carrying facts of that page | a full sentence of words every sibling has |
| FAQ data | whatever exists matches the visible text | adding it to more pages |
| Alt text | every image has the attribute, and it is empty only when the words beside it say the same | turning empty ones into text |

The first audit's gap of about 382 pages for FAQ data was 19 pages that ask and answer a question and 364 that do not. The 364 stay without it. The first audit's 10% for images counted decoration as missing: no image lacked the attribute.

## 3. The gap after round one

"Near twin" means a page whose words overlap 80% or more with another page of its kind.

| | Before | After round one |
|---|---|---|
| Titles of 60 or fewer | 978 of 1,710 | 1,710 |
| Descriptions of 160 or fewer | 712 of 1,710 | 1,710 |
| Titles with a near twin | 626 | 426 |
| Descriptions with a near twin | 944 | 900 |

Length is done. Sameness is what is left, and round one made one group worse.

| Group (builder) | Twins now | Real data that can fill it | Cannot be filled |
|---|---|---|---|
| near (`build_near_pages.py`) | 55 of 77, was 53 | beach name, distance, lifeguard, caution | |
| ahupuaʻa (`build_culture_pages.py`) | 293 of 294 | acres, height, streams, species recorded, moku | Māhele where the record has none |
| Hindi (`build_lang_pages.py`) | 152 of 156 | lifeguard, activities, side of the island | new Hindi prose without a Hindi reader |
| Japanese (`build_lang_pages.py`) | 100 of 163 | the same | new Japanese prose without a Japanese reader |
| today (`build_today_pages.py`, `ctr_beach_meta.py`) | 110 of 164 | each beach's own hazard line | hazard wording, which is not ours to rewrite here |
| native species (`build_culture_pages.py`) | 34 of 120 | sightings and top places on each island | |
| markets, trails, beaches | 57 of 184 | already carry their own hours, miles or lifeguards | |

**Fault found in round one.** 39 of 73 near pages lost the beach name, the distance and the caution ("It also carries a hazard warning in the app, so read its page first") for a generic line. That is a safety caution gone from the listing and a boilerplate description. It must be fixed first.

## 4. Ranked fill plan

1. **Near pages: bring the beach, distance and caution back** in fewer words. A page that cannot fit them names no beach.
2. **Ahupuaʻa: replace the list of headings with the page's own figures** (acres, height, streams, species).
3. **Native species: name the places with the most sightings** in place of "recorded on each island".
4. **Gate: stop failing a page for missing FAQ data.** It has no effect in Google. Keep the check that existing data matches the visible text.
5. **Leave alone:** Hindi and Japanese wording until a reader of each checks it, hazard wording on today pages, and the 364 pages without a question.

Not fixable in a title or description: how alike the page bodies are, and whether each page earns its place. That is a separate decision for Nick, above all for the ahupuaʻa and translated pages.

Timing: a core update is listed as current or coming, so a rise or fall in the next weeks cannot be pinned on this change.

## 5. After the second round (same day)

Items 1 to 4 are done, in the builders and on the pages.

| Descriptions with a near twin | Before | Round one | Round two |
|---|---|---|---|
| ahupuaʻa | 293 | 293 | 4 |
| native species | 46 | 34 | 5 |
| near | 53 | 55 | 39 |
| all pages | 944 | 900 | 565 |

13 near pages keep a line that names no beach, because the beach and its full caution do not fit in 160 characters.
Still alike: Hindi (152), today (110), Japanese (100). They wait for a language reader, or are hazard wording.

## Sources

1. https://developers.google.com/search/docs/appearance/title-link (updated 2025-12-10)
2. https://developers.google.com/search/docs/appearance/snippet (updated 2026-04-20)
3. https://developers.google.com/search/blog/2023/08/howto-faq-changes
4. https://developers.google.com/search/updates (entries for 8 May 2026 and June 2026). The old FAQPage address now redirects here.
5. https://developers.google.com/search/docs/fundamentals/ai-optimization-guide
6. https://developers.google.com/search/docs/appearance/structured-data/sd-policies (updated 2026-07-10)
7. https://www.w3.org/WAI/tutorials/images/decorative/
8. https://www.w3.org/WAI/tutorials/images/decision-tree/
9. https://www.w3.org/WAI/tutorials/images/functional/
10. https://developers.google.com/search/docs/appearance/google-images (updated 2026-03-02)
11. https://developers.google.com/search/docs/essentials/spam-policies (updated 2026-11-23)
12. https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history
