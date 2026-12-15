import {money,number,type Dataset,type Observation} from './model.ts'

export const rules={min:5,max:8,ratio:2,poverty:10} as const
const locales:Record<string,string>={'1':'City','2':'Suburban','3':'Town','4':'Rural'}
export type DivisionContext={id:string;name:string;locale?:string;adm?:number;poverty?:number}
export const measures=['spending','attendance','reading','math','graduation'] as const
export type Measure=typeof measures[number]

export function contexts(data:Dataset):DivisionContext[]{
  return Object.entries(data.funding['2025']).filter(([id])=>/^\d{3}$/.test(id)&&data.divisions[id]).map(([id,f])=>{
    const w=data.weights?.[id], code=data.locales?.[id]?.code
    return {id,name:data.divisions[id].name,adm:f.adm,
      locale:code&&/^[1-4][1-3]$/.test(code)?locales[code[0]]:undefined,
      poverty:w&&w.children>0?100*w.poverty/w.children:undefined}
  }).sort((a,b)=>a.name.localeCompare(b.name))
}

function missing(d:DivisionContext){
  if(!d.locale)return 'NCES locale'
  if(!Number.isFinite(d.adm)||d.adm!<=0)return 'ADM'
  if(!Number.isFinite(d.poverty)||d.poverty!<0||d.poverty!>100)return 'school-age poverty estimate'
}

export function match(target:DivisionContext,units:DivisionContext[]){
  const reason=missing(target)
  const ranked=reason?[]:units.flatMap(peer=>{
    if(peer.id===target.id||peer.locale!==target.locale||missing(peer))return []
    const ratio=peer.adm!/target.adm!
    const gap=Math.abs(peer.poverty!-target.poverty!)
    if(ratio<1/rules.ratio||ratio>rules.ratio||gap>rules.poverty)return []
    return [{...peer,score:Math.abs(Math.log2(ratio))+gap/rules.poverty}]
  }).sort((a,b)=>a.score-b.score||a.id.localeCompare(b.id))
  const peers=ranked.length>=rules.min?ranked.slice(0,rules.max):[]
  return {target,peers,qualified:ranked.length,reason:reason?'Missing '+reason+'.':peers.length?'':
    'Only '+ranked.length+' divisions meet all three criteria. At least '+rules.min+' are required.'}
}

export function coverage(data:Dataset){
  const units=contexts(data)
  const groups=units.map(unit=>match(unit,units))
  return {units,groups,matched:groups.filter(g=>g.peers.length).length,joined:units.filter(u=>u.locale).length}
}

export function attendance(data:Dataset,id:string,year:string):Observation{
  const o=data.divisions[id]?.observations.attendance?.[year]
  if(o?.status&&o.status!=='available')return {status:o.status}
  const {value,numerator:n,denominator:d}=o||{}
  if(value===undefined||!Number.isFinite(value)||value<0||value>100||
    n===undefined||d===undefined||!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||d<=0||n<0||n>d||
    Math.abs(value-100*n/d)>.000051)return {status:'unavailable'}
  return {...o,value:100*n/d}
}

export function observation(data:Dataset,id:string,key:Measure,year="2025"):Observation{
  if(key==='attendance')return attendance(data,id,year)
  if(key==='spending'){
    const f=data.funding[year]?.[id]
    if(f&&f.adm>0&&Number.isFinite(f.total/f.adm))return {value:f.total/f.adm}
  }else{
    const o=data.divisions[id]?.observations[key]?.[year]
    if(o?.status&&o.status!=='available')return {status:o.status}
    if(o?.value!==undefined&&Number.isFinite(o.value)&&o.value>=0&&o.value<=100)return o
  }
  return {status:'unavailable'}
}

// R-7 interpolation on a sorted sample, as in d3-array.
export function quantile(sorted:number[],p:number){
  if(!sorted.length||!(p>=0&&p<=1))return undefined
  const index=p*(sorted.length-1),i=Math.floor(index)
  return sorted[i]+(index-i)*(sorted[Math.ceil(index)]-sorted[i])
}

export function summarize(selected:Observation,rows:Observation[]){
  const valid=rows.flatMap(r=>(!r.status||r.status==='available')&&Number.isFinite(r.value)?[r.value!]:[]).sort((a,b)=>a-b)
  const count=valid.length
  const median=count<rules.min?undefined:quantile(valid,.5)
  const gap=median!==undefined&&(!selected.status||selected.status==='available')&&Number.isFinite(selected.value)?selected.value!-median:undefined
  return {count,median,gap}
}

export function describe(key:Measure,gap:number){
  if(gap===0)return 'Equal to the peer median'
  const amount=Math.abs(gap)
  const spending=key==='spending'
  const value=spending?(amount<.5?'Less than $1':money.format(amount))+' per pupil':
    (amount<.05?'Less than 0.1':number.format(amount))+' percentage point'+(number.format(amount)==='1'?'':'s')
  return value+(gap>0?' above':' below')+' the peer median'
}
