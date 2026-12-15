import {test} from 'node:test'
import assert from 'node:assert/strict'
import {evaluateOutcome,review,generateInvestigationSummary,rankFindings,outcomes} from '../src/investigation.ts'
import {attendance,coverage} from '../src/peers.ts'
import data from '../public/data/dashboard.json' with {type:'json'}

const assess=(rate,values)=>evaluateOutcome('attendance',rate,values)

test('R-7 quartiles, even and odd medians, strict quartile and inclusive gap',()=>{
  const odd=assess(15,[8,9,10,11,12])
  assert.deepEqual([odd.q1,odd.median,odd.q3,odd.qualifies],[9,10,11,true])
  const even=assess(20,[0,2,4,6,8,10])
  assert.deepEqual([even.q1,even.median,even.q3],[2.5,5,7.5])
  assert.equal(assess(15,[5,9,10,15,20]).qualifies,false)
  assert.equal(assess(14.9999,[7,8,10,11,12]).qualifies,false)
  assert.equal(assess(0,[0,0,0,0,0]).qualifies,false)
  assert.equal(assess(undefined,[0,0,0,0,0]).gap,undefined)
  assert.equal(assess(30,[0,1,2,3,undefined,NaN,-1,101]).median,undefined)
})

test('Attendance requires valid unsuppressed paired counts',()=>{
  const read=o=>attendance({divisions:{x:{observations:{attendance:{2025:o}}}}},'x','2025').value
  const zero={value:0,numerator:0,denominator:25}
  assert.equal(read(zero),0)
  for(const fields of [{status:'suppressed'},{denominator:0},{value:9},{numerator:-1},{value:undefined}])
    assert.equal(read({...zero,...fields}),undefined)
})

test('Target exclusion, deduplication and overlapping reporting IDs',()=>{
  const ids=['a','b','c','d','e','f','g','t','a']
  const current={definition:'A',year:'2025',boundaries:Object.fromEntries(ids.map(k=>[k,k])),rates:{t:25,a:1,b:2,c:3,d:4,e:5,f:6}}
  const prior={...current,year:'2024',rates:{t:25,a:1,b:2,c:3,d:4,e:5,g:7}}
  const check=old=>review('attendance','t',ids,current,old)
  assert.equal(check().trend,'Trend not assessed')
  assert.equal(check(prior).count,6)
  assert.equal(check(prior).total,7)
  assert.equal(check(prior).overlap,5)
  assert.equal(check(prior).trend,'Persistent gap')
  assert.equal(check({...prior,rates:{...prior.rates,t:3}}).trend,'Current-year gap')
  for(const change of [{definition:'B'},{year:'2023'},{boundaries:{...prior.boundaries,a:'other'}},{rates:{...prior.rates,e:undefined}},{rates:{...prior.rates,t:undefined}}]){
    const result=check({...prior,...change})
    assert.equal(result.qualifies,true)
    assert.equal(result.trend,'Trend not assessed')
  }
  // The extra low reporter makes the full current group pass, but not the overlap.
  const changed={...current,rates:{t:25,a:1,b:2,c:21,d:22,e:23,f:0}}
  assert.equal(review('attendance','t',ids,changed,prior).trend,'Trend not assessed')
})

test('Direction, thresholds and strict quartile limits for all outcomes',()=>{
  for(const metric of outcomes){
    const sign=metric==='attendance'?1:-1
    const sample=[40,49,50,51,60]
    const check=v=>evaluateOutcome(metric,v,sample)
    assert.equal(check(50+sign*5).qualifies,true)
    assert.equal(check(50+sign*4.9999).qualifies,false)
    assert.equal(check(50-sign*10).qualifies,false)
    assert.equal(check(50+sign*10).shortfall,10)
    assert.equal(evaluateOutcome(metric,50+sign*5,[40,45,50,55,60]).qualifies,false)
    assert.equal(check(Infinity).gap,undefined)
  }
})

test('Ranking uses severity, persistence, distance and deterministic ID',()=>{
  const row={qualifies:true,shortfall:10,trend:'Current-year gap',beyond:2}
  const first=(a,b)=>rankFindings([{...row,metric:'reading',...a},{...row,metric:'math',...b}])[0].metric
  assert.equal(first({shortfall:11},{trend:'Persistent gap'}),'reading')
  assert.equal(first({trend:'Persistent gap'},{beyond:5}),'reading')
  assert.equal(first({beyond:4},{}),'reading')
  assert.equal(first({},{}),'math')
})

test('Four-outcome coverage, actual ranking and independence from dollars',()=>{
  const groups=coverage(data).groups
  const run=d=>groups.map(g=>generateInvestigationSummary(d,g.target.id,g.peers.map(p=>p.id)))
  const summaries=run(data)
  assert.equal(summaries.filter(s=>s.assessed===4).length,88)
  assert.equal(summaries.filter(s=>s.ranked.length>1).length,25)
  assert.deepEqual(outcomes.map(k=>summaries.filter(s=>s.primary?.metric===k).length),[10,19,18,4])
  assert.deepEqual(outcomes.map(k=>summaries.filter(s=>s.ranked.some(r=>r.metric===k)).length),[16,27,29,10])
  const copy=structuredClone(data)
  copy.funding['2025']['003'].total=0
  assert.deepEqual(run(copy),summaries)
  copy.divisions['003'].observations.math['2025']={status:'suppressed',value:12}
  copy.divisions['003'].observations.reading['2025']={value:101}
  const r=run(copy)[groups.findIndex(g=>g.target.id==='003')]
  assert.equal(r.assessed,2)
  assert.equal(r.primary.metric,'attendance')
})
