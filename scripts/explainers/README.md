# Explainer pages

Source for how-it-works, watch, how-payments-work, kiosk-and-ai and system-overview.

1. `python3 build.py <outdir>` writes the pages with Mermaid and KaTeX tags.
2. Serve `<outdir>` on localhost:8765 and run `node prerender.js <outdir> <dest>`. It renders the
   charts and formulas in headless Chromium, so the shipped pages are static HTML with no chart
   script. It needs local copies of mermaid@11.4.1, katex@0.16.11 and the DM Sans and Fraunces
   fontsource files (paths at the top of the script).
3. Copy the five pages from `<dest>` to the repo root. KaTeX CSS and fonts live in /vendor/katex.

The worked example on how-it-works was checked by running the app's own scoring code.
