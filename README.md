# Lot Change Verifier

Internal tool for reagent lot-change verification. Numeric analytes are checked
against QC limits and the analyte's total allowable error (TEa); qualitative
assays are checked by positive/negative agreement (one positive and one
negative sample are needed).

For numeric analytes, enter QC and patients separately:

- **QC, per level:** the old lot's 30-day mean and SD from the QC report, and
  three replicates on the new lot. The mean of the three must be within 2 SD of
  the 30-day mean. Outside 2 SD is Review, never Fail by itself.
- **Patients:** one old-lot and one new-lot result per sample. The difference is
  taken relative to the average of the two lots and checked against TEa. Where
  the criterion has a percent and a fixed limit, the greater one applies.
  Exactly at the limit passes.

Patient samples are grouped into Low, Mid and High by old-lot value (thirds by
rank); the bench can set a sample's level by hand. Each level is judged on the
mean of its signed differences as a share of TEa.

| Lot result | When |
| --- | --- |
| Fail | Any level's mean difference is over TEa |
| Review | Single samples over TEa, QC outside 2 SD, fewer than 5 comparable patient samples, or anything incomplete or unsettled |
| Pass | Every QC level complete and within 2 SD, at least 5 comparable patient samples, all within TEa |

Where an analyte has a documented reportable range, a patient pair with both
results off the same end is excluded and does not count toward the 5. With one
result out of range, the limit it crossed is used in its place: if the pair is
still over TEa it counts as over, otherwise it is marked for review. A QC level
with any value out of range is Review.

The printed record fits one Letter page with up to 20 patient rows.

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
