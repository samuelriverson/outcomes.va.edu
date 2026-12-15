import {useState} from 'react'
import {config,generateInvestigationSummary,type Outcome,type Result} from './investigation'
import {formatValue,number,type Dataset} from './model'
import {describe,observation,summarize,type DivisionContext} from './peers'

const rate=(value?:number)=>value===undefined?'—':number.format(value)+'%'
function signed(value?:number){
  if(value===undefined)return '—'
  const magnitude=Math.abs(value)
  const amount=magnitude>0&&magnitude<.05?magnitude.toPrecision(2):number.format(magnitude)
  return (value<0?'−':value>0?'+':'')+amount+' pp'
}

function Finding({r}:{r:Result}){
  const rule=config[r.metric]
  const high=rule.direction===1
  return <div aria-live="polite" className="finding">
    <div className="finding-title"><h3>{rule.label}</h3><span>{r.trend}</span></div>
    <div className="review-grid">
      <div><h3>Finding</h3>
        <strong>{number.format(r.shortfall!)} percentage points {high?'above':'below'} the peer median</strong>
        <p>{r.trend==='Trend not assessed'?'Comparable two-year evidence was insufficient.':
          'The gap met the rule '+(r.trend==='Persistent gap'?'in both years':'only in 2024–25')+' using the same '+r.overlap+' peers. The 2023–24 division rate was '+rate(r.previous)+'.'}</p>
      </div>
      <div><h3>Why this surfaced</h3>
        <p>{r.count} of {r.total} peers reported. The division rate of {rate(r.rate)} was {high?'above the 75th':'below the 25th'} percentile ({rate(high?r.q3:r.q1)}), with an adverse gap of at least {rule.cutoff} percentage points.</p>
      </div>
      <div><h3>First check</h3><p>{rule.check}</p></div>
    </div>
    <dl>
      <div><dt>Division rate</dt><dd>{rate(r.rate)}</dd></div>
      <div><dt>Peer median</dt><dd>{rate(r.median)}</dd></div>
      <div><dt>Middle 50% of peers</dt><dd>{rate(r.q1)} – {rate(r.q3)}</dd></div>
      <div><dt>Gap vs. peers</dt><dd>{signed(r.gap)}</dd></div>
    </dl>
  </div>
}

export default function Investigation({data,target,peers}:{data:Dataset;target:DivisionContext;peers:DivisionContext[]}){
  const [selected,setSelected]=useState<Outcome>()
  const {ranked,primary,assessed,results}=generateInvestigationSummary(data,target.id,peers.map(p=>p.id))
  const active=ranked.find(r=>r.metric===selected)??primary
  const spending=(id:string)=>observation(data,id,'spending')
  const local=spending(target.id)
  const {median,gap}=summarize(local,peers.map(p=>spending(p.id)))
  const dollars=(v?:number)=>v===undefined?'—':formatValue('spending',v)
  const rows=[...ranked,...results.filter(r=>!r.qualifies)]
  return <section className="panel investigation" aria-labelledby="investigation-title">
    <header><h2 id="investigation-title">Where to investigate</h2><span>{target.name} · 2024–25</span></header>
    {active?<Finding r={active}/>:<div className="empty-review" role="status">
      <h3>{assessed?'No priority performance gaps identified':'Insufficient comparable data'}</h3>
      <p>{assessed?'None of the evaluated educational outcomes met the current investigation criteria relative to comparable divisions.':
        'This division lacks enough comparable results for a reliable investigation finding.'}</p>
    </div>}
    <div className="screening">
      <div className="screening-head"><h3>All outcomes reviewed</h3><span>{assessed} of {results.length} evaluated</span></div>
      <p>{ranked.length>1?'Select a flagged outcome to see its first check. ':''}Gaps show division minus peer median in percentage points (pp). Lower absenteeism is favorable.</p>
      {assessed<results.length&&<p>Rows marked insufficient lack a valid division rate or five reporting peers.</p>}
      <table aria-label="Outcome screening">
        <thead><tr><th scope="col">Outcome</th><th scope="col">Gap vs. peers</th><th scope="col">Review status</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.metric} className={active===r?'review-selected':''}>
          <th scope="row">{r.qualifies?<button type="button" aria-pressed={active===r} onClick={()=>setSelected(r.metric)}>{config[r.metric].label}</button>:config[r.metric].label}</th>
          <td>{signed(r.gap)}</td>
          <td>{r===primary?'Priority finding':r.qualifies?'Review':r.gap===undefined?'Insufficient data':'No flag'}</td>
        </tr>)}</tbody>
      </table>
      <h3>Funding context · FY 2025</h3>
      <p>{gap===undefined?'Annual per-pupil spending has no comparable peer median.':'Annual operating spending was '+describe('spending',gap).replace('Equal to','equal to')+'.'} Spending does not determine priority or explain the cause of a gap.</p>
      <dl>
        <div><dt>Division</dt><dd>{dollars(local.value)}</dd></div>
        <div><dt>Peer median</dt><dd>{dollars(median)}</dd></div>
        <div><dt>Gap per pupil</dt><dd>{gap===undefined?'—':(gap>0?'+':gap<0?'−':'')+dollars(Math.abs(gap))}</dd></div>
        <div><dt>Virginia</dt><dd>{dollars(spending('VA').value)}</dd></div>
      </dl>
    </div>
    <footer><a href={data.divisions[target.id].url}>VDOE division profile</a> · <a href="#roster">Peer sources</a> · <a href={data.sources.finance.url}>VDOE Table 15</a></footer>
  </section>
}
