# Lot Change Verifier

Internal tool for reagent lot-change verification. Enter paired old-lot and
new-lot results for an analyte and the app checks each pair against the
analyte's total allowable error (TEa). Numeric analytes are checked against
TEa; qualitative assays are checked by positive/negative agreement (one
positive and one negative sample are needed).

Where an analyte has a documented reportable range, results outside it are not
judged by percent. A pair with both results off the same end is excluded from
the count, and a pair with one result out of range either fails (when even the
nearest limit is over TEa) or is marked for review. Undetermined pairs, excluded
QC, or no comparable pairs at all make the overall result Review, never Pass.

## TEa data

`app/tea-data.ts` is generated; do not edit it by hand. To update it from a
new TEa Reference Database release, run:

    node scripts/gen-tea-data.mjs <path-to-ref-tea-database-vX.Y.md>

Each analyte table must have these 14 columns, in order: Analyte, Instrument,
TEa %, TEa Fixed, Criterion, QC Lv, Control, Cat#, Specimen, Units, Source,
Low Limit, High Limit, Limit Source. Limits are bare numbers in the row's
units; leave them blank when undocumented. A limit needs a source, and
qualitative analytes cannot have one.

## Development

    npm ci
    npm run dev
