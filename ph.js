/* ph.js: visit counting for every OceanSafe page that is not the app itself.
 *
 * index.html (and privacy.html, steward.html, p/demo.html) carry their
 * own inline PostHog block, which sends manual pageviews per tab and sheet. Every
 * other page (the /today beach pages, /best, /guide, the island guides, partner
 * and creator pages) loads this one file instead, so a visit there is counted too.
 *
 * Same project, same privacy settings as the app: anonymous, Do-Not-Track
 * respected, localStorage (no tracking cookie), session replay off, live domain
 * only. URLs are trimmed before they leave the browser: the hash is dropped and
 * only utm_*, from and ref survive in the query, so a token in a link is never sent.
 * Never load this on /d/<token> (the token is in the path) or set-password.
 */
(function () {
  var OS_PH_KEY = 'phc_kUmUGLTSt59DVjs4BiuWQBUmyrvVY6dzCsUWSgz6svLb';
  var OS_PH_HOST = 'https://us.i.posthog.com';

  if (window.posthog && window.posthog.__loaded) return;   // page already has the app's block
  var DNT = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1';
  if (DNT || !/(^|\.)oceansafety\.app$/i.test(location.hostname)) return;
  if (/^\/d(\/|\.html|$)/.test(location.pathname) || /set-password/.test(location.pathname)) return;

  var KEEP = /^(utm_source|utm_medium|utm_campaign|utm_content|utm_term|from|ref)$/;
  function trimUrl(u) {
    try {
      var x = new URL(u, location.href), q = new URLSearchParams();
      x.searchParams.forEach(function (v, k) { if (KEEP.test(k)) q.append(k, v); });
      var s = q.toString();
      return x.origin + x.pathname + (s ? '?' + s : '');
    } catch (_) { return u; }
  }

  // Which part of the site this is, so app visits and page visits can be told apart.
  var p = location.pathname;
  var section = /\/today(\/|$)/.test(p) ? 'today_page'
    : /^\/best(\/|$)/.test(p) ? 'best_page'
    : /\/guide(\/|$)/.test(p) ? 'guide_page'
    : /^\/embed(\/|$)/.test(p) ? 'embed'
    : /^\/(portal|portal-demo|portal-preview|portal-shop)(\/|$)/.test(p) ? 'partner_portal'
    : 'site_page';

  // A link a friend sent (?via=, from Text your group in convert.js or the app's Share sheet). Read here, for this
  // page view only, before convert.js takes it out of the address.
  var via = '';
  try { via = window.parent === window && new URLSearchParams(location.search).get('via') || ''; } catch (_) {}
  if (!/^(msg|wa|line|copy)$/.test(via)) via = '';

  // Official PostHog loader snippet (same as index.html).
  !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug getPageViewId".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);

  posthog.init(OS_PH_KEY, {
    api_host: OS_PH_HOST,
    capture_pageview: true,          // plain pages: one pageview per load
    capture_pageleave: true,
    autocapture: false,              // only pageviews and the link clicks below
    persistence: 'localStorage',     // no tracking cookie
    person_profiles: 'identified_only',
    respect_dnt: true,
    disable_session_recording: true,
    before_send: function (ev) {
      if (ev && ev.properties) {
        // The /embed/ preview is the app in a frame on this same site. Its widget marks belong to that frame only.
        delete ev.properties.embed_ref; delete ev.properties.embedded;
        if (via) ev.properties.arrived_via = via;
        ['$current_url', '$referrer', 'url'].forEach(function (k) {
          if (typeof ev.properties[k] === 'string' && /^https?:/.test(ev.properties[k])) ev.properties[k] = trimUrl(ev.properties[k]);
        });
      }
      return ev;
    }
  });

  // Acquisition source, same buckets as the app.
  var src = (function () {
    try {
      var qp = new URLSearchParams(location.search);
      var utm = (qp.get('utm_source') || '').toLowerCase();
      var ref = document.referrer ? new URL(document.referrer).hostname.toLowerCase() : '';
      var hay = ref + ' ' + utm;
      if (/(chatgpt|openai|perplexity|gemini|bard|copilot|claude\.ai|you\.com|poe\.com|meta\.ai|grok|x\.ai|mistral|lechat|phind|andisearch)/.test(hay)) return 'AI / LLM';
      if (/(google\.|bing\.|yahoo\.|duckduckgo|ecosia|brave|baidu|yandex|\bask\.|startpage)/.test(hay)) return 'Organic Search';
      if (/(facebook|instagram|twitter|t\.co|tiktok|youtube|reddit|pinterest|linkedin)/.test(hay)) return 'Social';
      if (utm) return 'Campaign';
      if (ref && ref !== location.hostname) return 'Referral';
      return 'Direct';
    } catch (_) { return 'Unknown'; }
  })();
  var supers = { acquisition_source: src, app: 'oceansafety.app', site_section: section };
  var qp2 = new URLSearchParams(location.search);
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) {
    var v = qp2.get(k); if (v) supers[k] = v;
  });
  posthog.register(supers);

  // Outbound and affiliate clicks, same event names as the app.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var url; try { url = new URL(a.href, location.href); } catch (_) { return; }
    if (!/^https?:$/.test(url.protocol)) return;
    if (url.host === location.host) {
      // A sheet to print or a table of ours. Opening one is no page view, so it would go uncounted.
      if (/\.(pdf|png|csv)$/.test(url.pathname)) posthog.capture('file_open', { label: url.pathname, context: section });
      return;
    }
    var host = url.hostname.replace(/^www\./, '');
    var partner = /booking\./.test(host) ? 'booking'
      : /(vrbo|expedia)/.test(host) ? 'vrbo'
      : /getyourguide/.test(host) ? 'getyourguide'
      : /viator/.test(host) ? 'viator' : host;
    var isAffiliate = (a.rel && /sponsored/i.test(a.rel)) ||
      /(aid=|adid=|[?&]ref=|partner|getyourguide|booking\.|vrbo)/i.test(a.href);
    posthog.capture(isAffiliate ? 'affiliate_click' : 'outbound_click',
      { partner: partner, host: host, url: trimUrl(a.href), context: section });
  }, true);
})();
