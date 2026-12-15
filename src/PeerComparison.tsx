import {useMemo,useState} from 'react'
import {ComboBox,Input,Label,Button,Popover,ListBox,ListBoxItem} from 'react-aria-components'
import {investigate,checks,cutoff} from './investigation'
import {Icon} from './controls'
import {formatValue,metrics,number,statusText,type Dataset,type Observation} from './model'
import {coverage,describe,measures,observation,rules,summarize,type DivisionContext,type Measure} from './peers'

function Picker({units,target,choose}:{units:DivisionContext[];target:DivisionContext;choose:(id:string)=>void}){
  const [query,setQuery]=useState(target.name)
  const matches=units.filter(u=>query===target.name||[u.name,u.id].join(' ').toLowerCase().includes(query.toLowerCase().trim()))
  return <ComboBox className="picker-wrap" items={matches} inputValue={query} selectedKey={target.id}
    onInputChange={setQuery} onSelectionChange={id=>{if(id!==null)choose(String(id))}}>
    <Label>School division</Label>
    <div className="picker-field"><Icon name="search"/><Input placeholder="Search by division or ID" onFocus={e=>e.target.select()}/>
      <Button className="icon-button" aria-label="Show divisions"><Icon name="chevron"/></Button></div>
    <Popover className="picker-popover"><ListBox className="picker-list" renderEmptyState={()=> <span className="picker-empty">No matching divisions</span>}>
      {(u:DivisionContext)=><ListBoxItem className="picker-option" id={u.id} textValue={u.name}>{u.name}<small>{u.id}</small></ListBoxItem>}
    </ListBox></Popover>
  </ComboBox>
}

export function PeerRules(){
  return <p>Use the same NCES locale, between ½ and {rules.ratio} times the selected ADM, and poverty within {rules.poverty} percentage points. Keep the closest {rules.max}, with at least {rules.min} required. Spending and outcomes play no part in selection.</p>
}

function value(key:Measure,o:Observation){
  return o.value===undefined?statusText[o.status||'unavailable']:formatValue(key,o.value)
}
function poverty(u:DivisionContext){
  return u.poverty===undefined?'Unavailable':number.format(u.poverty)+'%'
}

function Investigation({data,target,peers}:{data:Dataset;target:DivisionContext;peers:DivisionContext[]}){
  const r=investigate(data,target.id,peers.map(p=>p.id))
  const rate=(v?:number)=>v===undefined?'—':formatValue('attendance',v)
  const elevated=r.finding==='elevated'
  const title=elevated?'Elevated chronic absenteeism':r.finding==='none'?'No gap met the review rule':'Not enough comparable data'
  const why=r.finding==='insufficient'?
    (r.rate===undefined?'The division rate was unavailable.':'At least '+rules.min+' peer reports are required.'):
    elevated?'The rate was at least '+cutoff+' percentage points above the peer median and exceeded the peer 75th percentile.':
    r.gap!<=0?'The division rate was at or below the peer median.':
    r.gap!<cutoff?'The gap fell below the '+cutoff+' percentage point cutoff.':
    'The rate did not exceed the peer 75th percentile.'
  return <section className="panel investigation" aria-labelledby="investigation-title">
    <header><h2 id="investigation-title">Where to investigate</h2><span>Chronic absenteeism · 2024–25</span></header>
    <div className="review-grid" aria-live="polite">
      <div><h3>Finding</h3><strong>{title}</strong>
        <p>{r.trend==='unassessed'?'Trend not assessed.':r.trend==='persistent'?
          'Persistent across 2023–24 and 2024–25 with the same '+r.overlap+' peers.':
          'No two-year flag with the same '+r.overlap+' peers (2023–24 and 2024–25).'}</p>
      </div>
      <div><h3>Why this surfaced</h3>
        {r.total?<p>{r.count} of {r.total} named peers reported.</p>:<p>No qualifying peer group.</p>}
        <p>{why}</p>
      </div>
      <div><h3>First check</h3><p>{elevated?checks.attendance.elevated:'No check suggested.'}</p></div>
    </div>
    <dl>
      <div><dt>Division rate</dt><dd>{rate(r.rate)}</dd></div>
      <div><dt>Peer median</dt><dd>{rate(r.median)}</dd></div>
      <div><dt>Middle 50% of peers</dt><dd>{r.q1===undefined?'—':rate(r.q1)+' – '+rate(r.q3)}</dd></div>
      <div><dt>Gap in percentage points</dt><dd>{r.gap===undefined?'—':(r.gap>0?'+':'')+number.format(r.gap)}</dd></div>
    </dl>
    <footer><a href={data.divisions[target.id].url}>VDOE division profile</a> · <a href="#roster">Peer sources</a> · <a href="https://www.doe.virginia.gov/programs-services/student-services/attendance-school-engagement">Attendance definition</a></footer>
  </section>
}

export function PeerComparison({data,id,choose,share,live}:{data:Dataset;id?:string;choose:(id:string)=>void;share:()=>void;live:string}){
  const {units,groups,matched}=useMemo(()=>coverage(data),[data])
  const group=groups.find(g=>g.target.id===id)??groups[0]
  const {target,peers,qualified,reason}=group
  const results=measures.map(key=>{
    const selected=observation(data,target.id,key)
    const observations=peers.map(p=>observation(data,p.id,key))
    return {key,selected,state:observation(data,'VA',key),observations,...summarize(selected,observations)}
  })
  return <div className="peer-page">
    <div className="page-intro explorer-intro"><div><p className="eyebrow"><span/> Virginia school divisions</p>
      <h1>Peer Comparison</h1><p>How does this division compare with similar Virginia divisions, and which gaps are worth looking into?</p></div>
      <button className="secondary share-button" onClick={share}><Icon name="link"/>{live==='Link copied.'?live:'Share view'}</button></div>
    <div className="peer-controls panel">
      <Picker key={target.id} units={units} target={target} choose={choose}/>
      <div><small>NCES locale · 2024–25</small><strong>{target.locale||'Unavailable'}</strong></div>
      <div><small>Year-end ADM · FY 2025</small><strong>{target.adm?number.format(target.adm):'Unavailable'}</strong></div>
      <div><small>School-age poverty estimate, 2024</small><strong>{poverty(target)}</strong></div>
    </div>
    <Investigation data={data} target={target} peers={peers}/>
    <section className="panel peer-summary">
      <div className="panel-heading" aria-live="polite">
        <div><p className="small-label">Division {target.id}</p><h2>{target.name}</h2></div>
        <a href="#roster">{peers.length?peers.length+' peers':'No peer group'} · Why these peers?</a>
      </div>
      {!Object.keys(data.locales??{}).length?
        <p className="peer-warning" role="status">Peer matching data could not be refreshed. Division and Virginia figures are still available. <button className="secondary" onClick={()=>location.reload()}>Retry</button></p>:
        reason&&<p className="peer-warning" role="status">{reason} Virginia figures remain available for reference.</p>}
      <table className="peer-table"><caption className="sr-only">Selected division, peer medians and official Virginia figures</caption>
        <thead><tr><th scope="col">Measure</th><th scope="col">Division</th><th scope="col">Peer median</th><th scope="col">Virginia</th><th scope="col">Gap from peers</th></tr></thead>
        <tbody>{results.map(({key,selected,state,median,gap,count})=><tr key={key}>
          <th scope="row">{metrics[key].label}<small>{key==='spending'?'FY 2025 · annual': '2024–25 · all students'}</small></th>
          <td data-label="Division">{value(key,selected)}</td>
          <td data-label="Peer median">{median===undefined?'—':formatValue(key,median)}
            {!!peers.length&&<small>{count} of {peers.length} peers reporting</small>}</td>
          <td data-label="Virginia">{value(key,state)}</td>
          <td className="peer-gap">{gap!==undefined?describe(key,gap):reason?'No peer group':median===undefined?'Fewer than five reporting':'Division result unavailable'}</td>
        </tr>)}</tbody>
      </table>
      <p className="peer-note">Lower chronic absenteeism is favorable. Higher spending alone is neither good nor bad. Gaps highlight questions to investigate and cannot establish what caused a difference. Gaps use values before display rounding.</p>
    </section>
    <section className="panel peer-roster" id="roster">
      <h2>Why these peers?</h2>
      <p><strong>{qualified} qualifying divisions · {peers.length} selected</strong></p>
      <PeerRules/>
      <p>Rank by |log₂(peer ADM ÷ selected ADM)| + |poverty gap in percentage points| ÷ {rules.poverty}. Lower scores are closer. Division ID breaks ties. These are project rules. {matched} of {units.length} divisions have a group.</p>
      {!!peers.length&&<div className="peer-scroll" tabIndex={0} role="region" aria-label="Reporting divisions in order of similarity">
        <table><caption className="sr-only">Peer context and reported values</caption><thead><tr><th scope="col">Peer division</th><th scope="col">Locale<br/>2024–25</th><th scope="col">ADM<br/>FY 2025</th><th scope="col">Poverty<br/>2024</th>{results.map(({key})=><th scope="col" key={key}>{metrics[key].label}<br/>{key==='spending'?'FY 2025':'2024–25'}</th>)}</tr></thead>
          <tbody>{peers.map((p,i)=><tr key={p.id}><th scope="row"><a href={data.divisions[p.id].url}>{p.name}</a></th><td>{p.locale}</td><td>{number.format(p.adm!)}</td><td>{poverty(p)}</td>{results.map(({key,observations})=><td key={key}>{value(key,observations[i])}</td>)}</tr>)}</tbody>
        </table></div>}
      <p>ADM means average daily membership. Poverty covers resident children ages 5–17 and differs from enrolled student disadvantage. The same roster applies to each metric. A median gives each reporting division equal weight and requires {rules.min} valid values. Virginia uses official statewide figures.</p>
      <p><a href={data.sources.finance.url}>VDOE Table 15</a> · <a href={data.divisions[target.id].url}>Division profile</a> · <a href={data.divisions.VA.url}>Virginia profile</a> · <a href={data.sources.saipe.url}>Census SAIPE</a>{data.sources.edge?.url&&<> · <a href={data.sources.edge.url}>NCES EDGE (ZIP)</a></>}</p>
    </section>
  </div>
}
