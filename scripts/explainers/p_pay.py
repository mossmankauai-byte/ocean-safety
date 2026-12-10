from common import page, strip

body = f"""
<p class="lede">OceanSafe is free for visitors. It earns a little when a visitor books a tour or buys from a shop through the app, and when a business chooses a paid plan. In every case the visitor pays a booking site or Square directly. OceanSafe never holds a visitor's money and never sees a card number.</p>

<h2 id="tour">When you book a tour</h2>
{strip([("phone","You tap a tour","Shown after the beach reading, labeled as a paid link.","you"),
        ("card","You pay the tour site","GetYourGuide or Viator takes the payment, like any booking.",""),
        ("coins","The site thanks OceanSafe","Later, it pays OceanSafe a commission. Your price is the same.","money")], "When you book a tour")}
<p class="strip-cap">If a hotel or creator sent you, their link is tagged, so they share in that commission. Creators get half on tours booked through their link, paid monthly.</p>

<h2 id="shop">When you buy from a shop in the app</h2>
{strip([("bag","You fill a cart","Snorkel gear, a rental or a local product from a shop on the island.","you"),
        ("card","You pay on Square","Checkout happens on the shop's own Square account.",""),
        ("coins","The shop gets paid","Square pays the shop straight away. On some plans a small fee goes to OceanSafe.","money")], "When you buy from a shop")}
<p class="strip-cap">The price is always looked up on OceanSafe's server, never taken from the phone, so nobody can change it on the way. Rental deposits stay entirely with the shop.</p>

<h2 id="plans">When a business uses OceanSafe</h2>
{strip([("hotel","A business signs up","Hotels, rentals, shops, concierges and car fleets can start free.",""),
        ("receipt","Paid plans get an invoice","Monthly, from OceanSafe's Square. No card kept on file.","money"),
        ("star","Extra features turn on","On the partner's Dashboard, for their guests.","")], "When a business uses OceanSafe")}
<p class="strip-cap">This never touches a visitor's payment. Current plans are on the <a href="/join">Join</a> and <a href="/plan">Plans</a> pages.</p>

<h2 id="who-holds">Who holds the money</h2>
<div class="tscroll"><table>
<tr><th>You pay for</th><th>Who takes it</th><th>Where it lands</th><th>OceanSafe's part</th></tr>
<tr><td>A tour or stay</td><td>The booking site</td><td>The tour or stay operator</td><td>A commission, paid later by the booking site</td></tr>
<tr><td>A shop item or rental</td><td>Square, on the shop's account</td><td>The shop's Square balance</td><td>A fee split off by Square, only if the shop's plan has one</td></tr>
<tr><td>An Amazon product</td><td>Amazon</td><td>Amazon</td><td>A commission to the owner of the link's tag</td></tr>
<tr><td>A business's plan</td><td>Square, on OceanSafe's account</td><td>OceanSafe</td><td>The plan fee</td></tr>
</table></div>

<h2 id="rules">The rules that never bend</h2>
<ul>
<li>The safety reading always comes first. Paid offers follow it and are always labeled.</li>
<li>Nothing paid ever appears on a safety card.</li>
<li>OceanSafe never holds a visitor's money and never stores card numbers.</li>
</ul>

<details class="math" id="details"><summary>For partners: the fine print</summary>
<h2 id="shop-fees">Shop fees by plan</h2>
<div class="tscroll"><table>
<tr><th>Plan</th><th>OceanSafe's fee on a shop sale</th></tr>
<tr><td>Flat paid plans (shops, car fleets)</td><td>None. The fee is set to zero; the plan fee covers it</td></tr>
<tr><td>Free plans</td><td>A share of each sale, set per partner and shown in the partner's agreement</td></tr>
</table></div>
<p>Square's card processing fee is the shop's normal Square cost. OceanSafe does not mark it up. Square splits OceanSafe's fee off at the moment of sale, so OceanSafe never holds the shop's money either.</p>
<h2 id="checkout-steps">What happens during a shop checkout</h2>
<ol>
<li>The app sends the item ids and quantities to OceanSafe's checkout function.</li>
<li>The function looks up prices on the server and creates a Square checkout link on the shop's own account, with OceanSafe's fee set.</li>
<li>The visitor pays by card on Square's hosted page.</li>
<li>The money settles in the shop's Square balance, the fee portion goes to OceanSafe, and the order is marked paid. Pickup orders get a pickup code.</li>
</ol>
<h2 id="plan-billing">How plan billing works</h2>
<p>Per unit plans, like per room or per car, are monthly Square subscriptions billed by emailed invoice. For anything custom, OceanSafe can send a Square payment link for a one time or monthly amount. A link charges no one until the partner opens it and pays.</p>
<h2 id="stripe">Stripe <span class="pill notyet">Built, not switched on</span></h2>
<p>A Stripe version of the same checkout exists as a second option. It works the same way: the charge is made on the shop's own Stripe account, and OceanSafe's fee rides along as an application fee.</p>
<h2 id="amazon">Amazon</h2>
<p>Products from Amazon are not sold through checkout. They are plain Amazon links with an associate tag, and Amazon pays a commission to the tag's owner.</p>
</details>
"""

HTML = page("how-payments-work", "How payments work in OceanSafe",
            "How money moves through OceanSafe, from the visitor's side: tour bookings, shop sales on Square, and business plans. OceanSafe never holds a visitor's money.",
            body, h1="How payments work", eyebrow="Money", noindex=True)
