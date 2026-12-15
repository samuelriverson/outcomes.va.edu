import { useMemo, useState } from 'react'
import { downloadCsv,Icon } from './controls'
import { formatValue,metrics,money,schoolYear,type Dataset } from './model'
import { analyses,outcomes,pLabel,type Pair,type sample } from './statistics'

type Series=ReturnType<typeof sample>
type Filters={scope?:string;outcome?:string;period?:string}
const scopes={county:'County-serving divisions',all:'All Virginia divisions'}
const description=(p:Pair)=>[p.name,...p.aliases].join(' · ')
const period=(s:Series)=>'FY '+s.year+' / '+schoolYear(s.year)
const fixed=(x:number)=>Math.abs(x)<.0005?'0.000':x.toFixed(3)

export default function Correlation({data,route,change,selected,share,live,methods}:{
  data:Dataset;route:Filters;change:(f:Filters)=>void;selected:(string|undefined)[]
  share:()=>void;live:string;methods:()=>void
}){
  const family=useMemo(()=>analyses(data),[data])
  const scope=route.scope==='all'?'all':'county'
  const choices=family.filter(s=>s.scope===scope)
  const years=choices.filter(s=>s.outcome===(route.outcome||'reading'))
  const s=years.find(s=>s.year===route.period)||years[0]||choices[0]
  if(!s)return <p role="status">No matched periods available.</p>
  const {outcome,year,fit,adjusted,points,excluded,total}=s
  const primary=s===family.find(t=>t.scope==='county'&&t.outcome==='reading')
  const significant=(primary?fit?.p??1:adjusted??1)<.05
  const label=metrics[outcome].label
  function choose(key:keyof Filters,value:string){
    const updated={scope,outcome,period:year,[key]:value}
    const options=family.filter(t=>t.scope===updated.scope&&t.outcome===updated.outcome)
    if(!options.some(t=>t.year===updated.period)) updated.period=options[0]?.year
    change(updated)
  }
  function csv(){
    downloadCsv('virginia-'+outcome+'-'+year+'-'+scope+'.csv',[
      ['Division ID','Reporting unit','Localities','Scope','Fiscal year','School year','Operating dollars per pupil',label+' (%)','Finance source','Outcome profile'],
      ...points.map(p=>[p.id,p.name,p.aliases.join(' | '),scopes[scope],year,schoolYear(year),p.x,p.y,data.sources.finance.url,data.divisions[p.id].url])
    ])
  }
  return <div className="analysis">
    <div className="page-intro explorer-intro"><div><p className="eyebrow"><span/> Spending &amp; outcomes</p>
      <h1>Is higher spending per pupil associated with better student outcomes?</h1></div>
      <button className="secondary share-button" onClick={share}><Icon name="link"/>{live==='Link copied.'?live:'Share view'}</button></div>
    <section className="panel findings" aria-live="polite">
      <p className="small-label">{primary?'Primary analysis':'Exploratory analysis'} · {period(s)} · {scopes[scope]}</p>
      <h2>{!fit?'Insufficient variation or too few divisions':significant?'Statistically significant linear association':'No statistically significant linear association detected'}</h2>
      {fit && <p>For {label.toLowerCase()}, the observed relationship with spending was {fit.r>0?'positive':fit.r<0?'negative':'flat'} across {fit.n} divisions. {primary?'The primary test uses the raw two-sided p-value.':'The decision uses the Holm-adjusted p-value across '+family.filter(t=>t.fit).length+' tests.'} The threshold is 0.05. {outcome==='attendance'?'Lower absenteeism is favorable. ':''}This analysis cannot establish cause and effect.</p>}
    </section>
    <div className="toolbar">
      <label className="select-field">Student outcome<select value={outcome} onChange={e=>choose('outcome',e.target.value)}>{outcomes.map(o=><option key={o} value={o} disabled={!choices.some(t=>t.outcome===o)}>{metrics[o].label}</option>)}</select></label>
      <label className="select-field">Matched period<select value={year} onChange={e=>choose('period',e.target.value)}>{choices.filter(t=>t.outcome===outcome).map(t=><option key={t.year} value={t.year}>{period(t)}</option>)}</select></label>
      <label className="select-field">Geography<select value={scope} onChange={e=>choose('scope',e.target.value)}><option value="county">{scopes.county}</option><option value="all">{scopes.all}</option></select></label>
      <div className="toolbar-spacer"/><button className="secondary" onClick={csv}><Icon name="download"/> CSV</button>
    </div>
    {outcome==='postsecondary'&&<p className="comparison-note">Spending matches the {schoolYear(year)} graduating cohort. Enrollment is observed over the next 16 months among eligible Standard, Advanced Studies and IB diploma graduates.</p>}
    <section className="panel">
      <div className="panel-heading"><div><p className="small-label">Operating spending per pupil · FY {year}</p><h2>{label} (%) · {schoolYear(year)}</h2></div></div>
      {fit && <dl className="stats">
        <div><dt>Pearson r</dt><dd>{fixed(fit.r)}</dd></div>
        <div><dt>95% CI · unadjusted</dt><dd>{fixed(fit.lo)} to {fixed(fit.hi)}</dd></div>
        <div><dt>Raw p</dt><dd>{pLabel(fit.p)}</dd></div>
        {!primary&&adjusted!==undefined&&<div><dt>Holm p</dt><dd>{pLabel(adjusted)}</dd></div>}
        <div><dt>Divisions included</dt><dd>{points.length} of {total}</dd></div>
      </dl>}
      <Plot key={scope+outcome+year} s={s} selected={selected}/>
      <div className="coverage">{points.length} of {total} reporting units included. {Object.entries(excluded).map(([reason,n])=>n+' '+reason).join(' · ')}
        <p>Each division counts once. Shared systems include city and county students together. Separate town divisions appear only under All Virginia divisions. The county view cannot isolate county residents.</p>
        <p>These divisions cover most or all of the target population. Inference relies on a statistical model. Shared regional conditions, unusual spending, student needs and targeted aid may influence the pattern. A non-significant result does not rule out a relationship.</p>
        <button className="secondary" onClick={methods}>Data &amp; methods <Icon name="arrow"/></button>
      </div>
    </section>
  </div>
}

function Plot({s,selected}:{s:Series;selected:(string|undefined)[]}){
  const {points,fit,outcome,year}=s
  const [picked,pick]=useState('')
  const [hover,setHover]=useState('')
  const [focusId,setFocusId]=useState(points[0]?.id)
  const current=points.find(p=>p.id===(hover||picked))
  const minX=Math.floor(Math.min(...points.map(p=>p.x))/5000)*5000
  const maxX=Math.max(minX+5000,Math.ceil(Math.max(...points.map(p=>p.x))/5000)*5000)
  const minY=Math.max(0,Math.floor(Math.min(...points.map(p=>p.y))/10)*10-10)
  const maxY=Math.min(100,Math.ceil(Math.max(...points.map(p=>p.y))/10)*10+10)
  const x=(v:number)=>65+(v-minX)/(maxX-minX)*690
  const y=(v:number)=>304-(v-minY)/(maxY-minY)*284
  const ends=[Math.min(...points.map(p=>p.x)),Math.max(...points.map(p=>p.x))]
  const profile=(p:Pair)=>'?a='+p.place.id+(p.override?'&da='+p.override:'')+'&metric='+outcome+'&year='+year
  const info=(p:Pair)=>description(p)+' · '+period(s)+' · '+money.format(p.x)+' per pupil · '+formatValue(outcome,p.y)
  return <>
    <div className="plot-layout">
      <div>
        <svg className="scatter" viewBox="-35 -5 855 365" role="group" aria-label={'Spending versus '+metrics[outcome].label+'. Use arrow keys to move between divisions. Full table follows.'}>
          {Array.from({length:5},(_,i)=>{
            const v=minY+i*(maxY-minY)/4
            const u=minX+i*(maxX-minX)/4
            return <g key={i} stroke="#dce3d8"><path d={'M65 '+y(v)+'H755M'+x(u)+' 20V304'}/>
              <text x="55" y={y(v)+5} textAnchor="end" stroke="none">{v}%</text>
              <text x={x(u)} y="335" textAnchor="middle" stroke="none">{money.format(u)}</text></g>
          })}
          {fit&&<path d={ends.map((v,i)=>(i?'L':'M')+x(v)+' '+y(fit.my+fit.slope*(v-fit.mx))).join(' ')} stroke="#a44d24" strokeWidth="2.5"/>}
          {points.map(p=><circle key={p.id} cx={x(p.x)} cy={y(p.y)} r={selected.includes(p.id)?8:5.5}
            className={selected.includes(p.id)?'marked':''} role="button" tabIndex={focusId===p.id?0:-1} aria-label={info(p)}
            onPointerEnter={()=>setHover(p.id)} onPointerLeave={()=>setHover('')}
            onFocus={()=>{setHover(p.id);setFocusId(p.id)}} onBlur={()=>setHover('')} onClick={()=>pick(p.id)}
            onKeyDown={e=>{
              if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(p.id)}
              const step=['ArrowRight','ArrowDown'].includes(e.key)?1:['ArrowLeft','ArrowUp'].includes(e.key)?-1:0
              if(step){
                e.preventDefault()
                const i=(points.indexOf(p)+step+points.length)%points.length
                e.currentTarget.ownerSVGElement?.querySelectorAll<SVGCircleElement>('circle[role=button]')[i]?.focus()
              }
            }}/>)}
          {current&&<circle cx={x(current.x)} cy={y(current.y)} r="10" fill="none" stroke="#132f30" strokeWidth="3" pointerEvents="none"/>}
        </svg>
        <p className="axis-title">Operating spending per pupil (USD)</p>
      </div>
      <aside>
        <p className="key">● Division {fit&&<b> ━ Linear fit</b>} {points.some(p=>selected.includes(p.id))&&' ◉ Explore selection'}</p>
        <label className="select-field">Find a reporting unit<select value={picked} onChange={e=>{pick(e.target.value);setHover('')}}><option value="">Select a division</option>{points.map(p=><option key={p.id} value={p.id}>{description(p)}</option>)}</select></label>
        {current?<div className="point-info"><strong>{current.name}</strong><p>{current.aliases.join(' · ')}</p><p>{period(s)}</p><h3>{money.format(current.x)} per pupil</h3><p>{metrics[outcome].label} · {formatValue(outcome,current.y)}</p><a href={profile(current)}>Open in Explore →</a></div>:<p>Hover over a dot or select a division to inspect its spending and outcome. Click a dot to keep its details here.</p>}
      </aside>
    </div>
    <details className="pairs"><summary>View all {points.length} matched divisions</summary>
      <table><caption>{metrics[outcome].label} · {period(s)}</caption><thead><tr><th>Division</th><th>Per pupil</th><th>Rate</th></tr></thead><tbody>
      {points.map(p=><tr key={p.id}><th scope="row"><a href={profile(p)}>{description(p)}</a></th><td>{money.format(p.x)}</td><td>{formatValue(outcome,p.y)}</td></tr>)}
      </tbody></table></details>
  </>
}
