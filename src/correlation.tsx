import { useMemo, useState } from 'react'
import { downloadCsv,Icon } from './controls'
import { formatValue,metrics,money,schoolYear,type Dataset } from './model'
import { axis,benchmark,fitted,gap,groups,type Row } from './benchmarks'
import { analyses,outcomes,pLabel,type Pair,type sample } from './statistics'

type Series=ReturnType<typeof sample>
type Filters={mode?:string;scope?:string;outcome?:string;period?:string}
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
  const comparison=benchmark(data,s)
  const {origin,rows}=comparison
  const delta=!!origin&&route.mode!=='actual'
  const primary=s===family.find(t=>t.scope==='county'&&t.outcome==='reading')
  const significant=(primary?fit?.p??1:adjusted??1)<.05
  const label=metrics[outcome].label
  function choose(key:keyof Filters,value:string){
    const updated={scope,outcome,period:year,[key]:value}
    const options=family.filter(t=>t.scope===updated.scope&&t.outcome===updated.outcome)
    if(!options.some(t=>t.year===updated.period)) updated.period=options[0]?.year
    change(updated)
  }
  async function csv(){
    const manifest=await fetch(import.meta.env.BASE_URL+'data/manifest.json').then(r=>r.json()).catch(()=>null)
    const source=manifest?.assets?.find((a:{cacheFile:string})=>a.cacheFile==='finance-'+year+'.pdf')?.url
      || 'https://www.doe.virginia.gov/data-policy-funding/data-reports/statistics-reports/superintendent-s-annual-report'
    downloadCsv('virginia-'+outcome+'-'+year+'-'+scope+'.csv',[
      ['Division ID','Reporting unit','Localities','Scope','Fiscal year','School year','Outcome ID','Outcome','Operating dollars per pupil','Virginia dollars per pupil','Difference ($ per pupil)','Rate (%)','Virginia rate (%)','Difference (percentage points)','Spending / rate vs Virginia','Finance source','Outcome profile','Virginia profile'],
      ...rows.map(p=>[p.id,p.name,p.aliases.join(' | '),scopes[scope],year,schoolYear(year),outcome,label,p.x,origin?.x,p.dx,p.y,origin?.y,p.dy,p.category,source,data.divisions[p.id].url,data.divisions.VA?.url])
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
      <div className="panel-heading benchmark-heading">
        <div><p className="small-label">FY {year} · {schoolYear(year)}</p><h2>{label}{delta?' vs. Virginia (percentage points)':' (%)'}</h2></div>
        <div className="mode-switch" role="group" aria-label="Chart values">
          <button disabled={!origin} aria-pressed={delta} onClick={()=>change({mode:'delta'})}>Difference from Virginia</button>
          <button aria-pressed={!delta} onClick={()=>change({mode:'actual'})}>Actual values</button>
        </div>
      </div>
      {origin?<div className="benchmark-line"><strong>Virginia</strong> · {money.format(origin.x)} per pupil · {formatValue(outcome,origin.y)} {label.toLowerCase()}
        <p>Subtracting the statewide values shifts the origin and leaves the correlation and significance unchanged. {outcome==='attendance'&&'Lower absenteeism is favorable.'}</p></div>
        :<p role="status" className="benchmark-line">A statewide benchmark is unavailable for this period. Only actual values are shown.</p>}
      {fit && <dl className="stats">
        <div><dt>Pearson r</dt><dd>{fixed(fit.r)}</dd></div>
        <div><dt>95% CI · unadjusted</dt><dd>{fixed(fit.lo)} to {fixed(fit.hi)}</dd></div>
        <div><dt>Raw p</dt><dd>{pLabel(fit.p)}</dd></div>
        {!primary&&adjusted!==undefined&&<div><dt>Holm p</dt><dd>{pLabel(adjusted)}</dd></div>}
        <div><dt>Divisions included</dt><dd>{points.length} of {total}</dd></div>
      </dl>}
      <Plot key={scope+outcome+year} s={s} selected={selected} comparison={comparison} delta={delta}/>
      <div className="coverage">{points.length} of {total} reporting units included. {Object.entries(excluded).map(([reason,n])=>n+' '+reason).join(' · ')}
        <p>Each division counts once. Shared systems include city and county students together. Separate town divisions appear only under All Virginia divisions. The county view cannot isolate county residents.</p>
        <p>These divisions cover most or all of the target population. Inference relies on a statistical model. Shared regional conditions, unusual spending, student needs and targeted aid may influence the pattern. A non-significant result does not rule out a relationship.</p>
        <button className="secondary" onClick={methods}>Data &amp; methods <Icon name="arrow"/></button>
      </div>
    </section>
  </div>
}

function Plot({s,selected,comparison,delta}:{s:Series;comparison:ReturnType<typeof benchmark>;delta:boolean;selected:(string|undefined)[]}){
  const {fit,outcome,year}=s
  const {rows:points,origin,counts}=comparison
  const [picked,pick]=useState('')
  const [hover,setHover]=useState('')
  const [focusId,setFocusId]=useState(points[0]?.id)
  const current=points.find(p=>p.id===(hover||picked))
  const offset=delta&&origin?origin:{x:0,y:0}
  const xs=points.map(p=>p.x)
  const ends=[Math.min(...xs),Math.max(...xs)].map(v=>v-offset.x)
  const ys=points.map(p=>p.y)
  if(fit)ys.push(...ends.map(v=>fitted(fit,v,offset)+offset.y))
  const {ticks:xt,at:x}=axis(xs,origin?.x??xs[0],offset.x,80,750,5000)
  const {ticks:yt,at:y}=axis(ys,origin?.y??ys[0],offset.y,304,20,10)
  const px=(p:Row)=>x(delta?p.dx!:p.x)
  const py=(p:Row)=>y(delta?p.dy!:p.y)
  const profile=(p:Pair)=>'?a='+p.place.id+(p.override?'&da='+p.override:'')+'&metric='+outcome+'&year='+year
  const info=(p:Row)=>description(p)+' · '+period(s)+' · '+money.format(p.x)+' per pupil · '+formatValue(outcome,p.y)
    +(origin?' · Virginia '+money.format(origin.x)+' and '+formatValue(outcome,origin.y)+' · gaps '+gap(p.dx!,true)+' and '+gap(p.dy!).replace(' pp',' percentage points'):'')
  return <>
    <div className="plot-layout">
      <div>
        <svg className="scatter" viewBox="-35 -5 855 365" role="group" aria-label={'Spending versus '+metrics[outcome].label+'. Use arrow keys to move between divisions. Full table follows.'}>
          {yt.map(v=><g key={'y'+v}><path stroke="#dce3d8" d={'M80 '+y(v)+'H750'}/>
            <text x="68" y={y(v)+6} textAnchor="end">{delta?gap(v).replace(' pp',''):v+'%'}</text></g>)}
          {xt.map(v=><g key={'x'+v}><path stroke="#dce3d8" d={'M'+x(v)+' 20V304'}/>
            <text x={x(v)} y="337" textAnchor="middle">{delta?gap(v,true):money.format(v)}</text></g>)}
          {delta&&<g className="state-origin" pointerEvents="none">
            <path d={'M80 '+y(0)+'H750M'+x(0)+' 20V304'} stroke="#365850" strokeWidth="2" strokeDasharray="7 4"/>
            <rect x={x(0)-5} y={y(0)-5} width="10" height="10" fill="#fffef8" stroke="#173e3b" strokeWidth="2"><title>Virginia benchmark</title></rect>
          </g>}
          {fit&&<path d={ends.map((v,i)=>(i?'L':'M')+x(v)+' '+y(fitted(fit,v,offset))).join(' ')} stroke="#a44d24" strokeWidth="2.5"/>}
          {points.map(p=><circle key={p.id} cx={px(p)} cy={py(p)} r={selected.includes(p.id)?8:5.5}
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
          {current&&<circle cx={px(current)} cy={py(current)} r="10" fill="none" stroke="#132f30" strokeWidth="3" pointerEvents="none"/>}
        </svg>
        <p className="axis-title">{delta?'Spending per pupil vs. Virginia ($)':'Operating spending per pupil (USD)'}</p>
      </div>
      <aside>
        <p className="key">● Division {delta&&' □ Virginia'} {fit&&<b> ━ Linear fit</b>} {points.some(p=>selected.includes(p.id))&&' ◉ Explore selection'}</p>
        <label className="select-field">Find a reporting unit<select value={picked} onChange={e=>{pick(e.target.value);setHover('')}}><option value="">Select a division</option>{points.map(p=><option key={p.id} value={p.id}>{description(p)}</option>)}</select></label>
        {current?<div className="point-info"><strong>{current.name}</strong><p>{current.aliases.join(' · ')}</p><p>{period(s)}</p>
          <p>{money.format(current.x)} per pupil {origin&&<b>({gap(current.dx!,true)})</b>}</p>
          <p>{metrics[outcome].label} · {formatValue(outcome,current.y)} {origin&&<b>({gap(current.dy!)})</b>}</p>
          {origin&&<p>Virginia · {money.format(origin.x)} per pupil · {formatValue(outcome,origin.y)}</p>}
          <a href={profile(current)}>Open in Explore →</a></div>:<p>Hover over a dot or select a division to inspect its spending and outcome. Click a dot to keep its details here.</p>}
      </aside>
    </div>
    {delta&&<div className="quadrants">
      <table><caption>Divisions by position relative to Virginia</caption>
        <thead><tr><th scope="col">Outcome rate</th><th scope="col">Lower spending</th><th scope="col">Higher spending</th></tr></thead>
        <tbody>{[1,0].map(i=><tr key={i}><th scope="row">{i?'Above':'Below'} Virginia</th><td>{counts[groups[i]]}</td><td>{counts[groups[i+2]]}</td></tr>)}</tbody>
      </table>
      <p>On either benchmark: <strong>{counts[groups[4]]}</strong> of {points.length}. Ties count once and may reflect rounding in published rates. Gaps use unrounded inputs. pp = percentage points.</p>
    </div>}
    <details className="pairs"><summary>View all {points.length} matched divisions</summary>
      <table><caption>{metrics[outcome].label} · {period(s)}</caption><thead><tr><th>Division</th><th>Per pupil{origin&&" (gap)"}</th><th>Rate{origin&&" (gap)"}</th></tr></thead><tbody>
      {points.map(p=><tr key={p.id}><th scope="row"><a href={profile(p)}>{description(p)}</a></th><td>{money.format(p.x)}{origin&&<small> ({gap(p.dx!,true)})</small>}</td><td>{formatValue(outcome,p.y)}{origin&&<small> ({gap(p.dy!)})</small>}</td></tr>)}
      </tbody></table></details>
  </>
}
