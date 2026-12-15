import React, { useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/ibm-plex-sans'
import './style.css'
import { Icon, PlacePicker } from './controls'
import { StateMap, type Boundary } from './map'
import { ENABLE_SCENARIOS } from './features'
import { Figure, DetailTable, Methods, Scenario, Snapshot, Trends } from './panels'
import { formatValue, getRecord, isFinance, labelYear, metricList, metrics, money, number, schoolYear, statusText, yearsFor, type Dataset, type MetricId, type Place } from './model'

import {PeerComparison} from './PeerComparison'

type View = 'peers' | 'explore' | 'scenarios' | 'methods'
type Route = {division?:string;view:View; a?:string; b?:string; da?:string; db?:string; metric:MetricId; year:string}
const assets = import.meta.env.BASE_URL + 'data/'
const nav = ([
  {key:'explore',label:'Explore',icon:'map'},
  {key:'peers',label:'Peer Comparison',icon:'compare'},
  {key:'scenarios',label:'Scenarios',icon:'sliders'},
  {key:'methods',label:'Data & methods',icon:'book'}
] as const).filter(item=>ENABLE_SCENARIOS || item.key!=='scenarios')

function routeFromUrl(data: Dataset): Route {
  const query = new URLSearchParams(location.search)
  const legacy=query.get('view')==='correlation'
  if(legacy)query.set('view','peers')
  const find = (key: string) => data.places.find(place => place.id === query.get(key))
  const a = find('a'), b = find('b')
  const rawMetric=query.get('metric') || ''
  const metric = Object.hasOwn(metrics,rawMetric) ? rawMetric as MetricId : 'spending'
  const years=yearsFor(data,metric)
  const view = nav.find(item=>item.key===query.get('view'))?.key || 'explore'
  const validDivision=(place:Place|undefined,key:string) => place?.additional?.find(id=>id===query.get(key))
  const division=[query.get('division'),query.get('a')].find(id=>id&&/^\d{3}$/.test(id)&&data.funding['2025'][id]&&data.divisions[id])||undefined
  return {view,division,a:a?.id,b:a && a.id!==b?.id?b?.id:undefined,da:validDivision(a,'da'),db:validDivision(b,'db'),metric,year:years.find(y=>y===query.get('year')) || years[0] || '2025'}
}

function Header({view, onNavigate}: {view:View;onNavigate:(view:View)=>void}) {
  return <header className="site-header"><div className="header-inner">
    <button className="brand" type="button" onClick={()=>onNavigate('explore')} aria-label="Virginia Education Data, explore">
      <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 34 34" width="29" height="29" fill="none"><path d="M7 23.5V15l6-5 5.5 3.5L27 7v16.5" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M7 26.5h20M13 13v10.5m5.5-7v7" stroke="currentColor" strokeWidth="1.8"/><circle cx="27" cy="7" r="2.5" fill="currentColor"/></svg></span>
      <span><strong>Virginia Education Data</strong><small>Public K–12 dashboard</small></span>
    </button>
    <nav aria-label="Main navigation">{nav.map(item=><button key={item.key} type="button" onClick={()=>onNavigate(item.key)} aria-current={view===item.key?'page':undefined}><Icon name={item.icon} size={16}/>{item.label}</button>)}</nav>
  </div></header>
}

function App({data,geography}: {data:Dataset;geography:Boundary}) {
  const [route,setRoute] = useState(()=>routeFromUrl(data))
  const [picking,setPicking] = useState(false)
  const [live,setLive] = useState('')
  const a = data.places.find(place=>place.id===route.a)
  const b = data.places.find(place=>place.id===route.b)
  const financeBaseline=Object.keys(data.funding).sort().at(-1) || '2025'
  const yearOptions = yearsFor(data,route.metric)
  const period = (id:MetricId) => {
    if (id === route.metric) return route.year
    if (isFinance(id)) return data.funding[route.year] ? route.year : financeBaseline
    if (id==='postsecondary'||id==='poverty'||id==='lci') {
      const available=yearsFor(data,id)
      return available.includes(route.year) ? route.year : available.find(y=>Number(y)<=Number(route.year)) || available[0] || route.year
    }
    return route.year
  }
  const mapData=useMemo(()=>Object.fromEntries(data.places.map(place=>[place.id,getRecord(data,place,route.metric,route.year,place.id===route.a?route.da:place.id===route.b?route.db:undefined)])),[data,route.a,route.b,route.da,route.db,route.metric,route.year])
  const scaleValues=useMemo(()=>Object.fromEntries(yearsFor(data,route.metric).flatMap(year=>data.places.map(place=>[`${year}-${place.id}`,getRecord(data,place,route.metric,year)]))),[data,route.metric])

  useEffect(()=>{
    const url=new URL(location.href)
    if(url.searchParams.get('view')==='correlation')url.searchParams.set('view','peers')
    if(!ENABLE_SCENARIOS && url.searchParams.get('view')==='scenarios')url.searchParams.delete('view')
    for(const key of ['outcome','scope','period','mode'])url.searchParams.delete(key)
    if(route.division)url.searchParams.set('division',route.division)
    else url.searchParams.delete('division')
    if(url.href!==location.href)history.replaceState(null,'',url)
  },[route])
  useEffect(()=>{
    const restore=()=>{setRoute(routeFromUrl(data));setPicking(false);setLive('Saved view restored.')}
    window.addEventListener('popstate',restore)
    return ()=>window.removeEventListener('popstate',restore)
  },[data])

  function change(update:Partial<Route>) {
    const next={...route,...update}
    const url=new URL(location.href)
    for (const key of ['a','b','da','db','metric','year','view','division'] as const) {
      const value=next[key]
      if (value && !(key==='view'&&value==='explore') && !(key==='metric'&&value==='spending') && !(key==='year'&&value===financeBaseline&&next.metric==='spending')) url.searchParams.set(key,value)
      else url.searchParams.delete(key)
    }
    if (url.href !== location.href) history.pushState(null,'',url)
    setRoute(next)
  }

  function navigate(view:View) {
    change({view,division:view==='peers'&&route.view==='explore'&&a?route.da||a.division:route.division})
    setPicking(false)
    window.scrollTo(0,0)
  }

  function choose(id:string, slot:'a'|'b') {
    if ((slot==='a' && id===route.b) || (slot==='b' && id===route.a)) {
      setLive('Choose a different locality for the comparison.'); return
    }
    change(slot==='a'?{a:id,da:undefined}:{b:id,db:undefined})
    setLive(`${data.places.find(place=>place.id===id)?.name} selected as ${slot.toUpperCase()}.`)
    setPicking(false)
  }

  function setMetric(id:MetricId) {
    const available=yearsFor(data,id)
    change({metric:id,year:available.includes(route.year)?route.year:available[0]||route.year})
  }

  function compare() {
    if (b) document.getElementById('comparison')?.scrollIntoView({block:'start'})
    else setPicking(true)
  }

  async function share() {
    try { await navigator.clipboard.writeText(location.href); setLive('Link copied.') }
    catch { setLive('Copy this view’s link from the address bar.') }
  }

  const currentFinance=data.funding[period('spending')]?.VA
  const stateGraduation=getRecord(data,undefined,'graduation',period('graduation'))
  const statePost=getRecord(data,undefined,'postsecondary',period('postsecondary'))
  const stats=[
    {label:'Public school operating spending',value:currentFinance?`$${(currentFinance.total/1e9).toFixed(2)}B`:'—',detail:`${labelYear('spending',period('spending'))} statewide`},
    {label:'Operating spending per pupil',value:currentFinance?money.format(currentFinance.total/currentFinance.adm):'—',detail:`${labelYear('spending',period('spending'))} statewide`},
    {label:'On-time graduation',value:stateGraduation.value!==undefined?`${number.format(stateGraduation.value)}%`:'—',detail:`${schoolYear(stateGraduation.year)} cohort`},
    {label:'Postsecondary enrollment',value:statePost.value!==undefined?`${number.format(statePost.value)}%`:'—',detail:`${schoolYear(statePost.year)} cohort · 16 months`},
  ]
  const yearsCaption = labelYear(route.metric,route.year)
  const selectedValues = a ? [mapData[a.id],b?mapData[b.id]:getRecord(data,undefined,route.metric,route.year)] as const : undefined

  return <>
    <a className="skip-link" href="#main-content">Skip to dashboard</a>
    <Header view={route.view} onNavigate={navigate}/>
    <main id="main-content" className="shell">
      {route.view==='explore' && <>
        <div className="page-intro explorer-intro"><div><p className="eyebrow"><span/> The Commonwealth of Virginia</p><h1>K–12 funding &amp; outcomes</h1><p>Explore school spending, student outcomes, and how Virginia’s localities compare.</p></div>
          <button type="button" className="secondary share-button" onClick={share}><Icon name="link" size={16}/>{live==='Link copied.'?'Link copied':'Share view'}</button>
        </div>
        <section className="state-stats" aria-label="Virginia at a glance">{stats.map(stat=><div key={stat.label}><span>{stat.label}</span><strong>{stat.value}</strong><small>{stat.detail}</small></div>)}</section>
        <section className="toolbar" aria-label="Explore controls">
          <PlacePicker key={`a-${a?.id||''}`} places={data.places} place={a} label="Locality A" onSelect={id=>choose(id,'a')} onClear={()=>{change({a:undefined,b:undefined,da:undefined,db:undefined});setPicking(false)}}/>
          {(picking||b) && <PlacePicker key={`b-${b?.id||''}`} places={data.places} place={b} label="Locality B" onSelect={id=>choose(id,'b')} onClear={()=>{change({b:undefined,db:undefined});setPicking(false)}} autoFocus={picking&&!b}/>}
          {a&&!b&&!picking&&<button type="button" className="secondary compare-control" onClick={compare}><Icon name="plus" size={16}/> Compare with</button>}
          {picking&&!b&&<button type="button" className="secondary compare-control cancel" onClick={()=>setPicking(false)}>Cancel</button>}
          {b&&<button type="button" className="secondary square compare-control" aria-label="Swap localities" onClick={()=>change({a:route.b,b:route.a,da:route.db,db:route.da})}><Icon name="swap" size={17}/></button>}
          <div className="toolbar-spacer"/>
          <label className="select-field metric-field">Map metric<select value={route.metric} onChange={event=>setMetric(event.target.value as MetricId)}>{(['Funding','Student outcomes','Student context'] as const).map(group=><optgroup key={group} label={group}>{metricList.filter(item=>item.group===group&&yearsFor(data,item.id).length).map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}</select></label>
          <label className="select-field year-field">Reporting year<select value={route.year} onChange={event=>change({year:event.target.value})}>{yearOptions.map(year=><option key={year} value={year}>{labelYear(route.metric,year)}</option>)}</select></label>
        </section>
        {live.startsWith('Choose') && <p className="selection-message">{live}</p>}
        <div className="sr-only" role="status" aria-live="polite">{live}</div>
        {(a?.additional||b?.additional)&&<div className="service-choices">{([['da',a,route.da],['db',b,route.db]] as const).flatMap(([key,place,value])=>place?.additional ? [<label key={key}>{place.name} school division <select value={value||''} onChange={e=>change({[key]:e.target.value||undefined})}><option value="">{data.divisions[place.division]?.name}</option>{place.additional.map(id=><option value={id} key={id}>{data.divisions[id]?.name}</option>)}</select></label>] : [])}</div>}
        {a && selectedValues && <section className="comparison-strip" aria-label="Selected map metric comparison">
          <span>{metrics[route.metric].label}<small>{yearsCaption}</small></span>
          {([a,b] as const).map((place,index)=><div key={index}>
            {place && <span className={index?'chip b':'chip a'}>{index?'B':'A'}</span>}<span>{place?.name||'Virginia'}</span>
            <Figure id={route.metric} record={selectedValues[index]} other={selectedValues[1-index]} against={index?a.name:b?.name||'Virginia'}/>
          </div>)}
          <small>{metrics[route.metric].group==='Funding'?'Green means higher spending, red means lower spending.':route.metric==='attendance'?'Lower absenteeism is better.':'Differences are in parentheses.'}</small>
        </section>}
        <div className="explore-grid">
          <StateMap geography={geography} places={data.places} metric={route.metric} year={yearsCaption} data={mapData} scaleValues={scaleValues} activeA={route.a} activeB={route.b} picking={picking} onPick={id=>choose(id,picking?'b':'a')}/>
          <Snapshot data={data} place={a} year={yearsCaption} period={period} activeDivision={route.da} onCompare={compare} compareActive={Boolean(b)}/>
        </div>
        <DetailTable data={data} a={a} b={b} divisionA={route.da} divisionB={route.db} period={period}/>
        <Trends data={data} a={a} b={b} id={route.metric} divisionA={route.da} divisionB={route.db}/>
      </>}
      {route.view==='peers' && <PeerComparison data={data} id={route.division||route.da||a?.division||route.db||b?.division} choose={division=>change({division})} share={share} live={live}/>}
      {ENABLE_SCENARIOS && route.view==='scenarios' && <Scenario data={data} a={a} b={b}/>}
      {route.view==='methods' && <Methods data={data}/>}
    </main>
    <footer className="site-footer"><span>Virginia Education Data <span className="footer-sep">/</span> Independent public-data project</span><button type="button" onClick={()=>navigate('methods')}>Sources & definitions <Icon name="arrow" size={15}/></button></footer>
  </>
}

function Root() {
  const [result,setResult]=useState<{data:Dataset;geography:Boundary}>()
  const [failure,setFailure]=useState(false)
  const [pending,setPending]=useState<View>(()=>nav.find(item=>item.key===new URLSearchParams(location.search).get('view'))?.key||'explore')
  function navigateWhileLoading(view:View){
    const url=new URL(location.href)
    if(view==='explore')url.searchParams.delete('view')
    else url.searchParams.set('view',view)
    if(url.href!==location.href)history.pushState(null,'',url)
    setPending(view)
  }
  useEffect(()=>{
    const controller=new AbortController()
    const load=(name:string)=>fetch(assets+name,{signal:controller.signal,cache:'no-cache'}).then(response=>{ if(!response.ok) throw new Error(`${name}: ${response.status}`); return response.json() })
    async function loadDashboard():Promise<Dataset>{
      const data:Dataset=await load('dashboard.json?v=peers-1')
      if(Object.keys(data.locales??{}).length)return data
      // A stale cache may still serve the pre-peer snapshot. Keep state figures if retry fails.
      try{return await load('dashboard.json?refresh='+Date.now())}
      catch(error){if(controller.signal.aborted)throw error;return data}
    }
    Promise.all([loadDashboard(),load('virginia.geojson')]).then(([data,geography])=>setResult({data,geography})).catch(error=>{if(error.name!=='AbortError')setFailure(true)})
    return ()=>controller.abort()
  },[])
  if (result) return <App {...result}/>
  return <><Header view={pending} onNavigate={navigateWhileLoading}/><main className="shell page-intro"><h1>K–12 funding &amp; outcomes</h1><p role="status">{failure?'The dashboard data could not be loaded. Refresh to try again.':'Loading Virginia’s school data…'}</p></main></>
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><Root/></React.StrictMode>)
