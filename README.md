# Lot Change Verifier

Internal tool for reagent lot-change verification. Enter paired old-lot and
new-lot results for an analyte and the app checks each pair against the
analyte's total allowable error (TEa). Numeric analytes are checked against
TEa; qualitative assays are checked by positive/negative agreement (one
positive and one negative sample are needed).

## TEa data

`app/tea-data.ts` is generated; do not edit it by hand. To update it from a
new TEa Reference Database release, run:

    node scripts/gen-tea-data.mjs <path-to-ref-tea-database-vX.Y.md>

## Development

    npm ci
    npm run dev
