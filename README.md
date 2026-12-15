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

## Reading the correlation page

The primary question concerns early literacy, using grade 3 SOL reading in the latest matched county year. This choice was made before computing results. Other outcomes and periods are exploratory. The current data pair FY 2024 and 2025 spending with school years ending in those years, plus FY 2023 with the 2022–23 eligible college-entry cohort. The 16-month follow-up belongs to the graduating cohort. Raw CTE counts vary with system size and are excluded from this analysis.

Each point has equal weight. Divide actual nominal operating dollars by end-of-year ADM and pair with a published percentage using the division ID and year. County scope uses 95 primary systems, including shared city populations. All divisions includes both town systems and independent cities, yielding 131 possible pairs per period. Drop unmatched IDs, missing or suppressed rates, rates outside 0–100 and invalid spending or ADM. The matched CSV includes division IDs, aliases, source references and numeric values. Read IDs as text to retain leading zeros.

Pearson r is the centered cross-product sum divided by the geometric mean of both centered sums of squares. With at least four observations and variation on both axes, use two-sided Student t with n − 2 degrees of freedom at r × √((n − 2)/(1 − r²)). The individual 95% interval is tanh(atanh(r) ± 1.959964/√(n − 3)). Perfect correlation uses the limiting values. Test the primary question at raw p < 0.05. For exploration, use Holm p < 0.05 across all valid combinations, including the primary test (currently 18). Multiply sorted p-values by the remaining test count, take cumulative maxima, cap at one and restore original order.

The nearly complete population makes r descriptive. Intervals and tests assume a model with independent, approximately bivariate normal observations. Geographic dependence, unusual points, small systems, incomplete coverage, profile rounding, student needs, poverty, regional costs and compensatory funding complicate interpretation. Single-year spending cannot represent cumulative exposure or establish causality.

References include [SciPy Pearson inference](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.pearsonr.html) and [Holm adjustment](https://stat.ethz.ch/R-manual/R-devel/library/stats/html/p.adjust.html). The lazy analysis module uses jStat under the [MIT license](public/jstat-license.txt).

## Comparison and map interactions

Gaps use displayed precision and percentage points for rates. The comparison CSV appends Compared with, Signed gap and Gap unit. Higher spending is green as an amount only. Lower chronic absenteeism is favorable. ADM, poverty, fiscal capacity and raw credential counts have neutral gaps. Shared, unavailable and incomparable results have no numeric gap.

Map pan uses native [pointer capture](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture) and a constrained SVG group following the [D3 zoom](https://d3js.org/d3-zoom) transform and click-distance patterns. This keeps React in control of buttons, touch behavior and county selection without wheel zoom. Zoom in to drag or use directional buttons. Reset restores the full state.

## Difference from Virginia

Correlation defaults to differences. Use ?view=correlation&mode=actual for raw axes or ?view=correlation&mode=delta for gaps. The two displays share a sample, physical scale spans and a regression line. Subtract Virginia operating dollars per pupil (statewide total divided by ADM) and its published outcome percentage from each division in the same period. These statewide benchmarks are independent of the selected scope. Absenteeism retains its original sign. Lower rates are favorable.

Quadrants use strict comparisons before display rounding. A point on either benchmark counts once outside the quadrants. Published rates can already be rounded. Explore computes gaps at displayed precision, so a final digit may differ. The matched CSV preserves raw numeric values, benchmarks, gaps and categories. Missing benchmarks disable the difference view.

Translation leaves Pearson correlation, slope and inference unchanged because each observation and its sample mean move by the same amount. The fitted line need not pass through the statewide benchmark. These comparisons cannot isolate the effect of spending. See [Illinois correlation notes](https://discovery.cs.illinois.edu/static/worksheets/m6/m6-02b_Outliers%20Impact%20on%20Correlation.pdf). The existing SVG uses [linear scaling](https://d3js.org/d3-scale/linear) and [reference lines](https://observablehq.com/plot/marks/rule) without new dependencies.
