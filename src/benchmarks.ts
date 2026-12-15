import {getRecord,type Dataset} from './model.ts'
import type {Pair,sample,pearson} from './statistics.ts'

type Origin={x:number;y:number}
export type Row=Pair & {dx?:number;dy?:number;category?:string}
export const groups=['Below / below','Below / above','Above / below','Above / above','On benchmark'] as const

export function category(dx:number,dy:number){
  if(dx===0||dy===0)return groups[4]
  return groups[(dx>0?2:0)+(dy>0?1:0)]
}

export function benchmark(data:Dataset,s:ReturnType<typeof sample>){
  const {year,outcome,points}=s
  const spending=getRecord(data,undefined,'spending',year)
  const rate=getRecord(data,undefined,outcome,year)
  const x=spending.value,y=rate.value
  const funding=data.funding[year]?.VA
  const status=data.divisions.VA?.observations[outcome]?.[year]?.status
  const origin=funding && funding.adm>0 && Number.isFinite(funding.adm) &&
    x!==undefined && Number.isFinite(x) && x>=0 && x===funding.total/funding.adm &&
    y!==undefined && Number.isFinite(y) && y>=0 && y<=100 && (!status||status==='available')
    ? {x,y} : undefined
  const counts:Record<string,number>=Object.fromEntries(groups.map(g=>[g,0]))
  const rows:Row[]=points.map(p=>{
    if(!origin)return p
    const dx=p.x-origin.x,dy=p.y-origin.y
    const key=category(dx,dy)
    counts[key]++
    return {...p,dx,dy,category:key}
  })
  return {origin,rows,counts}
}

export function fitted(fit:NonNullable<ReturnType<typeof pearson>>,x:number,offset:Origin){
  return fit.my-offset.y+fit.slope*(x-(fit.mx-offset.x))
}

// Both displays use identical physical ranges, with ticks relative to the active origin.
export function axis(values:number[],base:number,offset:number,start:number,end:number,unit:number){
  const low=Math.min(base,...values),high=Math.max(base,...values)
  const padding=Math.max(unit*.1,(high-low)*.065)
  const min=low-padding-offset,max=high+padding-offset
  const raw=(max-min)/5
  const power=10**Math.floor(Math.log10(raw))
  const step=([1,2,2.5,5,10].find(v=>v*power>=raw)??10)*power
  const ticks:number[]=[]
  for(let i=Math.ceil(min/step);i<=Math.floor(max/step);i++) ticks.push(i*step)
  return {ticks,at:(v:number)=>start+(v-min)/(max-min)*(end-start)}
}

export function gap(v:number,dollars=false){
  const sign=v<0?'−':v>0?'+':''
  const value=Math.abs(v)
  const digits=dollars?0:1
  const text=value>0 && value<.5*10**-digits ? value.toPrecision(2) :
    value.toLocaleString('en-US',{maximumFractionDigits:digits})
  return sign+(dollars?'$'+text:text+' pp')
}
