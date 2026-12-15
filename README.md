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

Peer Comparison screens four historical 2024–25 outcomes against one fixed roster. Exclude self, duplicates, suppressed, missing and invalid observations. For each outcome require at least five valid peers. Use [R-7 interpolation](https://d3js.org/d3-array/summarize#quantile) at (n − 1) × p on sorted rates for quartiles and median. Values are evaluated before display rounding.

A division qualifies if its shortfall is at least five percentage points and its rate lies strictly beyond the unfavorable quartile. For chronic absenteeism, subtract the median from the division rate and require a rate above the 75th percentile. For grade 3 reading, grade 5 math and on-time graduation, subtract the division rate from the median and require a rate below the 25th percentile. Displayed gaps always use division minus median. The five-point threshold is a product choice without official or statistical significance.

Rank qualifying findings by largest shortfall, then persistence, then greatest distance beyond the unfavorable quartile, then ascending metric ID. This ordering helps triage reviews. Equal percentage-point gaps may have different practical importance across outcomes. Spending is descriptive only. The checks are predefined and cannot establish causes.

Compare the same VDOE all-student series in 2023–24 and 2024–25. Use only identical reporting IDs with valid observations in both years and recalculate benchmarks for each year on that intersection. Require at least five common peers, stable reporting units and comparable definitions. Persistent means the rule held in both years. Current-year means only 2024–25. Missing or incompatible histories and flags that disappear on the common sample have no trend assessment.

The audit checked both years in the same grade/subject Passed columns, the four-year division graduation series and the all-student absence counts (10% or above divided by both absence categories together). SOL rates are rounded in the source. Virginia retained the same [passing cut score](https://www.doe.virginia.gov/teaching-learning-assessment/student-assessment/cut-scores) during this period. Test content, student populations and [graduating cohorts](https://www.doe.virginia.gov/data-policy-funding/data-reports/statistics-reports/graduation-completion-dropout-postsecondary-data/virginia-cohort-reports-713) may differ. Persistence describes repeated relative flags, not individual growth. Matching division IDs in both finance files are a proxy for stable reporting boundaries. Recheck reorganizations and definitions before extending the years.

### 2024–25 verification

131 operating divisions screened. 88 had all four comparisons, 43 had insufficient peers, 37 had no qualifying gap, 51 had at least one and 25 had several. At least one gap persisted in 38 divisions. Counts below can overlap except in the priority column.

| Outcome | Qualifying | Priority | Persistent |
|---|---:|---:|---:|
| Chronic absenteeism | 16 | 10 | 12 |
| Grade 3 reading | 27 | 19 | 17 |
| Grade 5 math | 29 | 18 | 18 |
| On-time graduation | 10 | 4 | 6 |

An independent recalculation using cached VDOE profiles and audited rosters reproduced all rankings. Examples include Alleghany Highlands (003), Accomack County (001), Amelia County (004) and Charlotte County (020). The application runs locally in the browser without an ML service.
