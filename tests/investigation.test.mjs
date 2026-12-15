import {test} from 'node:test'
import assert from 'node:assert/strict'
import {assess,review,investigate} from '../src/investigation.ts'
import {attendance,coverage} from '../src/peers.ts'
import data from '../public/data/dashboard.json' with {type:'json'}

test('R-7 quartiles, even and odd medians, strict quartile and inclusive gap',()=>{
  const odd=assess(15,[8,9,10,11,12])
  assert.deepEqual([odd.q1,odd.median,odd.q3,odd.finding],[9,10,11,'elevated'])
  const even=assess(20,[0,2,4,6,8,10])
  assert.deepEqual([even.q1,even.median,even.q3],[2.5,5,7.5])
  assert.equal(assess(15,[5,9,10,15,20]).finding,'none')
  assert.equal(assess(14.9999,[7,8,10,11,12]).finding,'none')
  assert.equal(assess(0,[0,0,0,0,0]).finding,'none')
  assert.equal(assess(undefined,[0,0,0,0,0]).finding,'insufficient')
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
  const check=old=>review('t',ids,current,old)
  assert.equal(check().trend,'unassessed')
  assert.equal(check(prior).count,6)
  assert.equal(check(prior).total,7)
  assert.equal(check(prior).overlap,5)
  assert.equal(check(prior).trend,'persistent')
  assert.equal(check({...prior,rates:{...prior.rates,t:3}}).trend,'not persistent')
  for(const change of [{definition:'B'},{year:'2023'},{boundaries:{...prior.boundaries,a:'other'}},{rates:{...prior.rates,e:undefined}},{rates:{...prior.rates,t:undefined}}]){
    const result=check({...prior,...change})
    assert.equal(result.finding,'elevated')
    assert.equal(result.trend,'unassessed')
  }
  // The extra low reporter makes the full current group pass, but not the overlap.
  const changed={...current,rates:{t:25,a:1,b:2,c:21,d:22,e:23,f:0}}
  assert.equal(review('t',ids,changed,prior).trend,'not persistent')
})

test('Verified 2024–25 snapshot and two-year coverage',()=>{
  const reviews=coverage(data).groups.map(g=>investigate(data,g.target.id,g.peers.map(p=>p.id)))
  assert.equal(reviews.filter(r=>r.finding==='elevated').length,16)
  assert.equal(reviews.filter(r=>r.trend==='persistent').length,12)
  assert.equal(reviews.filter(r=>r.finding==='insufficient').length,43)
})
