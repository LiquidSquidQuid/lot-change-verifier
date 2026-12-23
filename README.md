# Lot Change Verifier

Internal tool for reagent lot-change verification. Numeric analytes are checked
against QC limits and the analyte's total allowable error (TEa); qualitative
assays are checked by positive/negative agreement (one positive and one
negative sample are needed).

For numeric analytes, enter QC and patients separately:

- **QC, per level:** the old lot's 30-day mean and SD from the QC report, and
  three replicates on the new lot. The mean of the three must be within 2 SD of
  the 30-day mean. Outside 2 SD, or within 2 SD but over TEa, needs further
  evaluation: the result is Review, not Fail.
- **Patients:** one old-lot and one new-lot result per sample, checked against
  TEa. More than 20% over TEa fails the lot; any fewer is Review.

Every QC level must be entered in full (30-day mean, SD and three replicates)
before the lot can Pass. Until then the result is Review.

Where an analyte has a documented reportable range, results outside it are not
judged by percent. A pair with both results off the same end is excluded from
the count, and a pair with one result out of range either fails (when even the
nearest limit is over TEa) or is marked for review. A QC level with only some
replicates out of range is also marked for review. Undetermined pairs, excluded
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
