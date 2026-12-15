import {observation,quantile,rules,type Measure} from './peers.ts'
import type {Dataset} from './model.ts'

export type Outcome=Exclude<Measure,'spending'>
export const config={
  attendance:{direction:1,cutoff:5,label:'Chronic absenteeism',check:'Break down chronic absenteeism by school and grade. Check whether the gap is concentrated in a few schools or spread across the division.'},
  reading:{direction:-1,cutoff:5,label:'Grade 3 reading proficiency',check:'Review reading proficiency by elementary school and examine early literacy screening results, intervention participation and access to reading specialists.'},
  math:{direction:-1,cutoff:5,label:'Grade 5 mathematics proficiency',check:'Review mathematics performance by school and instructional domain. Examine whether students are experiencing persistent gaps in foundational mathematics skills and access to targeted interventions.'},
  graduation:{direction:-1,cutoff:5,label:'On-time graduation',check:'Review graduation outcomes alongside ninth-grade course completion, credit accumulation, attendance and dropout patterns. Identify where students may be falling behind graduation requirements.'}
} as const satisfies Record<Outcome,{direction:1|-1;cutoff:number;label:string;check:string}>
export const outcomes=Object.keys(config) as Outcome[]
const valid=(v:number|undefined):v is number=>v!==undefined&&Number.isFinite(v)&&v>=0&&v<=100
export const calculateShortfall=(metric:Outcome,gap:number)=>config[metric].direction*gap

export function evaluateOutcome(metric:Outcome,rate:number|undefined,values:(number|undefined)[]){
  const sorted=values.filter(valid).sort((a,b)=>a-b)
  const count=sorted.length
  const eligible=count>=rules.min?sorted:[]
  const median=quantile(eligible,.5),q1=quantile(eligible,.25),q3=quantile(eligible,.75)
  const gap=valid(rate)&&median!==undefined?rate-median:undefined
  const shortfall=gap===undefined?undefined:calculateShortfall(metric,gap)
  const {direction,cutoff}=config[metric]
  const edge=direction===1?q3:q1
  const beyond=valid(rate)&&edge!==undefined?direction*(rate-edge):undefined
  const qualifies=shortfall!==undefined&&shortfall>=cutoff&&beyond!==undefined&&beyond>0
  return {metric,rate:valid(rate)?rate:undefined,count,median,q1,q3,gap,shortfall,beyond,qualifies}
}

export type Period={year:string;definition:string;boundaries:Record<string,string>;rates:Record<string,number|undefined>}
export function assessPersistence(metric:Outcome,id:string,ids:string[],current:Period,prior?:Period){
  if(!prior||Number(current.year)!==Number(prior.year)+1||!prior.definition||current.definition!==prior.definition)
    return {trend:'Trend not assessed',overlap:0}
  const common=ids.filter(k=>valid(current.rates[k])&&valid(prior.rates[k]))
  const stable=[id,...common].every(k=>current.boundaries[k]&&current.boundaries[k]===prior.boundaries[k])
  const onCommon=(p:Period)=>evaluateOutcome(metric,p.rates[id],common.map(k=>p.rates[k]))
  const now=onCommon(current),then=onCommon(prior)
  const trend=!stable||then.gap===undefined||!now.qualifies?'Trend not assessed':
    then.qualifies?'Persistent gap':'Current-year gap'
  return {trend,overlap:common.length}
}

export function review(metric:Outcome,id:string,roster:string[],current:Period,prior?:Period){
  const ids=[...new Set(roster)].filter(k=>k!==id&&k!=='VA'&&!k.startsWith('local:'))
  const result=evaluateOutcome(metric,current.rates[id],ids.map(k=>current.rates[k]))
  const history=result.qualifies?assessPersistence(metric,id,ids,current,prior):{trend:'Not applicable',overlap:0}
  return {...result,...history,total:ids.length,state:current.rates.VA,previous:prior?.rates[id]}
}
export type Result=ReturnType<typeof review>

export function rankFindings(results:Result[]){
  return results.filter(r=>r.qualifies).sort((a,b)=>
    b.shortfall!-a.shortfall! ||
    Number(b.trend==='Persistent gap')-Number(a.trend==='Persistent gap') ||
    b.beyond!-a.beyond! || a.metric.localeCompare(b.metric))
}

export function generateInvestigationSummary(data:Dataset,id:string,ids:string[]){
  const results=outcomes.map(metric=>{
    // Only the adjacent 2023–24 and 2024–25 profile series have been reviewed.
    function period(year:string):Period{
      const boundaries:Record<string,string>={},rates:Period['rates']={}
      for(const k of [id,...ids,'VA']){
        if(data.funding[year]?.[k])boundaries[k]=k
        rates[k]=observation(data,k,metric,year).value
      }
      return {year,definition:metric,boundaries,rates}
    }
    return review(metric,id,ids,period('2025'),period('2024'))
  })
  const ranked=rankFindings(results)
  return {results,ranked,primary:ranked[0] as Result|undefined,assessed:results.filter(r=>r.gap!==undefined).length}
}
