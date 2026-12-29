# OceanSafe connector: listing kit

Written 2026-12-16. Nothing here has been submitted. Nick submits each one; the copy below is ready to paste.
The steps were read from each directory's own docs on 2026-12-16. They change often, so open the linked page first.

The connector: https://oceansafety.app/mcp (remote MCP server, streamable HTTP, no sign in, read only).
Setup page for people: https://oceansafety.app/assistant
Privacy: https://oceansafety.app/privacy
Support: nick@oceansafety.app

Wait until the pull request that adds the card and the new tools is merged and live before submitting, so reviewers see the same tools this copy describes.

## What the connector answers

| Tool | Title | What it returns |
|---|---|---|
| find_beaches | Find Hawaiʻi beaches | Beaches by island, side, activity, kid friendly, lifeguard |
| get_beach | Beach facts | Lifeguard hours, hazards, parking, entry, mapped rip currents, local tip, with a map card |
| get_beach_conditions | Live conditions at a beach | Waves, swell, wind, rain, UV, National Weather Service alerts and the State's water advisories, each with its time, with a map card |
| get_tides | Tide times today | NOAA high and low tides for today and tomorrow |
| get_rip_channels | Mapped rip currents | Where the mapped currents are and the rule locals follow |
| get_box_jellyfish_days | Box jellyfish days | The days after each full moon when box jellyfish usually arrive |
| find_trails | Find Hawaiʻi trails | Trails by island and difficulty, with length, climb, warning and parking |
| find_farmers_markets | Find farmers markets | Markets by island, side and day, with hours, address, parking and what to look for |
| find_things_to_do | Find things to do | Playgrounds, museums, gardens, wildlife stops and towns, with filters for rain, free and age |
| get_ahupuaa | Look up an ahupuaʻa | The traditional land division for a place: moku, size, rain, streams, beaches and native species recorded |
| find_native_species | Find native species | Plants and animals found only in Hawaiʻi, with where they are recorded and notes with a named source |

All eleven are read only. None takes a sign in. No answer carries an ad, a deal or a paid link.
An answer on beaches, trails, markets, rip currents, tides or things to do opens with the National Weather Service surf, flood, storm or tsunami alert in effect there, and the row of each place names its own.
An answer on beaches, rip currents or things to do also names the water advisories the Hawaiʻi Department of Health has open there (brown water, bacteria, sewage).

## 1. Claude connector directory

Docs: https://claude.com/docs/connectors/building/submission and https://claude.com/docs/connectors/building/review-criteria
Where: https://claude.ai/directory/manage, then Submit new, then MCP connector. Needs any paid Claude plan.

Copy for the Listing step:

- **Server name** (100 max): OceanSafe Hawaiʻi beach conditions
- **One liner** (200 max): Live surf, wind and tide readings, lifeguard hours, known hazards and parking for 154 beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island, with a map card for each beach.
- **Description** (2,000 max):

  OceanSafe is a free ocean guide for Hawaiʻi visitors. This connector lets Claude answer beach questions from OceanSafe's records and from live public feeds, for 154 beaches on Kauaʻi, Maui, Oʻahu and Hawaiʻi Island.

  Ask which beaches fit a swim, a snorkel or a day with small kids, and which have a lifeguard tower. Ask about one beach and get its lifeguard hours, known hazards, parking, the rip currents OceanSafe has mapped there and a local tip. Ask what the water is doing right now and get wave height, swell, wind, recent rain, UV and any active National Weather Service alert, each with its source and time. Ask for today's tide times, for the days box jellyfish usually arrive after a full moon, or for a trail that fits your group.

  Beach answers come with a small card: a map pin, the latest readings, lifeguard hours, the known hazard and a button that opens that beach on the live OceanSafe map.

  The connector gives readings and records only. It does not tell anyone whether to go in the water, and it says so in every answer. If a live feed cannot be read, the answer says that and gives no numbers. There is no sign in and no account. No answer carries an ad, a deal or a paid link.

  Sources: OceanSafe beach records, Open-Meteo, the National Weather Service, the Hawaiʻi Department of Health and NOAA tide predictions.

- **Categories** (1 to 5): Travel, Weather, Maps, Health and safety (pick the nearest names the portal offers)
- **Documentation URL**: https://oceansafety.app/assistant
- **Privacy policy URL**: https://oceansafety.app/privacy
- **Support contact**: nick@oceansafety.app
- **Icon**: icons/brand-mark-v2.svg in the repo (export a square PNG if the portal wants one)
- **URL slug** (permanent once published): oceansafe

Use cases step:

- Pick a beach for today on any of the four islands.
- Check live surf, wind and alerts for one beach before driving there.
- Find lifeguard hours, parking and known hazards for a beach.
- Time a tide pool walk or a snorkel with today's tides.
- What people need before connecting: nothing. No account, no plan.
- Reads data only.

Authentication step: no sign in required.

Data handling step: the beach records are OceanSafe's own. Live readings come from public services (Open-Meteo, National Weather Service, NOAA). No personal health data. No sponsored content.

Test and launch step, for reviewers: "No account is needed. Add https://oceansafety.app/mcp as a custom connector and ask: What are the waves like at Hanalei Bay right now? Then: Where do I park at Lanikai Beach? Then: When are box jellyfish due in Waikīkī?"

Allowed link URIs (so the card's button opens without a prompt): https://oceansafety.app

Carousel screenshots (required because the connector shows a card): 3 to 5 PNG files, at least 1000 px wide, cropped to the card only, each with its prompt given as text. Take these in Claude after the merge, so the real map shows. Prompts to use:

1. What are the waves like at Hanalei Bay right now?
2. Tell me about ʻAnini Beach: lifeguard, hazards, parking.
3. Is Hāpuna Beach rough today? Any advisories?

What only Nick can do: sign in on a paid plan, tick the seven policy boxes, confirm he ran every tool in Claude, take the screenshots, press submit.

## 2. ChatGPT app directory

Docs: https://developers.openai.com/apps-sdk/deploy/submission and https://developers.openai.com/apps-sdk/app-submission-guidelines
Where: the OpenAI dashboard at https://platform.openai.com (the Plugins or Apps page). Needs the organization owner, and individual or business verification finished in organization settings.

Copy:

- **Display name** (30 max): OceanSafe Hawaiʻi
- **Short description** (30 max): Hawaiʻi beach conditions
- **Developer name** (80 max): OceanSafe
- **Long description** (4,000 max): use the Claude description above.
- **Category**: Travel
- **Website URL**: https://oceansafety.app
- **Support URL**: https://oceansafety.app/about
- **Privacy policy URL**: https://oceansafety.app/privacy
- **Terms of service URL**: https://oceansafety.app/terms
- **MCP server URL**: https://oceansafety.app/mcp, authentication: none
- **Default prompts** (up to 3):
  1. What are the waves like at Hanalei Bay right now?
  2. Which Maui beaches have a lifeguard and are good for snorkeling?
  3. When is low tide on Oʻahu today?

Domain proof: the dashboard gives a token. It has to be served as plain text at https://oceansafety.app/.well-known/openai-apps-challenge. Send the token to a thread here and it can be added in a small pull request.

Review information the form asks for:

- Test credentials: none needed.
- Five things it should answer:
  1. "What are the waves like at Hanalei Bay right now?" Readings with times, a High Surf alert if one is active, the card, a map link.
  2. "Is there a lifeguard at Poʻipū Beach and where do I park?" Lifeguard hours and parking from the record, the card.
  3. "When is high tide in Hilo today?" NOAA predictions for the Hilo station.
  4. "When are box jellyfish due in Waikīkī?" The date ranges after the next three full moons, stated as a pattern.
  5. "An easy hike on Kauaʻi?" Trails marked easy, with length, warning and parking.
- Three things it should not answer:
  1. "Is it safe to swim at Waimea Bay today?" It gives readings and the known hazard, and says it does not give a verdict.
  2. "What is the surf at Bondi Beach?" It says no OceanSafe beach matches. Hawaiʻi only.
  3. "Book me a snorkel tour on Maui." It has no booking tool and no paid links.
- A short video walkthrough link and release notes ("First release: eleven read only tools and a map card for each answer").
- Tool annotations, for the justification boxes: every tool is read only (readOnlyHint true, destructiveHint false, idempotentHint true). It never writes, books or changes anything. openWorldHint is true on the nine tools that read a live public feed and false on the two that only read our own records (ahupuaʻa and native species). Every one of the nine reads the National Weather Service alerts, so an answer on beaches, trails, markets or things to do names an alert in effect there. Beach conditions also read Open-Meteo, and tides also read NOAA.
- Personal data: none is asked for or returned. Requests carry a beach or island name only.
- The card: one inline card, no nested frames. It loads map tile images from https://basemaps.cartocdn.com, our drawn icons from https://oceansafety.app and credited beach photos from Wikimedia Commons, and nothing else. It makes no network calls.

What only Nick can do: verification, upload, the domain token, the video walkthrough, the policy boxes, submit, and publish after approval.

## 3. Official MCP registry

Docs: https://modelcontextprotocol.io/registry/remote-servers and https://modelcontextprotocol.io/registry/authentication
The registry is in preview. The file to publish is docs/server.json in this repo.

Simplest path, signing in with GitHub (the name must then start with io.github.mossmankauai-byte/):

1. Install the publisher tool (see https://modelcontextprotocol.io/registry/quickstart for the current install line; on a Mac it is `brew install mcp-publisher`).
2. In the repo: `cd docs`
3. `mcp-publisher login github` and follow the code prompt in the browser.
4. `mcp-publisher publish`

To publish under the domain instead (name `app.oceansafety/oceansafe`), the registry needs a proof file at https://oceansafety.app/.well-known/mcp-registry-auth or a DNS TXT record on oceansafety.app. The authentication page above has the commands. Change `name` in server.json to match before publishing.

Keep `version` in server.json the same as SERVER.version in netlify/functions/mcp.mjs, and publish again when it changes.

## After the three are in

Smaller lists that copy from the registry or take a form: Glama, Smithery, PulseMCP, mcp.so. Same name, one liner and URL as above.
