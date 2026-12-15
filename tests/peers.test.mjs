import {test} from 'node:test'
import assert from 'node:assert/strict'
import data from '../public/data/dashboard.json' with {type:'json'}
import {coverage,match,observation,summarize,describe} from '../src/peers.ts'

const target={id:'999',locale:'Town',adm:1000,poverty:20}
const units=['007','005','002','009','003','004','001','006','008'].map(id=>({...target,id}))
test('Inclusive boundaries, deterministic ties and strict minimum',()=>{
  assert.deepEqual(match(target,[target,...units]).peers.map(u=>u.id),['001','002','003','004','005','006','007','008'])
  assert.equal(match(target,units.slice(0,4)).peers.length,0)
  assert.equal(match(target,units.slice(0,5)).peers.length,5)
  assert.equal(match({...target,locale:undefined},units).peers.length,0)
  assert.equal(match({...target,poverty:undefined},units).peers.length,0)
  assert.equal(match(target,[{...units[0],adm:500,poverty:30},{...units[1],adm:2000,poverty:10},{...units[2],poverty:30.01},{...units[3],adm:499},{...units[4],locale:'City'}]).qualified,2)
})
test('Only valid reports count, no replacement or false zeros',()=>{
  const valid=[0,3,1,9,4].map(value=>({value}))
  const missing=[{status:'suppressed',value:100},{value:NaN},{status:'not applicable'}]
  assert.deepEqual(summarize({value:4},valid.concat(missing)),{count:5,median:3,gap:1})
  assert.equal(summarize({value:4},valid.slice(1).concat(missing)).median,undefined)
  assert.deepEqual(summarize({status:'suppressed'},valid.concat({value:8})),{count:6,median:3.5,gap:undefined})
  assert.equal(describe('attendance',2.1),'2.1 percentage points above the peer median')
  assert.equal(describe('spending',-1000),'$1,000 per pupil below the peer median')
  const copy=structuredClone(data)
  copy.divisions['052'].observations.attendance['2025']={status:'suppressed',value:42}
  assert.deepEqual(observation(copy,'052','attendance'),{status:'suppressed'})
  assert.equal(observation(copy,'137','graduation').status,'not applicable')
})
test('Crosswalk, alias deduplication and fixed Lee County roster',()=>{
  const result=coverage(data)
  assert.equal(result.joined,131)
  assert.equal(result.matched,88)
  assert.equal(result.units.length,131)
  assert.equal(new Set(Object.values(data.locales).map(d=>d.leaId)).size,131)
  assert.equal(data.locales['079'].leaId,'5103270')
  assert.equal(data.locales['123'].leaId,'5103240')
  assert.equal(result.units.filter(u=>u.id==='029').length,1)
  assert.equal(result.units.some(u=>u.id==='VA'||u.id.startsWith('local:')),false)
  const lee=result.groups.find(g=>g.target.id==='052')
  assert.equal(lee.qualified,22)
  assert.deepEqual(lee.peers.map(p=>p.id),['014','084','020','083','003','070','026','067'])
  const altered=structuredClone(data)
  altered.divisions['014'].observations={}
  altered.funding['2025']['014'].total=1
  assert.deepEqual(coverage(altered),result)
  console.log('Eligible peer counts by division',result.groups.map(g=>g.target.id+'='+g.qualified).join(' '))
})
