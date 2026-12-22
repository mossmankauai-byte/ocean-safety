# Ocean Safe

Free beach conditions guide for visitors to Hawaiʻi. Live at **[oceansafety.app](https://oceansafety.app/)**.

Ocean Safe shows what the ocean is doing today at 121 beaches on four islands: Kauaʻi, Maui, Oʻahu and Hawaiʻi Island. Each beach page puts wave height, wind, rain, tide and UV beside lifeguard hours, known hazards and any National Weather Service alert in force. It never calls a beach safe. There is no signup and no login.

## Start here

| Island | Today's conditions |
| --- | --- |
| Kauaʻi | https://oceansafety.app/today/ |
| Maui | https://oceansafety.app/maui/today/ |
| Oʻahu | https://oceansafety.app/oahu/today/ |
| Hawaiʻi Island | https://oceansafety.app/big-island/today/ |

- About and method: https://oceansafety.app/about
- Press kit: https://oceansafety.app/press
- Free widget for your own site: https://oceansafety.app/embed/

## Connector for AI assistants

Ocean Safe has an MCP server, so ChatGPT, Claude and other assistants that take a connector can answer from the same beach records and live readings.

- Server address: `https://oceansafety.app/mcp` (streamable HTTP, no sign in)
- Registry name: `io.github.mossmankauai-byte/oceansafe`
- Setup steps: https://oceansafety.app/assistant
- Server definition: [`docs/server.json`](docs/server.json)

## Where the data comes from

| Data | Source |
| --- | --- |
| Waves, swell, wind, UV, rain | [Open-Meteo](https://open-meteo.com/) marine and forecast models |
| Tides | [NOAA Tides and Currents](https://tidesandcurrents.noaa.gov/) |
| Alerts | [National Weather Service, Honolulu](https://www.weather.gov/hfo/) |
| Lifeguard towers and hours | Each county's ocean safety office |

Readings are modeled estimates. They are not an official forecast and not a lifeguard's call. Read the posted signs, swim near a lifeguard, and when in doubt, don't go out.

## This repository

The site is static HTML, built by the scripts in [`scripts/`](scripts/) and served by Netlify. `index.html` is the guest app. The island, beach and guide pages are generated, so change the builder and its data, then regenerate.

Corrections: aloha@oceansafety.app
