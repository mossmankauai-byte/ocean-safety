# OceanSafe asset register

`register.csv` lists every asset that ships inside the OceanSafe package, with who made it and what we
are allowed to do with it. Videos, drawings, photos and data are never licensed on their own. They come
with OceanSafe as its safety assets, but a licensee still shows them in their own app, so each one has
to be something we are allowed to pass on.

## Build it

```
node tools/library/build_register.mjs     # rebuilds register.csv
node tools/library/bundle_check.mjs       # what is held out of a package, and why
node tools/library/bundle_check.mjs --list
```

The builder reads beach records, place photos and their credits, species drawings, species photos,
culture data files and page folders straight from the repo. Assets the code cannot see (videos, brand,
translations, the scoring model) live in `manual.csv`; add a row there when you make one. Hand entered
`checked_on`, `licensed_to` and `cultural_review` values are kept from one run to the next.

## Fields

| Field | Values |
| --- | --- |
| license | own, own edited work, CC0, CC BY x, CC BY-SA x, CC BY-NC, public domain, Pexels License, AI output (likely no US copyright), government open data, mixed, unknown |
| commercial_ok | yes, no, in app only, check per row, unknown |
| pass_on_ok | yes, no, unlogged (sources not written down), check voice terms, unknown |
| white_label_ok | yes, with credit (the credit must still show under a buyer's brand), no |
| share_alike | yes when edits to it must carry the same license |
| verify_status | needs human verify, needs native review, and similar flags from the data |
| licensed_to | each deal the asset is in, with its end date |

## Rules

1. An asset with no row, or with `commercial_ok` or `pass_on_ok` other than yes, never goes into a paid
   package. `bundle_check.mjs` lists them.
2. Each deal's Schedule A (the assets and credits the buyer gets) is printed from this file.
3. Every white label build has a credits screen listing the `with credit` rows.
4. Drawings marked AI output can go in the package but are never sold as exclusive.
5. Nothing with a `cultural_review` of none named goes into a Stories item.
