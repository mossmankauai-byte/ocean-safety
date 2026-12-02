from common import chart, page

MAP = """
flowchart TD
  G["Visitor"]:::step
  B["Business partner"]:::step
  A["Books a tour<br/>or stay"]:::money
  S["Buys in a<br/>partner's shop"]:::money
  P["Pays for<br/>a plan"]:::money
  BK["Booking site<br/>takes payment"]:::src
  SQS["Partner's own<br/>Square account"]:::src
  SQO["OceanSafe's<br/>Square account"]:::src
  O1["Commission<br/>to OceanSafe,<br/>shared with<br/>the referrer"]:::good
  O2["Sale to partner,<br/>fee split off<br/>by Square"]:::good
  O3["Plan fee<br/>to OceanSafe"]:::good
  G --> A --> BK --> O1
  G --> S --> SQS --> O2
  B --> P --> SQO --> O3
"""

AFF = """
sequenceDiagram
  autonumber
  participant V as Visitor
  participant App as OceanSafe app
  participant Site as Booking site
  participant OS as OceanSafe
  participant Ref as Partner or creator
  V->>App: Opens the app from a partner's QR or a creator's link
  Note over App: The link carries a ref tag, so the visit is credited
  App->>V: Safety reading first, then tours that fit today
  V->>Site: Books and pays on the booking site
  Site-->>OS: Pays OceanSafe a commission later, per its program
  OS-->>Ref: Shares the commission per the partner's terms
"""

SHOP = """
sequenceDiagram
  autonumber
  participant V as Visitor
  participant App as OceanSafe app
  participant Fn as OceanSafe checkout function
  participant Sq as Shop's own Square account
  participant Shop as Shop
  V->>App: Adds items to the cart
  App->>Fn: Sends item ids and quantities
  Note over Fn: Looks up prices on the server. Never trusts a price from the phone
  Fn->>Sq: Creates a checkout link on the shop's account, with OceanSafe's fee set
  Sq->>V: Hosted Square checkout page
  V->>Sq: Pays by card on Square
  Sq-->>Shop: Money settles in the shop's Square balance
  Sq-->>Fn: Fee portion goes to OceanSafe. Payment confirmed back
  Fn-->>V: Order marked paid. Pickup code if it is a pickup order
"""

PLAN = """
sequenceDiagram
  autonumber
  participant Op as Partner
  participant OS as OceanSafe
  participant Sq as OceanSafe's Square
  Op->>OS: Signs up free, or chooses a paid plan
  OS->>Sq: Starts a monthly subscription, for example per room or per car
  Sq->>Op: Emails an invoice each month. No card kept on file
  Op->>Sq: Pays the invoice
  OS-->>Op: Paid features unlock on the partner's Dashboard
"""

body = f"""
<p class="lede">Money moves through OceanSafe in three ways: commissions on bookings, sales in partners' shops, and partners' monthly plans. In every case the visitor pays a booking site or Square directly. OceanSafe never holds a visitor's money and never sees a card number.</p>

<h2 id="map">The three streams</h2>
{chart(MAP, "Who pays whom. Booking sites and Square take every payment; OceanSafe receives a commission, a fee, or a plan payment.")}

<h2 id="bookings">1. Bookings through tagged links <span class="pill live">Live</span></h2>
<p>When a visitor books a tour or a stay from inside OceanSafe, the booking happens on the partner booking site, such as GetYourGuide or Viator for tours. The site pays OceanSafe a commission later under its own affiliate program. Every partner and creator gets a tagged link, so OceanSafe can see who sent the visitor and share the commission.</p>
{chart(AFF, "The visitor pays the booking site, never OceanSafe. Tours always appear after the safety reading and are labeled as paid links. Nothing paid appears on a safety card.")}
<ul>
<li><b>Creators</b> earn half the commission on tours booked through their own link, paid monthly. See <a href="/creators">OceanSafe Creators</a>.</li>
<li><b>Partners on a free plan</b> share in the tour commissions their guests generate, on the terms in their partner agreement.</li>
</ul>

<h2 id="shop">2. Sales in a partner's shop <span class="pill live">Live on Square</span></h2>
<p>Shops, rental desks and concierges can sell their own products and rentals inside the app. The shop connects its own Square account. Checkout happens on Square, on the shop's account, so the shop is the seller of record and is paid straight into its own balance. Square's card processing fee is the shop's normal Square cost; OceanSafe does not mark it up.</p>
{chart(SHOP, "Square splits OceanSafe's fee off at the moment of sale, so OceanSafe never holds the shop's money either.")}
<div class="tscroll"><table>
<tr><th>Plan</th><th>OceanSafe's fee on a shop sale</th></tr>
<tr><td>Flat paid plans (shops, car fleets)</td><td>None. The fee is set to zero; the plan fee covers it</td></tr>
<tr><td>Free plans</td><td>A share of each sale, set per partner and shown in the partner's agreement</td></tr>
</table></div>
<p>Rental deposits never go through these links. They stay entirely in the shop's own Square, so a fee is never taken from a deposit.</p>
<p>Products from Amazon are not sold through checkout at all. They are plain Amazon links with an associate tag, and Amazon pays a commission to the tag's owner.</p>
<p><span class="pill notyet">Built, not switched on</span> A Stripe version of the same checkout exists as a second option. It works the same way: the charge is made on the shop's own Stripe account, and OceanSafe's fee rides along as an application fee.</p>

<h2 id="plans">3. Partners' monthly plans <span class="pill live">Live on Square</span></h2>
<p>Hotels, timeshares, vacation rental managers, car fleets, shops and concierges can use OceanSafe for free, or choose a paid plan. Paid plans bill through OceanSafe's own Square account. Per unit plans, like per room or per car, are monthly subscriptions billed by emailed invoice, with no card kept on file. For anything custom, OceanSafe can send a Square payment link for a one time or monthly amount. A link charges no one until the partner opens it and pays.</p>
{chart(PLAN, "Plan billing is separate from shop sales. It never touches a visitor's payment.")}
<p>Current plans are on the partner pages, such as <a href="/join">Join</a> and <a href="/plan">Plans</a>.</p>

<h2 id="who-holds">Who holds the money</h2>
<div class="tscroll"><table>
<tr><th>Payment</th><th>Who takes it</th><th>Where it lands</th><th>OceanSafe's part</th></tr>
<tr><td>Tour or stay booking</td><td>The booking site</td><td>The tour or stay operator</td><td>A commission paid later by the booking site</td></tr>
<tr><td>Shop or rental sale</td><td>Square, on the shop's account</td><td>The shop's Square balance</td><td>A fee split off by Square at the time of sale, if the plan has one</td></tr>
<tr><td>Amazon product</td><td>Amazon</td><td>Amazon</td><td>A commission to the associate tag's owner</td></tr>
<tr><td>Partner plan</td><td>Square, on OceanSafe's account</td><td>OceanSafe</td><td>The plan fee</td></tr>
</table></div>

<h2 id="rules">The rules that never bend</h2>
<ul>
<li>The safety reading always comes first. Paid offers follow it and are always disclosed.</li>
<li>Nothing paid ever appears on a safety card.</li>
<li>OceanSafe never holds a visitor's money and never stores card numbers.</li>
<li>Shop prices are always looked up on the server, never taken from the visitor's phone.</li>
</ul>
"""

HTML = page("how-payments-work", "How payments work in OceanSafe",
            "How money moves through OceanSafe: booking commissions, partner shop sales on Square, and partner plans, with flow charts. OceanSafe never holds a visitor's money.",
            body, h1="How payments work", eyebrow="Money flow", mermaid=True, noindex=True)
