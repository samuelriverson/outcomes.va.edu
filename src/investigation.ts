import {attendance,quantile,rules} from './peers.ts'
import type {Dataset} from './model.ts'

export const cutoff=5
export const checks={attendance:{elevated:'Break down chronic absenteeism by school and grade. Check whether the gap is concentrated in a few schools or spread across the division.'}}

export function assess(rate:number|undefined,values:(number|undefined)[]){
  const valid=(v:number|undefined):v is number=>v!==undefined&&Number.isFinite(v)&&v>=0&&v<=100
  const sorted=values.filter(valid).sort((a,b)=>a-b)
  const count=sorted.length
  const eligible=count>=rules.min?sorted:[]
  const median=quantile(eligible,.5),q1=quantile(eligible,.25),q3=quantile(eligible,.75)
  const gap=valid(rate)&&median!==undefined?rate-median:undefined
  const finding=gap===undefined||q3===undefined?'insufficient':
    rate!>=median!+cutoff&&rate!>q3?'elevated':'none'
  return {rate:valid(rate)?rate:undefined,count,median,q1,q3,gap,finding}
}

export type Period={year:string;definition:string;boundaries:Record<string,string>;rates:Record<string,number|undefined>}

export function review(id:string,roster:string[],current:Period,prior?:Period){
  const ids=[...new Set(roster)].filter(k=>k!==id)
  const result=assess(current.rates[id],ids.map(k=>current.rates[k]))
  const base={...result,total:ids.length}
  if(!prior||Number(current.year)!==Number(prior.year)+1||!prior.definition||current.definition!==prior.definition)
    return {...base,trend:'unassessed',overlap:0}
  const common=ids.filter(k=>[current,prior].every(p=>{
    const v=p.rates[k]
    return v!==undefined&&Number.isFinite(v)&&v>=0&&v<=100
  }))
  const stable=[id,...common].every(k=>current.boundaries[k]&&current.boundaries[k]===prior.boundaries[k])
  const onCommon=(p:Period)=>assess(p.rates[id],common.map(k=>p.rates[k])).finding
  const now=onCommon(current),then=onCommon(prior)
  const trend=!stable||now==='insufficient'||then==='insufficient'?'unassessed':
    now==='elevated'&&then==='elevated'&&result.finding==='elevated'?'persistent':'not persistent'
  return {...base,trend,overlap:common.length}
}

// Only this audited adjacent pair shares the VDOE profile definition and reporting units.
export function investigate(data:Dataset,id:string,ids:string[]){
  function period(year:string):Period{
    const boundaries:Record<string,string>={},rates:Period['rates']={}
    for(const k of [id,...ids]){
      if(data.funding[year]?.[k])boundaries[k]=k
      rates[k]=attendance(data,k,year).value
    }
    return {year,definition:'VDOE All Students / 10% or Above',boundaries,rates}
  }
  return review(id,ids,period('2025'),period('2024'))
}
