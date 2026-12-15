import stats from 'jstat'
import {getRecord,yearsFor,type Dataset,type Place} from './model.ts'

export const outcomes=['reading','math','graduation','attendance','postsecondary'] as const
export type Outcome=typeof outcomes[number]
export type Scope='county'|'all'
export type Pair={x:number;y:number;id:string;name:string;aliases:string[];place:Place;override?:string}

export function pearson(points:{x:number;y:number}[]) {
  const n=points.length
  if(n<4 || points.some(({x,y})=>!Number.isFinite(x)||!Number.isFinite(y))) return
  const mx=points.reduce((s,p)=>s+p.x,0)/n
  const my=points.reduce((s,p)=>s+p.y,0)/n
  let xx=0, yy=0, xy=0
  for(const {x,y} of points){
    xx+=(x-mx)**2
    yy+=(y-my)**2
    xy+=(x-mx)*(y-my)
  }
  if(!xx||!yy||points.every(p=>p.x===points[0].x)||points.every(p=>p.y===points[0].y)) return
  const r=Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy)))
  const perfect=Math.abs(r)===1
  const p=perfect?0:r===0?1:Math.min(1,2*stats.studentt.cdf(-Math.abs(r)*Math.sqrt((n-2)/(1-r*r)),n-2))
  const margin=1.959964/Math.sqrt(n-3)
  const bound=(side:number)=>perfect?r:Math.tanh(Math.atanh(r)+side*margin)
  return {r,p,n,lo:bound(-1),hi:bound(1),slope:xy/xx,mx,my}
}

export function holm(values:number[]){
  const result:number[]=[]
  let previous=0
  values.map((p,i)=>({p,i})).sort((a,b)=>a.p-b.p).forEach(({p,i},rank)=>{
    previous=Math.min(1,Math.max(previous,p*(values.length-rank)))
    result[i]=previous
  })
  return result
}

export function sample(data:Dataset,outcome:Outcome,year:string,scope:Scope){
  const units=new Map<string,{place:Place;override?:string}>()
  for(const place of data.places){
    if(scope==='county' && place.type!=='County') continue
    if(!units.has(place.division)||place.type==='County') units.set(place.division,{place})
    if(scope==='all') for(const override of place.additional||[]) units.set(override,{place,override})
  }
  const points:Pair[]=[]
  const excluded:Record<string,number>={}
  function skip(reason:string){excluded[reason]=(excluded[reason]||0)+1}
  for(const [id,{place,override}] of units){
    const spend=getRecord(data,place,'spending',year,override)
    const result=getRecord(data,place,outcome,year,override)
    const funding=data.funding[year]?.[id]
    const x=spend.value,y=result.value
    if(spend.id!==id||result.id!==id||!/^\d+$/.test(id)) {skip('unmatched unit');continue}
    if(!funding||!(funding.adm>0)||x===undefined||!Number.isFinite(x)||x<0){skip('invalid funding');continue}
    if(result.status!=='available'){skip(result.status);continue}
    if(y===undefined||!Number.isFinite(y)||y<0||y>100){skip('invalid rate');continue}
    const aliases=override?[]:data.places.filter(p=>p.division===id).map(p=>p.name)
    points.push({x,y,id,place,override,aliases,name:result.name})
  }
  points.sort((a,b)=>a.name.localeCompare(b.name))
  return {scope,outcome,year,points,excluded,total:units.size,fit:pearson(points),adjusted:undefined as number|undefined}
}

export function analyses(data:Dataset){
  const family=(['county','all'] as const).flatMap(scope=>outcomes.flatMap(outcome=>
    yearsFor(data,outcome).filter(y=>data.funding[y]).map(y=>sample(data,outcome,y,scope))
  )).filter(s=>s.points.length)
  const valid=family.filter(s=>s.fit)
  const adjusted=holm(valid.map(s=>s.fit!.p))
  valid.forEach((s,i)=>s.adjusted=adjusted[i])
  return family
}

export function pLabel(p:number){
  if(p<0.001) return '< 0.001'
  return Math.abs(p-.05)<.0005 && p!==.05 ? (p<.05?'< 0.050':'> 0.050') : p.toFixed(3)
}
