import { useState } from 'react'
import { Icon, downloadCsv } from './controls'
import { allocate, comparison, financeKey, formatValue, getRecord, isFinance, labelYear, metricList, metrics, money, number, stateAmount, statusText, type Dataset, type Funding, type MetricId, type Place, type RecordValue } from './model'

export function FundingMix({funding}: {funding: Funding}) {
  const slices = [{label:'Local', value:funding.local, color:'#40887d'}, {label:'State',value:stateAmount(funding),color:'#7ab4a4'}, {label:'Federal',value:funding.federal,color:'#c5a366'}]
  return <div className="funding-mix">
    <div className="mix-bar" aria-hidden="true">{slices.map(slice => <span key={slice.label} style={{flexGrow:slice.value,background:slice.color}}/>)}</div>
    <div className="mix-labels">{slices.map(slice => <div key={slice.label}>
      <span><i style={{background:slice.color}}/>{slice.label}</span><strong>{money.format(slice.value/funding.adm)}</strong>
    </div>)}</div>
    <p className="mix-note">Per pupil · State includes {money.format(funding.salesTax/funding.adm)} in state sales tax.</p>
  </div>
}

function valueText(metric: MetricId, result: RecordValue) {
  return result.value === undefined ? statusText[result.status] : formatValue(metric,result.value)
}

export function Snapshot({data, place, year, period, activeDivision, onCompare, compareActive}: {
  data: Dataset; place?: Place; year: string; period: (id: MetricId) => string; activeDivision?: string; onCompare: () => void; compareActive: boolean;
}) {
  const fundingYear = period('spending')
  const funding = data.funding[fundingYear]?.[place ? financeKey(place,fundingYear,activeDivision) : 'VA']
  const support = getRecord(data,place,'spending',fundingYear,activeDivision)
  const insights: MetricId[] = ['graduation','reading','math','postsecondary']
  return <aside className="panel snapshot" aria-labelledby="snapshot-heading">
    <div className="snapshot-top"><span className="small-label">{place ? 'Locality profile' : 'Statewide profile'}</span><span className="snapshot-icon"><Icon name="layers" size={19}/></span></div>
    <h2 id="snapshot-heading">{place?.name || 'Virginia'}</h2>
    <p className="snapshot-sub">{place ? `${place.type} · ${support.name}` : 'Public K–12 schools'}</p>
    <div className="snapshot-money">
      <span className="small-label">Operating spending per pupil</span>
      <strong>{valueText('spending', support)}</strong>
      <span>{labelYear('spending', fundingYear)} actuals{funding ? ` · ${money.format(funding.total)} total` : ''}</span>
    </div>
    {funding && <FundingMix funding={funding}/>}
    <div className="snapshot-outcomes">
      <div className="snapshot-section"><h3>Student outcomes</h3><span>All students</span></div>
      {insights.map(id => {
        const y=period(id)
        const result=getRecord(data,place,id,y,activeDivision)
        return <div className="snapshot-row" key={id}><span>{metrics[id].label}<small>{labelYear(id,y)}</small></span><strong className={result.value===undefined?'nonnumeric':''}>{valueText(id,result)}</strong></div>
      })}
    </div>
    {place ? <button type="button" className="primary snapshot-button" onClick={onCompare}><Icon name={compareActive?'compare':'plus'} size={17}/>{compareActive?'View comparison':'Compare with another locality'}<Icon name="arrow" size={17}/></button>
      : <div className="snapshot-tip"><Icon name="compare" size={16}/><span>Choose a locality to view its profile and start a comparison.</span></div>}
    <span className="sr-only">Selected reference year {year}</span>
  </aside>
}

export function Figure({id,record,other,against}:{id:MetricId;record:RecordValue;other?:RecordValue;against?:string}){
  const {gap,tone,text,reason}=comparison(id,record,other)
  return <span className={record.value===undefined?'cell-value cell-status':'cell-value'}>
    <span>{valueText(id,record)}</span>
    {gap!==undefined && <> <span className={'delta '+tone}><span aria-hidden="true">({text})</span>
      <span className="sr-only">{gap===0?'Equal to':text.replace(' pp',' percentage points')+' versus'} {against}</span></span></>}
    {reason && <small>{reason}</small>}
  </span>
}

export function DetailTable({data, a, b, divisionA, divisionB, period}: {data:Dataset; a?:Place; b?:Place; divisionA?:string; divisionB?:string; period:(id:MetricId)=>string}) {
  const rows = metricList.filter(metric => metric.id!=='lci' || Object.values(data.divisions).some(div => div.observations.lci))
  const rowData = (id: MetricId) => {
    const y=period(id)
    return [getRecord(data,a,id,y,divisionA), getRecord(data,b,id,y,divisionB), getRecord(data,undefined,id,y)] as const
  }
  function exportRows() {
    downloadCsv('virginia-k12-comparison.csv', [
      ['Metric','Period','Locality','Reporting unit','Value','Status','Numerator','Denominator','Source','Compared with','Signed gap','Gap unit'],
      ...rows.flatMap(({id,source,label}) => {
        const [left,right,state]=rowData(id)
        const entries = [{place:a?.name||'Virginia',value:left}, ...(b ? [{place:b.name,value:right}] : []), ...(a ? [{place:'Virginia',value:state}] : [])]
        return entries.map((entry,i) => {
          const base=a && i<2?entries[1-i]:undefined
          const gap=comparison(id,entry.value,base?.value).gap
          return [label,labelYear(id,entry.value.year),entry.place,entry.value.name,entry.value.value,entry.value.status,entry.value.numerator,entry.value.denominator,data.sources[source]?.url,base?.place,gap,gap===undefined?'':metrics[id].format==='percent'?'percentage points':metrics[id].format]
        })
      }),
    ])
  }

  return <section className="panel comparison" id="comparison" aria-labelledby="comparison-heading">
    <div className="panel-heading"><div><p className="small-label">Data table</p><h2 id="comparison-heading">{b ? `${a?.name || 'Virginia'} and ${b.name}` : a ? `${a.name} by metric` : 'Virginia by metric'}</h2></div><button type="button" className="secondary export" onClick={exportRows}><Icon name="download" size={16}/> CSV</button></div>
    {a && <p className="comparison-note">Each gap is relative to {b?'the other locality. Virginia is a reference only.':'the other column.'} <b>Green</b> marks more favorable rates or higher spending. <b>Red</b> marks less favorable rates or lower spending. Spending colors show amounts only. pp = percentage points.</p>}
    <div className="table-frame"><table className="compare-table">
      <caption className="sr-only">Values, reporting units and Virginia benchmarks for selected localities</caption>
      <thead><tr><th scope="col">Measure</th><th scope="col"><span className="chip a">A</span>{a?.name || 'Virginia'}</th>{b && <><th scope="col"><span className="chip b">B</span>{b.name}</th></>}{a && <th scope="col">Virginia</th>}</tr></thead>
      {(['Funding','Student outcomes','Student context'] as const).map(group => <tbody key={group}>
        <tr className="table-group"><th scope="rowgroup" colSpan={2 + (b?1:0) + (a?1:0)}>{group}</th></tr>
        {rows.filter(row => row.group===group).map(({id,label,source}) => {
          const [left,right,state] = rowData(id)
          const renderValue = (record:RecordValue, localityLabel: string, showUnit=false,other?:RecordValue,against?:string) => <td data-label={localityLabel}>
            <Figure id={id} record={record} other={other} against={against}/>
            {record.denominator!==undefined && <small>n = {number.format(record.denominator)}</small>}
            {showUnit && <small>{record.name}</small>}
          </td>
          return <tr className="metric-row" key={id}>
            <th scope="row">{label}{id==="attendance" && " (lower is better)"}<small>{labelYear(id,left.year)}{data.sources[source] && <> · <a href={data.sources[source].url} target="_blank" rel="noreferrer">Source<span className="sr-only"> for {label}</span></a></>}</small></th>
            {renderValue(left,a?.name || 'Virginia',Boolean(a),a?right:undefined,b?.name||'Virginia')}
            {b && renderValue(right,b.name,true,left,a?.name)}
            {a && renderValue(state,'Virginia',false,b?undefined:left,a.name)}
          </tr>
        })}
      </tbody>)}
    </table></div>
    <p className="table-note"><Icon name="info" size={16}/> Reporting years are shown per measure. Suppressed counts remain private. Differences describe reported results across places.</p>
  </section>
}

export function Trends({data, a, b, id, divisionA, divisionB}: {data:Dataset; a?:Place; b?:Place; id:MetricId; divisionA?:string; divisionB?:string}) {
  const years = Object.keys(data.funding).sort()
  const chosen = isFinance(id) && id!=='enrollment' ? id : 'spending'
  const dots = (place?:Place,override?:string) => years.map((year,index) => ({...getRecord(data,place,chosen,year,override),x:40+index*(405/(Math.max(years.length-1,1)))})).filter(dot=>dot.value!==undefined)
  const first=dots(a,divisionA),second=b?dots(b,divisionB):[]
  const max=Math.max(1,...[...first,...second].map(item=>item.value || 0))*1.08
  const y = (v:number) => 115-(v/max)*90
  const series = [{points:first,color:'#28776d',name:a?.name||'Virginia'},{points:second,color:'#ab542d',name:b?.name||''}].filter(s=>s.points.length>1)
  if (series.length === 0) return null
  return <section className="panel trends"><div className="panel-heading"><div><p className="small-label">Funding trends</p><h2>{metrics[chosen].label}</h2></div><span className="quiet-tag">Nominal dollars</span></div>
    <svg viewBox="0 0 480 145" className="trend-svg" role="img" aria-label={`${metrics[chosen].label} by fiscal year. ${series.map(s=>`${s.name}: ${s.points.map(point=>`${point.year} ${formatValue(chosen,point.value!)}`).join(', ')}`).join('. ')}`}>
      {[25,55,85,115].map(height=><line key={height} x1="40" x2="445" y1={height} y2={height} stroke="#e0e6de"/>)}
      {series.map((item,i)=><g key={item.name}><polyline points={item.points.map(point=>`${point.x},${y(point.value!)}`).join(' ')} stroke={item.color} strokeDasharray={i?'5 3':undefined} fill="none" strokeWidth="2.5"/>{item.points.map(point=><circle key={point.year} cx={point.x} cy={y(point.value!)} r="4" fill={item.color}><title>{labelYear(chosen,point.year)} · {formatValue(chosen,point.value!)}</title></circle>)}</g>)}
      {years.map((year,index)=><text key={year} x={40+index*(405/(Math.max(years.length-1,1)))} y="136" textAnchor="middle" fontSize="10" fill="#5c6b66">FY {year}</text>)}
    </svg><div className="trend-key">{series.map(item=><span key={item.name}><i style={{background:item.color}}/>{item.name}</span>)}</div>
    <ul className="trend-values" aria-label="Trend values">{years.map(year=><li key={year}><span>FY {year}</span>{series.map(item=>{const point=item.points.find(value=>value.year===year);return <strong key={item.name}>{point?formatValue(chosen,point.value!):'—'}</strong>})}</li>)}</ul>
    {(a?.division==='003'||b?.division==='003')&&<p className="table-note">Alleghany and Covington consolidated in July 2022. FY 2022 figures precede that change.</p>}
  </section>
}

export function Scenario({data,a,b}: {data:Dataset;a?:Place;b?:Place}) {
  const [budget,setBudget]=useState('100000000')
  const [method,setMethod]=useState<'enrollment'|'poverty'>('enrollment')
  const [showAll,setShowAll]=useState(false)
  const total=Math.min(10_000_000_000,Math.max(0,Number(budget)||0))
  const allUnits=Object.entries(data.funding['2025']||{}).filter(([id])=>id!=='VA')
  const matched=allUnits.filter(([id])=>data.weights?.[id]?.children)
  const weights=method==='enrollment'?allUnits:matched
  const allocation=allocate(total,weights.map(([id,record])=>({id,weight:method==='enrollment'?record.adm:data.weights?.[id]?.poverty||0})))
  const allocated=Object.values(allocation).reduce((sum,value)=>sum+value,0)
  const base=Object.values(weights).reduce((sum,[,item])=>sum+item.adm,0)
  const selected=[a,b].filter((p):p is Place=>Boolean(p)).map(place=>({place,id:financeKey(place,'2025')}))
  const sorted=[...weights].sort(([idA],[idB])=>(allocation[idB]??0)-(allocation[idA]??0)||idA.localeCompare(idB))
  return <div className="scenarios">
    <div className="page-intro"><p className="eyebrow"><span/> Policy simulator</p><h1>State aid allocation</h1><p>See how an illustrative increase in state aid could be distributed across Virginia’s public school systems.</p></div>
    <div className="scenario-grid">
      <section className="panel scenario-controls" aria-labelledby="scenario-settings"><h2 id="scenario-settings">Set a scenario</h2><label htmlFor="scenario-budget">Additional state aid</label><div className="budget-input"><span>$</span><input id="scenario-budget" type="number" min="0" max="10000000000" step="1000000" value={budget} onChange={event=>setBudget(event.target.value)}/></div>
        <div className="presets">{[25,50,100,250].map(amount=><button type="button" className="secondary" key={amount} onClick={()=>setBudget(String(amount*1e6))}>${amount}M</button>)}</div>
        <fieldset><legend>Allocation rule</legend><label className="rule"><input type="radio" name="rule" checked={method==='enrollment'} onChange={()=>setMethod('enrollment')}/><span><strong>By pupil</strong><small>Weights are FY 2025 end-of-year ADM.</small></span></label><label className="rule"><input type="radio" name="rule" checked={method==='poverty'} onChange={()=>setMethod('poverty')}/><span><strong>By school-age poverty</strong><small>Weights are 2024 Census estimates of children ages 5–17 in poverty.</small></span></label></fieldset>
        <p className="scenario-limit"><Icon name="info" size={17}/> Illustrative allocation. Local match and estimated changes in student outcomes are outside this model.</p>
      </section>
      <section className="panel scenario-results" aria-labelledby="scenario-results"><div className="panel-heading"><div><p className="small-label">Scenario results</p><h2 id="scenario-results">Additional state dollars</h2></div><button type="button" className="secondary" onClick={()=>downloadCsv('virginia-illustrative-aid.csv',[['Rule','FY 2025 unit','Reporting unit','Allocation dollars','ADM','2024 poverty count','Status'],...allUnits.map(([id,item])=>[method,id,data.financeNames[id],allocation[id],item.adm,data.weights?.[id]?.poverty,id in allocation?'Modeled':'Outside model coverage'])])}><Icon name="download" size={16}/> CSV</button></div>
        <div className="scenario-kpis"><div><span>Distributed statewide</span><strong>{money.format(allocated)}</strong></div><div><span>Reporting units in rule</span><strong>{weights.length}<small> / {allUnits.length}</small></strong></div><div><span>Dollars per pupil in scope</span><strong>{money.format(base?allocated/base:0)}</strong></div></div>
        {allocated!==Math.round(total)&&<p className="table-note">{money.format(Math.round(total)-allocated)} is unallocated.</p>}
        {method==='poverty' && <p className="table-note">The rule covers {matched.length} matched reporting units. The full increment is distributed among eligible units with a positive weight.</p>}
        {selected.length>0 && <div className="scenario-selected">{selected.map(({place,id})=><div key={place.id}><span>{place.name}<small>{data.financeNames[id]}</small></span><strong>{id in allocation?money.format(allocation[id]):'Outside coverage'}</strong></div>)}</div>}
        <table className="scenario-table"><caption className="sr-only">Modeled state aid by reporting unit</caption><thead><tr><th scope="col">Reporting unit</th><th scope="col">Additional aid</th><th scope="col">Per pupil</th></tr></thead><tbody>{sorted.slice(0,showAll?undefined:10).map(([id,item])=><tr key={id}><th scope="row">{data.financeNames[id]||id}</th><td>{id in allocation?money.format(allocation[id]):'—'}</td><td>{id in allocation?money.format(allocation[id]/item.adm):'—'}</td></tr>)}</tbody></table>
        <button type="button" className="secondary show-all" onClick={()=>setShowAll(!showAll)}>{showAll?'Show top 10':`Show all ${weights.length} reporting units`}</button>
      </section>
    </div>
  </div>
}

export function Methods({data}: {data:Dataset}) {
  const lci={name:'Virginia education budget · Standards of Quality and At-Risk Add-On',url:'https://budget.lis.virginia.gov/item/2026/2/HB30/Chapter/1/125/',coverage:'Enacted FY 2027–28 budget'}
  return <div className="methods">
    <div className="page-intro"><p className="eyebrow"><span/> Documentation</p><h1>Data & methods</h1><p>Sources, definitions and the choices behind each comparison.</p></div>
    <div className="method-grid"><section className="panel method-panel"><h2>Sources</h2><ul className="source-list">{[...Object.values(data.sources),lci].map(source=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.name}<Icon name="external" size={16}/></a><span>{source.coverage}</span></li>)}</ul></section>
      <section className="panel method-panel"><h2>How to read the dashboard</h2><dl>
        <dt>Geography</dt><dd>The map covers 95 counties and 38 independent cities. Funding and outcomes are measured by the reporting school division or fiscal agent. Shared figures are counted once statewide. Colonial Beach and West Point are offered as additional division views.</dd>
        <dt>Money</dt><dd>Table 15 covers actual operating expenditures. State includes retail sales and use tax. Per-pupil figures use year-end ADM. Historical dollar values are nominal. Table 15 includes neither capital outlay nor debt service.</dd>
        <dt>Years and student privacy</dt><dd>Finance, assessment years and graduate cohorts are labeled separately. Small-cell suppression is retained. Missing values and shared records do not generate a numeric gap.</dd>
        <dt>Statewide benchmark</dt><dd>Use the published statewide figure where present. The poverty benchmark combines the successfully matched Census district counts. The population counted for college enrollment is limited to eligible diploma recipients.</dd>
        <dt>Scenario</dt><dd>Weights are applied to one hypothetical state increment. Whole-dollar results use largest remainders to reconcile to the scenario budget. The need-weighted rule uses Census poverty as an illustrative input.</dd>
      </dl></section></div>
    <section className="panel method-panel"><h2>Spending and outcomes</h2>
      <dl><dt>What is compared?</dt><dd>Grade 3 reading in the latest matched county year is the primary early literacy indicator. Other views are exploratory. Each reporting division contributes one point. The county view uses primary systems, including joint divisions. The statewide view adds independent systems and separately reporting towns. Missing, suppressed, invalid and unmatched records are excluded. CTE counts depend on system size.</dd>
      <dt>How are differences calculated?</dt><dd>Subtract Virginia’s operating dollars per pupil (statewide operating total divided by ADM) and published rate for the same year from each division’s values. Rate gaps use percentage points. The four groups use unrounded input differences. Exact ties on either benchmark count once and can reflect source rounding. Explore uses displayed precision. Both chart views use the same fit and tests. The statewide benchmark can differ from the equal-weight division average.</dd>
      <dt>How is the relationship measured?</dt><dd>Pair nominal operating spending per pupil with rates from the school year ending in the same fiscal year. College entry follows eligible graduates for 16 months. Pearson r divides centered cross-products by the geometric mean of the two centered sums of squares. The line is a least-squares fit. A negative association with absenteeism means higher spending coincides with lower absence rates.</dd>
      <dt>When is a result significant?</dt><dd>Test zero population correlation using two tails of Student’s t at r × √((n − 2)/(1 − r²)), with n − 2 degrees of freedom. Use raw p below 0.05 for the primary question. For exploration, Holm adjusts across all valid outcome, period and geography combinations including the primary test. Sort p-values ascending, multiply by the remaining test count and take the running maximum capped at one. Individual 95% intervals use tanh(atanh(r) ± 1.96/√(n − 3)).</dd>
      <dt>What could affect interpretation?</dt><dd>These data approach full coverage. Model-based tests assume independent divisions and approximate bivariate normality. Geography, outliers, small systems, poverty, regional costs, compensatory aid, missing results and rounded test scores without test denominators complicate inference. Annual spending cannot capture cumulative investment. Significance alone says little about practical importance.</dd></dl>
    </section>
    <section className="panel method-panel evidence"><h2>What funding comparisons can tell us</h2><p>Differences in funding and outcomes help identify places for closer review. Local fiscal capacity, enrollment and student need influence those differences. A credible estimate of funding’s effect requires a separate study of an actual policy change and enough follow-up.</p><div className="evidence-links"><a href="https://jlarc.virginia.gov/landing-2023-virginias-k-12-funding-formula.asp">Virginia funding formula study <Icon name="external" size={14}/></a><a href="https://www.nationalacademies.org/read/25389/chapter/2">Educational outcome measures <Icon name="external" size={14}/></a><a href="https://www.aeaweb.org/articles?id=10.1257/app.20220279">School spending evidence <Icon name="external" size={14}/></a></div></section>
    <section className="panel method-panel evidence"><details><summary><strong>Metric definitions</strong></summary><dl className="dictionary">{metricList.map(metric=><div key={metric.id}><dt>{metric.label}</dt><dd>{metric.definition}</dd></div>)}</dl></details></section>
  </div>
}
