# Explainer pages

Source for how-it-works, watch, how-payments-work, kiosk-and-ai and system-overview.

1. `python3 build.py <outdir>` writes the pages with KaTeX tags. The pages tell each flow from the visitor's side with picture steps and icon strips (`step`, `strip`, `photo` in common.py). Mermaid `chart()` is still there if a page needs one.
2. Serve `<outdir>` on localhost:8765 and run `node prerender.js <outdir> <dest>`. It renders the
   charts and formulas in headless Chromium, so the shipped pages are static HTML with no chart
   script. It needs local copies of mermaid@11.4.1, katex@0.16.11 and the DM Sans and Fraunces
   fontsource files (paths at the top of the script).
3. Copy the five pages from `<dest>` to the repo root. KaTeX CSS and fonts live in /vendor/katex.
   Pictures live in /assets/explainers: app screenshots from /assets and frames from OceanSafe's own
   long video, cropped so no burned in captions show.

The worked example on how-it-works was checked by running the app's own scoring code.
