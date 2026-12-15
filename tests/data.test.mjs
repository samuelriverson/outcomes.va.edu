import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { allocate, comparison, financeKey, getRecord, searchPlaces, stateAmount } from '../src/model.ts'

const read = async file => JSON.parse(await readFile(new URL(`../public/data/${file}`,import.meta.url),'utf8'))
const data = await read('dashboard.json')
const geometry = await read('virginia.geojson')
const manifest = await read('manifest.json')
const place = id => data.places.find(place => place.id===id)

test('all Virginia locality boundaries resolve to a selectable place', () => {
  assert.equal(data.places.filter(item=>item.type==='County').length,95)
  assert.equal(data.places.filter(item=>item.type==='Independent city').length,38)
  assert.equal(new Set(geometry.features.map(feature=>feature.id)).size,133)
  assert.ok(geometry.features.every(feature=>/^51\d{3}$/.test(feature.id) && place(feature.id)))
  assert.ok(data.places.every(item=>Number.isFinite(getRecord(data,item,'spending','2025').value)))
  assert.deepEqual(new Set(searchPlaces(data.places,'Richmond').map(item=>item.name)),new Set(['Richmond County','City of Richmond']))
  assert.equal(searchPlaces(data.places,'City of Fairfax')[0].id,'51600')
})

test('historical actuals reconcile and jointly operated units are counted once', () => {
  assert.deepEqual(manifest.fundingUnits,{'2022':132,'2023':131,'2024':131,'2025':131})
  for (const units of Object.values(data.funding)) {
    const sum = Object.entries(units).reduce((total,[id,row])=>total+(id==='VA'?0:row.total),0)
    assert.ok(Math.abs(sum-units.VA.total)<150)
  }
  const fairfax=getRecord(data,place('51600'),'spending','2025')
  const county=getRecord(data,place('51059'),'spending','2025')
  assert.equal(fairfax.id,county.id)
  assert.equal(comparison('spending',county,fairfax).reason,'Shared result')
  assert.equal(Math.round(stateAmount(data.funding['2025']['029'])/data.funding['2025']['029'].adm),5718)
  assert.equal(financeKey(place('51580'),'2022'),'107')
  assert.equal(financeKey(place('51580'),'2025'),'003')
  assert.equal(getRecord(data,place('51193'),'spending','2025','202').id,'202')
})

test('published Lee outcomes and postsecondary cohorts preserve their definitions', () => {
  const lee=place('51105')
  assert.equal(Math.round(getRecord(data,lee,'spending','2025').value),20323)
  assert.equal(getRecord(data,lee,'reading','2025').value,66)
  assert.equal(getRecord(data,lee,'math','2025').value,71)
  const highland=getRecord(data,place('51091'),'postsecondary','2023')
  const bath=getRecord(data,place('51017'),'postsecondary','2023')
  const joint=getRecord(data,place('51095'),'postsecondary','2023')
  assert.equal(highland.status,'suppressed')
  assert.equal(highland.denominator,13)
  assert.equal(highland.value,undefined)
  assert.equal(bath.value,50)
  assert.equal(joint.numerator,538)
  assert.equal(joint.denominator,839)
  assert.equal(comparison('postsecondary',highland,bath).gap,undefined)
  assert.equal(comparison('reading',{...joint,id:'y',value:65},{...bath,id:'x',value:60}).text,'+5 pp')
  const lexington=place('51678')
  assert.equal(getRecord(data,lexington,'graduation','2025').status,'not applicable')
  assert.equal(getRecord(data,undefined,'postsecondary','2023').numerator,56397)
})

test('illustrative aid reconciles exactly and keeps empty or ineligible weights separate', () => {
  assert.deepEqual(allocate(11,[{id:'A',weight:1},{id:'B',weight:2},{id:'C',weight:0}]),{B:7,A:4})
  assert.deepEqual(allocate(0,[{id:'A',weight:2}]),{A:0})
  assert.deepEqual(allocate(10,[]),{})
  const funding=data.funding['2025']
  const eligible=Object.keys(data.weights)
  assert.equal(eligible.length,131)
  for (const method of ['adm','poverty']) {
    const weights=eligible.map(id=>({id,weight:method==='adm'?funding[id].adm:data.weights[id].poverty}))
    const values=allocate(100000003,weights)
    assert.equal(Object.values(values).reduce((sum,value)=>sum+value,0),100000003)
  }
})
