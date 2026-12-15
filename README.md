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

Finance, outcomes and geography can have different reporting units. Table 15 combines Fairfax County and Fairfax City, Greensville and Emporia, and Williamsburg and James City County. Alleghany and Covington consolidated in July 2022. Separate town division choices are provided for Colonial Beach and West Point. Lexington’s high school students attend Rockbridge County under a tuition agreement, so Lexington’s own graduation and college-entry measures are labeled not applicable. Comparison differences use B minus A. College acceptance offers and graduate wages linked to Virginia divisions have no verified comparable statewide public series in the project’s research. [Lexington City Schools strategic plan](https://www.lexingtonva.gov/home/showpublisheddocument/2010/637838017669034258#page=3)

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
