from common import chart, formula, page

BIG = """
flowchart TD
  A["Public feeds<br/>Open-Meteo weather and marine<br/>NOAA tides, USGS river gauges"]:::src
  P["OceanSafe proxy /api/wx<br/>one cached fetch"]:::step
  K["Calibrate<br/>surf up 12%, wind up 4 mph"]:::step
  F["Beach facts<br/>facing, reef, lifeguard"]:::src
  E["Adjust for each beach<br/>effective surf, onshore wind"]:::step
  M["Moon calendar"]:::src
  H["Hazard checks<br/>rip, brown water, jellyfish"]:::check
  G{"Safety gate"}:::check
  S["Activity scores<br/>swim, snorkel, walk"]:::step
  R1["Calm conditions<br/>today"]:::good
  R2["Use caution"]:::warn
  R3["Calmer water<br/>elsewhere today"]:::stop
  A --> P --> K --> E
  F --> E
  E --> H
  M --> H
  H --> G
  G -- "passes" --> S
  G -- "fails, with a reason" --> R3
  S -- "0.60+" --> R1
  S -- "0.35 to 0.59" --> R2
  S -- "under 0.35" --> R3
"""

GATE = """
flowchart TD
  S0["One beach, right now"]:::step
  Q1{{"Surf reading missing or over 90 min old?<br/>Yes: Conditions Unavailable"}}:::check
  Q2{{"Brown water likely?<br/>Yes: Brown water likely after heavy rain"}}:::check
  Q3{{"Rip current score over 0.7?<br/>Yes: Strong Currents"}}:::check
  Q4{{"Effective surf over 6 ft?<br/>Yes: Surf Too High"}}:::check
  Q5{{"No listed activities at a no swim beach?<br/>Yes: No Safe Activities"}}:::check
  OK["Passes: go on to activity scores"]:::good
  S0 --> Q1 -- no --> Q2 -- no --> Q3 -- no --> Q4 -- no --> Q5 -- no --> OK
"""

BROWN = """
flowchart TD
  ST{"Stream mouth<br/>at this beach?"}:::check
  N["No brown water flag"]:::good
  L["Any one of:<br/>rain this hour over the beach's threshold<br/>river gauge over 1,000 cfs North Shore<br/>or 800 cfs East Side<br/>72 hour rain of 10 mm or more"]:::check
  Y["Brown water likely"]:::stop
  ST -- no --> N
  ST -- yes --> L
  L -- yes --> Y
  L -- no --> N
"""

PROXY = """
flowchart TD
  V["Phones, lobby screens, kiosks"]:::step
  P["/api/wx<br/>location rounded to about 1 km"]:::step
  C{"Fresh copy<br/>in the cache?"}:::check
  N["Fetch weather, marine,<br/>tides and gauges at once"]:::src
  Y["Serve it<br/>fresh 10 min, stale up to 1 hour"]:::good
  V --> P --> C
  C -- yes --> Y
  C -- no --> N --> Y
"""

TOURS = """
flowchart TD
  C["Today's conditions<br/>wind, surf, rain, cloud, hour"]:::src
  R1{{"Rule 1 matches?<br/>Yes: show its level and reason"}}:::check
  R2{{"Rule 2 matches?<br/>Yes: show its level and reason"}}:::check
  R3{{"Next rule, and so on"}}:::check
  D["None match: the tour's usual note"]:::good
  C --> R1 -- no --> R2 -- no --> R3 -- no --> D
"""

body = f"""
<p class="lede">Every beach rating in OceanSafe comes from public data that anyone can check, put through a short list of steps written into the app. This page shows each step as a chart, with the formula where there is math, so you can follow a number from the source to the color on the map.</p>

<div class="note"><b>What a rating is, and is not.</b> A rating is a reading of today's numbers, not a promise. OceanSafe never calls a beach safe. Lifeguards and the National Weather Service decide what is safe on any day.</div>

<ol class="toc">
<li><a href="#big-picture">The big picture</a></li>
<li><a href="#sources">Where each number comes from</a></li>
<li><a href="#proxy">How the data is fetched</a></li>
<li><a href="#calibrate">Step 1: calibrate the feeds</a></li>
<li><a href="#per-beach">Step 2: adjust for each beach</a></li>
<li><a href="#hazards">Step 3: hazard checks</a></li>
<li><a href="#gate">Step 4: the safety gate</a></li>
<li><a href="#scores">Step 5: activity scores</a></li>
<li><a href="#example">A worked example</a></li>
<li><a href="#kids">The kid friendly tag</a></li>
<li><a href="#tours">How tours get a note</a></li>
<li><a href="#failsafe">Fail safes</a></li>
<li><a href="#others">What we learned from others</a></li>
</ol>

<h2 id="big-picture">The big picture</h2>
<p>Four public feeds go in at the top. One server step caches them. The app then adjusts the numbers for each beach, runs hazard checks, and either holds the beach back with a reason or scores it for each activity.</p>
{chart(BIG, "From public feeds to a pin color. Dark boxes are sources, gold boxes are checks, and the colored boxes at the bottom are what a visitor sees.", legend=True)}

<h2 id="sources">Where each number comes from</h2>
<div class="tscroll"><table>
<tr><th>Reading</th><th>Source</th><th>Detail</th></tr>
<tr><td>Wind speed and direction, rain, cloud, UV, air temperature</td><td><a href="https://open-meteo.com/" rel="noopener">Open-Meteo</a> forecast</td><td>Current values plus hourly, including the last 3 days of rain</td></tr>
<tr><td>Wave height, direction and period, plus separate swell and wind wave parts</td><td><a href="https://open-meteo.com/en/docs/marine-weather-api" rel="noopener">Open-Meteo Marine</a></td><td>Current and hourly</td></tr>
<tr><td>Tide height and whether it is rising or falling</td><td><a href="https://tidesandcurrents.noaa.gov/" rel="noopener">NOAA Tides and Currents</a></td><td>Nāwiliwili 1611400 (Kauaʻi), Kahului 1615680 (Maui), Honolulu 1612340 (Oʻahu), Kawaihae 1617433 (Hawaiʻi Island)</td></tr>
<tr><td>River flow, for brown water</td><td><a href="https://waterdata.usgs.gov/" rel="noopener">USGS</a> stream gauges</td><td>Kauaʻi only: Hanalei 16103000 and Wainiha 16108000 for the North Shore, South Fork Wailua 16060000 for the East Side. Highest reading in the past 2 days.</td></tr>
<tr><td>Box jellyfish window</td><td>Moon calendar, computed in the app</td><td>No feed needed. Days since the last full moon.</td></tr>
<tr><td>Facing direction, reef, beach shape, lifeguard staffing, shorebreak, stream mouth</td><td>OceanSafe beach records</td><td>Researched per beach, stored in the app</td></tr>
</table></div>
<p>Official advisories, such as high surf warnings and brown water advisories, belong to the <a href="https://www.weather.gov/hfo/" rel="noopener">National Weather Service</a> and the <a href="https://eha-cloud.doh.hawaii.gov/cwb" rel="noopener">State Department of Health</a>. OceanSafe points to them and does not replace them.</p>

<h2 id="proxy">How the data is fetched</h2>
<p>A busy hotel lobby can put many visitors behind one internet address. If every phone called the free weather services directly, the services could slow that address down and the readings would go blank. So every device asks OceanSafe's own small server function, <code>/api/wx</code>, which fetches all four feeds at once and caches the answer.</p>
{chart(PROXY, "Nearby devices share one cached answer. Coordinates are rounded to two decimals, about 1 km, so neighbors hit the same copy.")}

<h2 id="calibrate">Step 1: calibrate the feeds</h2>
<p>OceanSafe checked the model feeds against measured records in June 2026, including airport weather stations for wind. Two came out low, so the app raises them. Each correction can only hold a number or raise it, never lower it.</p>
{formula(r"H = \max\big(H_{raw},\ 1.12\times H_{raw}\big)", "Surf: the marine model ran low against measured surf, so wave height is raised by 12 percent. In the check, this was the smallest raise that caught every big surf day (6 ft and up).")}
{formula(r"W = W_{raw} + 4\ \text{mph}", "Wind: the model gives a smoothed average, and real gusty trade winds ran about 4 mph higher. A flat 4 mph is added instead of a percentage, so strong wind days are not blown up into false alarms.")}

<h2 id="per-beach">Step 2: adjust for each beach</h2>
<p>An island has one swell but many beaches. A north swell hits a north facing beach head on and barely reaches a south facing one. So each beach gets its own effective surf, based on the direction it faces.</p>
{formula(r"E(\theta) = \max\big(0.30,\ \cos(\theta - \theta_{facing})\big)\times k_{reef}", "Exposure: how squarely a swell from direction θ hits the beach. Head on gives 1. The floor of 0.30 means a beach is never treated as fully sheltered, because swell direction can be off. A reef in front of the beach multiplies by 0.4; with no reef it stays at 1.")}
{formula(r"S_{eff} = \max\Big(H\,E(\theta_{wave}),\ \ H^{cal}_{swell}\,\max\big(0.30,\cos\Delta_{swell}\big)\,R,\ \ H^{cal}_{wind}\,E(\theta_{wind\,wave})\Big)", "Effective surf: start with the total wave height times exposure, then check the swell part and the wind wave part on their own, and keep whichever is biggest. This stops a head on south swell from hiding behind a sideways trade wind chop. The swell and wind wave parts get the same 12 percent raise.")}
{formula(r"R = 0.4 + 0.6\times\text{clamp}\Big(\frac{T - 8}{14 - 8}\Big)", "Reef relaxation: a long period south swell wraps onto south facing reefs harder than the flat 0.4 allows. When the swell comes from 140° to 235°, the beach faces 135° to 225°, and the swell is coming onshore, the reef factor rises from 0.4 toward 1.0 as the period T goes from 8 to 14 seconds. Otherwise a reef beach stays at 0.4. It never goes below 0.4.")}
{formula(r"W_{on} = W\cos(\theta_{wind} - \theta_{facing})", "Onshore wind: wind blowing straight in from the ocean counts fully. A positive number is onshore, which chops up the water. A negative number is offshore.")}

<h2 id="hazards">Step 3: hazard checks</h2>
<h3>Rip current score</h3>
{formula(r"P_{rip} = \text{clamp}\Big(m_{shape}\times\min\big(1.5,\ \tfrac{T}{12}\big)\times f_{tide}\times 0.6\Big)", "Rip current: the beach's shape sets the base, longer period swell pushes it up, and a falling tide adds 20 percent. Clamp keeps the result between 0 and 1.")}
<div class="tscroll"><table>
<tr><th>Beach shape</th><th>m<sub>shape</sub></th></tr>
<tr><td>Lagoon</td><td>0.15</td></tr><tr><td>Reef shielded</td><td>0.30</td></tr><tr><td>Open beach</td><td>0.70</td></tr><tr><td>Pocket beach</td><td>0.85</td></tr><tr><td>Reef with a channel</td><td>1.00</td></tr>
</table></div>
<p>f<sub>tide</sub> is 1.2 on a falling tide and 1.0 otherwise. If the period is missing, 10 seconds is used.</p>

<h3>Brown water</h3>
<p>Heavy rain washes runoff out of streams, and that water can carry bacteria. Only beaches with a stream mouth can get this flag. Any one of three signals is enough.</p>
{chart(BROWN, "Three independent signals. Each one can only add a flag; a missing river gauge never clears one. Maui, Oʻahu and Hawaiʻi Island use the two rain signals, because only Kauaʻi has gauges wired in so far.")}
<p>Each beach carries its own rain threshold for the current hour, set by how big its stream is. Beaches without one use 3 mm in the hour.</p>

<h3>Box jellyfish</h3>
{formula(r"d = \text{days since the last full moon},\quad \text{window: } 7.25 \le d \le 12.75,\quad \text{peak: } 7.25 \le d \le 10.75", "Box jellyfish come near shore about 8 to 12 days after a full moon, peaking at days 8 to 10, on south and leeward shores. The app widens the window by 0.75 days on each side so it errs early. This is a caution note only. It never changes a pin color and never makes a beach look calmer.")}
<p>Today the jellyfish note shows on beaches the app files under South Shore or West Side, which covers Kauaʻi's south and west shores and Oʻahu's south shore.</p>

<h2 id="gate">Step 4: the safety gate</h2>
<p>Before any activity is scored, each beach goes through a short list of questions in order. The first yes stops it, and the visitor sees the reason.</p>
{chart(GATE, "The gate, in the order the app runs it. A beach that fails shows its reason instead of a score. Hazard only beaches, like the ones marked no swimming, always show their warning.", legend=True)}

<h2 id="scores">Step 5: activity scores</h2>
<p>A beach that passes the gate gets a score from 0 to 1 for each activity it suits. Each score adds up weighted parts. The two in water scores are shown here. Sunset, tide pools, photography and walking follow the same pattern with their own parts.</p>
<p>Two helper curves do most of the work:</p>
{formula(r"\text{ws}(s, c) = \max\Big(0,\ 1 - \big(\tfrac{s}{c}\big)^2\Big) \qquad \text{gs}(x, m, \sigma) = e^{-\frac{(x-m)^2}{2\sigma^2}}", "ws drops from 1 to 0 as surf s climbs to the ceiling c. gs is a bell curve that is highest when the tide x is near the ideal m.")}
<h3>Swimming</h3>
{formula(r"\text{swim} = 0.8\,\Big[0.25\,\text{ws}(S,3) + 0.15\max\big(0,1-\tfrac{|W_{on}|}{20}\big) + 0.10\,\text{gs}(\text{tide},2,1.8) + 0.25\,(1-P_{rip}^2) + 0.20\,L + 0.05\max\big(0,1-\tfrac{\text{sb}\cdot S}{30}\big)\Big]", "S is effective surf in feet, L is the lifeguard factor, sb is the beach's shorebreak index. The score is zero if brown water is flagged. Swimming is dropped entirely once effective surf is over 3 ft.")}
<h3>Snorkeling</h3>
{formula(r"\text{snorkel} = 0.8\,\tfrac{\text{sq}}{10}\Big[0.20\,\text{ws}(S,2) + 0.25\max\big(0,1-\tfrac{\max(0,W_{on})}{15}\big)^{1.5} + 0.15\,\text{gs}(\text{tide},2.5,1.5) + 0.20\,(1-P_{rip}^2) + 0.15\,L + 0.05\,D\Big]", "sq is the beach's snorkel quality out of 10, D is a depth factor (1, 0.8 or 0.5). Snorkeling is dropped once effective surf is over 2 ft.")}
<div class="tscroll"><table>
<tr><th>Lifeguard staffing</th><th>L</th></tr>
<tr><td>Full time tower</td><td>1.00</td></tr><tr><td>Seasonal, in season</td><td>0.85</td></tr><tr><td>Seasonal, off season</td><td>0.60</td></tr><tr><td>Rescue tube only</td><td>0.45</td></tr><tr><td>None</td><td>0.25</td></tr>
</table></div>
<h3>From score to label</h3>
<div class="tscroll"><table>
<tr><th>Best activity score</th><th>Pin and label</th></tr>
<tr><td>0.60 or more</td><td>Green: Calm conditions today</td></tr>
<tr><td>0.35 to 0.59</td><td>Yellow: Use caution</td></tr>
<tr><td>Under 0.35, or held at the gate</td><td>Not shown as a pick: Calmer water elsewhere today</td></tr>
</table></div>

<h2 id="example">A worked example</h2>
<div class="card">
<p><b>The beach:</b> an open, sandy, south facing beach (facing 180°) with a full time lifeguard, shorebreak index 5, no stream.</p>
<p><b>The feeds:</b> the marine model says 1.8 ft from 200°, period 12 s. The weather model says 11 mph wind from 60°. Tide 1.5 ft and rising.</p>
<ol>
<li>Calibrate: surf 1.8 × 1.12 = 2.0 ft. Wind 11 + 4 = 15 mph.</li>
<li>Exposure: the swell is 20° off head on, cos 20° = 0.94, so effective surf is 2.0 × 0.94 = <b>1.88 ft</b>.</li>
<li>Onshore wind: the wind is 120° off the beach's facing, cos 120° = −0.5, so 15 × −0.5 = <b>−7.5 mph</b>, which is offshore.</li>
<li>Rip: 0.70 × min(1.5, 12/12) × 1.0 × 0.6 = <b>0.42</b>.</li>
<li>Gate: data is fresh, no stream, rip 0.42 is under 0.7, surf 1.88 ft is under 6 ft. <b>Passes.</b></li>
<li>Swim parts: wave 0.152, wind 0.094, tide 0.096, rip 0.206, lifeguard 0.200, shorebreak 0.034. Sum 0.782, times 0.8 = <b>0.626</b>.</li>
<li>0.626 is 0.60 or more, so the pin is green: <b>Calm conditions today</b>.</li>
</ol>
<p><b>Same beach, swell up to 3.4 ft:</b> effective surf is 3.4 × 1.12 × 0.94 = 3.19 ft. That still passes the gate, but it is over swimming's 3 ft ceiling, so swimming is dropped and the beach shows <b>Calmer water elsewhere today</b>.</p>
<p><b>Same beach, tide falling:</b> rip rises to 0.504, the swim score drops a little, and it stays green.</p>
<p style="font-size:14px;color:var(--mute)">These numbers were produced by running the app's own scoring code on these inputs.</p>
</div>

<h2 id="kids">The kid friendly tag</h2>
<p>A beach gets the kid friendly tag only when every one of these is true right now. Any one miss removes it.</p>
<ul>
<li>The beach is marked as a family beach, with a sandy bottom and a shorebreak index of 3 or less.</li>
<li>Effective surf is 1.5 ft or less, wind is 10 mph or less, and the tide is at least 1 ft.</li>
<li>No brown water, no missing data, and no box jellyfish peak.</li>
<li>It is not marked no swimming, and it is not a beach with a recorded drowning and no lifeguard (unless that drowning was out in a reef channel, past the swimming area). From November through March, north facing beaches with a recorded drowning and no full time lifeguard also lose the tag, and lose their swim and snorkel picks.</li>
</ul>

<h2 id="tours">How tours get a note</h2>
<p>Each tour carries a short list of rules, such as "surf over 7 ft: the boat will likely reroute or cancel". The app checks them from the top, and the first one that matches sets the tour's note. If none match, the tour shows its usual note. Tour offers always come after the safety reading and are labeled as paid links. Nothing paid appears on a safety card.</p>
{chart(TOURS, "First match wins. Rules use readings like wind over a limit, surf over a limit, rain now, rain likely, cloud cover, brown water, and time of day.")}

<h2 id="failsafe">Fail safes</h2>
<ul>
<li><b>No data, no green.</b> If the surf reading is missing or more than 90 minutes old, every beach shows Conditions Unavailable instead of a score.</li>
<li><b>Corrections only push toward caution.</b> Every calibration and every extra signal can raise a reading or add a flag. None can lower a reading or clear a flag.</li>
<li><b>A dead gauge never clears a flag.</b> If a river gauge or the proxy is down, that signal adds nothing and the rain signals carry on.</li>
<li><b>Warnings are never hidden.</b> Hazard only beaches always show their warning, whatever the numbers say.</li>
</ul>

<h2 id="others">What we learned from others</h2>
<p>We looked at how the big forecasters explain themselves and kept what makes a rating easy to trust.</p>
<div class="grid">
<div class="tile"><b>NWS rip current forecast</b><p>The National Weather Service rates rip current risk as low, moderate or high rather than a yes or no, and explains each level in plain words. We do the same: a score, then a short label.</p><a class="more" href="https://www.weather.gov/safety/ripcurrent" rel="noopener">weather.gov rip currents</a></div>
<div class="tile"><b>NWS surf zone forecasts</b><p>Surf zone forecasts list each input, such as surf height, rip risk and wind, before any summary. We show the inputs on every beach card for the same reason.</p><a class="more" href="https://www.weather.gov/hfo/" rel="noopener">NWS Honolulu</a></div>
<div class="tile"><b>Surf forecasters</b><p>Surf forecast sites turn one offshore swell into a per spot number using the direction each break faces. Our exposure step does that for swimmers instead of surfers.</p></div>
<div class="tile"><b>Open source diagrams</b><p>These charts are written as text with <a href="https://github.com/mermaid-js/mermaid" rel="noopener">Mermaid</a> and the formulas with <a href="https://github.com/KaTeX/KaTeX" rel="noopener">KaTeX</a>, both open source on GitHub, so they stay in step with the code.</p></div>
</div>
<p>For the short version in plain words, see <a href="/today/how-we-score">how we score beaches</a>.</p>
"""

HTML = page("how-it-works", "How OceanSafe works: data sources, formulas and flow charts",
            "Follow a Hawaiʻi beach rating from NOAA, USGS and Open-Meteo data through each OceanSafe step, with flow charts and the exact formulas.",
            body, h1="How OceanSafe works, step by step", eyebrow="Data and formulas", mermaid=True, katex=True)
