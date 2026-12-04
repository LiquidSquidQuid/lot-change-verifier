# Lot Change Verifier

Internal tool for reagent lot-change verification. Enter paired old-lot and
new-lot results for an analyte and the app checks each pair against the
analyte's total allowable error (TEa). Only quantitative analytes are
listed; qualitative assays are verified by category agreement on the form.

## TEa data

`app/tea-data.ts` is generated; do not edit it by hand. To update it from a
new TEa Reference Database release, run:

    node scripts/gen-tea-data.mjs <path-to-ref-tea-database-vX.Y.md>

## Development

    npm ci
    npm run dev
