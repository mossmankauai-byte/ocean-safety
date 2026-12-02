from common import chart, page

ARCH = """
flowchart TD
  K["Kiosk or concierge screen"]:::src
  QR["QR code<br/>with ref tag"]:::step
  AI["Kiosk's AI<br/>assistant"]:::src
  APP["OceanSafe app<br/>on screen or phone"]:::step
  MCP["OceanSafe connector<br/>/mcp"]:::step
  WX["/api/wx cache"]:::step
  FEEDS["Public feeds and<br/>beach records"]:::src
  BOOK["Tagged booking links"]:::money
  K --> APP
  K --> QR --> APP
  K --> AI --> MCP --> FEEDS
  APP --> WX --> FEEDS
  APP --> BOOK
"""

ASK = """
sequenceDiagram
  autonumber
  participant V as Visitor
  participant K as Kiosk assistant
  participant C as OceanSafe connector
  V->>K: Where can my kids swim on Maui today?
  K->>C: find_beaches island maui, activity swim, kid friendly
  C-->>K: Beach names, lifeguard staffing, page links
  K->>C: get_beach_conditions for the top pick
  C-->>K: Surf, swell, wind, rain, UV, NWS alerts, known hazards, with source and time
  K->>V: Today's readings, the caution note, and the OceanSafe page link
  Note over K,V: The connector never says a beach is safe. The rating stays on the OceanSafe page
  K->>V: QR code to open that beach on the phone
"""

body = f"""
<p class="lede">Hotels, airports and visitor centers use kiosks and AI concierges to answer "what should we do today". OceanSafe can sit inside that screen as the ocean conditions layer, so the answer about the beach comes from live data and carries the same cautions as the app.</p>

<h2 id="map">How the pieces connect</h2>
{chart(ARCH, "A kiosk can show the OceanSafe app itself, hand the visitor off to their phone by QR, or let its own assistant ask OceanSafe's connector. Bookings made from the app keep the partner's ref tag.")}

<h2 id="options">Ways to plug in</h2>
<div class="grid">
<div class="tile"><b>The app on the kiosk screen <span class="pill live">Live</span></b><p>Open <code>oceansafety.app/?ref=yourname&amp;island=maui</code> full screen, or in a frame on the kiosk's own page. The site allows framing on purpose. Islands: <code>kauai</code>, <code>maui</code>, <code>oahu</code>, <code>hawaii</code>.</p></div>
<div class="tile"><b>QR hand off to the phone <span class="pill live">Live</span></b><p>The kiosk shows a QR code with the partner's ref tag. The visitor takes the beach reading with them, which is where it matters: at the beach.</p></div>
<div class="tile"><b>Conditions widget <span class="pill live">Live, Kauaʻi</span></b><p>A one line script that shows live conditions for one beach. Kauaʻi beaches today. <a href="/embed/">Get the widget</a>.</p></div>
<div class="tile"><b>AI assistant connector <span class="pill live">Live</span></b><p>A standard MCP connector at <code>oceansafety.app/mcp</code> that ChatGPT, Claude and other assistants can add by URL. Read only, no key, three tools.</p></div>
</div>

<h2 id="assistant">How the assistant connector answers</h2>
{chart(ASK, "An example question. Each answer gives readings with their source and time, the beach's known hazards, and a link back to the OceanSafe page.")}
<div class="tscroll"><table>
<tr><th>Tool</th><th>What it does</th></tr>
<tr><td><code>find_beaches</code></td><td>Lists beaches on Kauaʻi, Maui, Oʻahu or Hawaiʻi Island by activity, side of the island, kid friendly, or lifeguard. Hazard only beaches are left out unless asked.</td></tr>
<tr><td><code>get_beach</code></td><td>Facts for one beach: lifeguard hours, known hazards, reef, stream mouth, what it is good for, and the local tip.</td></tr>
<tr><td><code>get_beach_conditions</code></td><td>Live surf, swell, wind, rain, UV and active National Weather Service alerts for one beach, with source and time.</td></tr>
</table></div>
<ul>
<li><b>Readings, not verdicts.</b> The connector never says whether to swim. Every answer carries the caution text and the beach page link.</li>
<li><b>Fails closed.</b> If live data cannot be read, the answer says so and gives no numbers.</li>
<li><b>No paid offers in answers.</b> Affiliate offers never appear in a connector answer.</li>
<li><b>No private data.</b> The connector reads beach records and public feeds only. Nothing about partners, deals, billing or guests.</li>
</ul>

<h2 id="load">Built for a busy lobby</h2>
<p>The app's conditions come through OceanSafe's own cached function, <code>/api/wx</code>. Screens near each other share one cached answer for 10 minutes, and a stale copy can be served for up to an hour while it refreshes, so many screens behind one internet address do not slow the free weather services down. See <a href="/how-it-works#proxy">how the data is fetched</a>.</p>

<h2 id="not-yet">What is not built yet</h2>
<p>Being plain about the gaps is part of the offer.</p>
<ul>
<li><b>A ratings feed.</b> The green and yellow ratings are worked out on the visitor's screen today. A kiosk that wants the rating itself, not just readings, needs a server version of the scoring.</li>
<li><b>Connector caching.</b> The connector fetches live readings on each call. Heavy kiosk traffic should go through the same cache the app uses.</li>
<li><b>Kiosk mode.</b> An idle reset back to the home screen, and larger touch targets for a standing user.</li>
<li><b>Commercial data terms.</b> A paid kiosk deployment needs a commercial weather data plan, and uptime monitoring with alerts.</li>
</ul>

<h2 id="next">How a pilot would run</h2>
<ol>
<li>Pick one property and one island.</li>
<li>Give the partner a ref tag, then put the app or the QR hand off on the kiosk.</li>
<li>Point the kiosk's assistant at the connector. Setup steps are on the <a href="/assistant">assistant page</a>.</li>
<li>Review the activity credited to the ref tag on the partner's Dashboard.</li>
</ol>
"""

HTML = page("kiosk-and-ai", "OceanSafe for kiosks and AI concierges",
            "How a hotel kiosk or AI concierge can use OceanSafe for live Hawaiʻi ocean conditions: the app on screen, QR hand off, a conditions widget, and an MCP assistant connector.",
            body, h1="OceanSafe for kiosks and AI concierges", eyebrow="Integration", mermaid=True, noindex=True)
