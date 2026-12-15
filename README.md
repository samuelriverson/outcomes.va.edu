# Virginia K–12 Funding & Outcomes

An independent public-data dashboard for exploring Virginia school spending, comparing localities and examining illustrative state aid allocations. The static React and TypeScript application uses verified public data and runs without a database or API key.

## Run and verify

Use Node 20.19+ or 22.12+ with npm. This project was verified on Node 24.

    npm ci
    npm run dev
    npm test
    npm run build
    npx playwright install chromium
    npm run test:browser

The production files are in dist/. Use npm run preview to serve the production build. Relative asset paths allow the built site to be served from a repository subdirectory. Set CHROME_PATH to use an existing Chrome executable. Set DASHBOARD_SCREENSHOTS=1 when running browser tests to save desktop and mobile captures.

## Data and interpretation

| Series | Coverage |
| --- | --- |
| Locality map | 95 counties and 38 independent cities, from the 2025 Census cartographic boundary file. |
| Operating spending | FY 2022–25 actual Table 15 spending. There are 132 reporting units in FY 2022 and 131 per year from FY 2023. State includes the separately retained sales-tax component. Totals reconcile within source rounding. |
| Graduation, grade 3 reading, grade 5 math, and absenteeism | School years ending 2024–26. The SOL import uses the rounded pass rates in the published VDOE division and state profiles. Those tables do not provide test numerators and denominators. The latest graduation cohort counts are attached where they reconcile with the profile trend rate. |
| College enrollment | The 2022–23 eligible-graduate cohort and its 16-month follow-up. Exact public counts are used, and suppression is preserved. |
| Career pathways | Students earning at least one CTE credential by reporting year, with unavailable values labeled. |
| Fiscal and need context | 2024 Census SAIPE school district poverty estimates and the Virginia House Appropriations Committee’s 2024–26 and 2026–28 LCI appendix. |

Finance, outcomes and geography can have different reporting units. Table 15 combines Fairfax County and Fairfax City, Greensville and Emporia, and Williamsburg and James City County. Alleghany and Covington consolidated in July 2022. Separate town division choices are provided for Colonial Beach and West Point. Lexington’s high school students attend Rockbridge County under a tuition agreement, so Lexington’s own graduation and college-entry measures are labeled not applicable. Each compared value shows its own signed difference from the other column. With two localities, Virginia remains a neutral reference. College acceptance offers and graduate wages linked to Virginia divisions have no verified comparable statewide public series in the project’s research. [Lexington City Schools strategic plan](https://www.lexingtonva.gov/home/showpublisheddocument/2010/637838017669034258#page=3)

The scenario distributes a hypothetical state increment by public-school ADM or the Census estimate of school-age children in poverty. Each FY 2025 finance unit participates once. The poverty rule combines documented, non-overlapping Census district inputs where the financial reporting unit is shared. Whole dollars reconcile by largest remainder. This illustrative allocation models dollars rather than enacted entitlements or effects on students.

## Refresh and audit

Install Python 3 and the import dependencies. A refresh requires public internet access.

    python -m pip install -r requirements-data.txt
    python scripts/fetch_sources.py
    python scripts/build_data.py
    npm test

The acquisition script caches downloads in the ignored .data-cache/ directory. Move or refresh that cache when deliberately collecting a newer source revision. The importer validates spending totals, component amounts, per-pupil arithmetic and locality coverage. The generated manifest under public/data/ records sources, file checksums and observed coverage. Division profiles have individual source URLs in the normalized asset.

The FY 2025 official workbook endpoint was inaccessible during the build. The import uses a district-hosted copy of the published Table 15 actuals and reconciles its results against the table and spot checks. The data pipeline never executes spreadsheet macros.

- [VDOE fiscal and expenditure reports](https://www.doe.virginia.gov/data-policy-funding/data-reports/statistics-reports/superintendent-s-annual-report)
- [VDOE School Quality Profiles](https://schoolquality.virginia.gov/virginia-divisions)
- [Census school district poverty estimates](https://www.census.gov/data/datasets/2024/demo/saipe/2024-school-districts.html)
- [Census 2025 cartographic boundaries](https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html)
- [JLARC Virginia education funding review](https://jlarc.virginia.gov/landing-2023-virginias-k-12-funding-formula.asp)

## Comparison and map interactions

Gaps use displayed precision and percentage points for rates. The comparison CSV appends Compared with, Signed gap and Gap unit. Higher spending is green as an amount only. Lower chronic absenteeism is favorable. ADM, poverty, fiscal capacity and raw credential counts have neutral gaps. Shared, unavailable and incomparable results have no numeric gap.

Map pan uses native [pointer capture](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture) and a constrained SVG group following the [D3 zoom](https://d3js.org/d3-zoom) transform and click-distance patterns. This keeps React in control of buttons, touch behavior and county selection without wheel zoom. Zoom in to drag or use directional buttons. Reset restores the full state.

## Peer Comparison

Open ?view=peers&division=052 for Lee County. Without a selection the first division alphabetically is shown. Older correlation links resolve to peers and keep a valid Explore division, including town overrides. This page uses a fixed snapshot independent of the Explore year.

- [VDOE Table 15](https://www.doe.virginia.gov/data-policy-funding/data-reports/statistics-reports/superintendent-s-annual-report) supplies FY 2025 operating dollars divided by end-of-year average daily membership (ADM). This is a single year of operating spending.
- [School Quality Profiles](https://schoolquality.virginia.gov/download-data) provide 2024–25 all-student chronic absenteeism, grade 3 reading, grade 5 math and on-time graduation. Graduation is cohort based. Earlier college cohorts and raw credential counts are omitted. Virginia values are the official statewide records.
- School-age poverty estimate, 2024 uses [Census SAIPE](https://www.census.gov/data/datasets/2024/demo/saipe/2024-school-districts.html) counts for resident children ages 5–17. This differs from enrolled student disadvantage. Divide the poverty count by the resident child count and multiply by 100. Combine the component counts for Fairfax County/City, Greensville/Emporia and Williamsburg/James City before division.
- The [2024–25 CCD directory](https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip) maps ST_LEAID (VA- plus the three-digit VDOE ID) to the string LEAID. Join that ID to LOCALE in the [NCES EDGE district file](https://nces.ed.gov/programs/edge/data/EDGE_GEOCODE_PUBLICLEA_2425.zip). Codes 11–13, 21–23, 31–33 and 41–43 give City, Suburban, Town and Rural. The importer checks duplicate keys, locale validity and existing Census IDs. Public data contains the crosswalk and the manifest records checksums and exceptions.

All 131 operating divisions matched uniquely, with no unmatched or ambiguous IDs. Statewide totals, local aliases and other agencies are outside this population. Of the 131, 88 have a peer group and 43 have too few qualifying divisions. The unit test logs qualifying counts by ID.

These are project rules. Exclude self, require identical broad locale, ADM ratio in [0.5, 2] and absolute poverty difference at most 10 percentage points. Rank by |log₂(peer ADM / selected ADM)| + |poverty gap in percentage points| / 10. Lower scores rank first, then ascending division ID. Keep at most eight and require five. Spending and outcomes never enter matching. Neither missing results nor unusually large gaps change the roster. For each measure use an equal-weight median of at least five finite available results, averaging the two middle values for even counts. Subtract it from the division value before display rounding. Lower absenteeism is favorable. Spending has no inherent favorable direction. Gaps guide investigation and do not identify causes.

Source check for Lee County (052) found 22 candidates. The eight closest in order were Buchanan (014), Scott (084), Charlotte (020), Russell (083), Alleghany Highlands (003), Patrick (070), Dickenson (026) and Nottoway (067). The FY 2025 spending median was $18,243 per pupil and the 2024–25 chronic absenteeism median was 17.4%.

## Where to investigate

The local Peer Comparison page uses a deterministic review rule for historical 2024–25 chronic absenteeism. See [Alleghany Highlands](https://schoolquality.virginia.gov/divisions/alleghany-highlands-public-schools) and the [VDOE definition](https://www.doe.virginia.gov/programs-services/student-services/attendance-school-engagement). For each division and school year use VDOE Absenteeism by Subgroup, All Students. Divide the count at 10% or above by the sum of that count and Below 10%, then multiply by 100. These counts are independent of finance ADM. Check source counts against bundled rates and compute from the counts before display rounding. Missing, inconsistent, invalid, suppressed or inapplicable results never become zeros.

Use the same fixed roster as Peer Comparison. Exclude the target and duplicate IDs. Require five reporting peers, a gap of at least 5 percentage points above the peer median and a rate strictly above the 75th percentile. The cutoff is a project choice with no official or statistical significance. Following [D3 R-7](https://d3js.org/d3-array/summarize#quantile), interpolate at zero-based position (n − 1) × p for the 25th, 50th and 75th percentiles. Only an elevated finding triggers a predefined school and grade check. A gap does not identify a cause or justify a funding change.

Only the audited 2023–24 and 2024–25 pair is used for persistence. Both years use the same all-student categories in the same division profiles. The same 131 reporting IDs appear in both annual finance files. These IDs represent reporting units, not independent verification of every geographic boundary. Recheck definitions and division reorganizations before a refresh, and invalidate affected period keys in investigation.ts if they change. Require at least five identical reporting IDs in the overlap and recompute both years on that intersection. Missing target rates or incompatible periods result in “Trend not assessed.” The standalone 2024–25 finding uses all available named peers.

Of 131 divisions, 88 had enough reports, 43 had insufficient comparisons, 72 did not meet the rule and 16 were flagged. Twelve of the 16 met the rule in both years. For example, Alleghany Highlands reported 724 of 2,653 students in the upper absence category in 2024–25 (27.3%).
