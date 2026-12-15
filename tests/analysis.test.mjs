import {test} from 'node:test'
import assert from 'node:assert/strict'
import data from '../public/data/dashboard.json' with {type:'json'}
import {pearson,holm,analyses,sample,pLabel} from '../src/statistics.ts'
import {comparison} from '../src/model.ts'
import {home,pan,zoomBy,svgPoint,isDrag} from '../src/viewport.ts'

test('Pearson edge cases and Holm step down',()=>{
  const fit=ys=>pearson(ys.map((y,x)=>({x,y})))
  assert.equal(fit([1,2,3]),undefined)
  assert.equal(fit([1,1,1,1]),undefined)
  assert.equal(fit([1,2,3,4]).r,1)
  assert.equal(fit([4,3,2,1]).hi,-1)
  assert.equal(fit([1,2,2,1]).p,1)
  assert.ok(fit([1,4,3,5]).r>0)
  assert.equal(pLabel(.04999),'< 0.050')
  assert.equal(pLabel(.050001),'> 0.050')
  assert.equal(pLabel(0),'< 0.001')
  assert.deepEqual(holm([.03,.01,.8,.021]),[.063,.04,.8,.063])
})

test('Matched population and independent SciPy reference',()=>{
  const family=analyses(data)
  assert.equal(family.length,18)
  const s=family[0]
  assert.equal(s.year,'2025')
  assert.equal(s.points.length,95)
  for(const [k,v] of Object.entries({r:-.149654693,p:.147754421,lo:-.340915068,hi:.053502034}))assert.ok(Math.abs(s.fit[k]-v)<1e-7)
  assert.equal(s.points.find(p=>p.id==='029').aliases.length,2)
  assert.equal(family.some(t=>t.year==='2026'),false)
  const all=family.find(t=>t.scope==='all')
  assert.equal(new Set(all.points.map(p=>p.id)).size,131)
  assert.ok(all.fit.p<.05 && all.adjusted>.05)
  assert.equal(all.points.filter(p=>p.override).length,2)
  assert.deepEqual(family.at(-1).excluded,{suppressed:2,'not applicable':1})
  const d=structuredClone(data)
  d.funding['2025']['029'].adm=0
  d.divisions['003'].observations.reading['2025'].value=0
  const changed=sample(d,'reading','2025','county')
  assert.equal(changed.points.length,94)
  assert.equal(changed.points.find(p=>p.id==='003').y,0)
})

test('Opposing gaps, direction, precision and invalid comparisons',()=>{
  const a={id:'a',year:'2025',value:12,status:'available'},b={...a,id:'b',value:16}
  assert.equal(comparison('attendance',a,b).tone,'gain')
  assert.equal(comparison('reading',a,b).text,'−4 pp')
  assert.equal(comparison('spending',b,a).text,'+$4')
  assert.equal(comparison('credentials',b,a).tone,'neutral')
  assert.equal(comparison('lci',b,a).text,'+4.0000')
  assert.equal(comparison('reading',{...b,value:12.01},a).gap,0)
  assert.equal(comparison('reading',{...b,year:'2024'},a).reason,'Different years')
  assert.equal(comparison('reading',a,b).gap,-comparison('reading',b,a).gap)
})
test('Bounded map transform, scaled coordinates, threshold and reset',()=>{
  const z=zoomBy(home,.22)
  assert.ok(Math.abs(z.x+432.5*.22)<1e-9)
  assert.deepEqual(pan(z,900,900),{k:1.22,x:0,y:0})
  assert.deepEqual(pan(z,-900,-900),{k:1.22,x:865*(1-z.k),y:440*(1-z.k)})
  const moved=pan(z,30,-15),more=zoomBy(moved,.22)
  assert.ok(Math.abs((432.5-moved.x)/moved.k-(432.5-more.x)/more.k)<1e-9)
  assert.deepEqual(zoomBy(zoomBy(more,-.22),-.22),home)
  assert.equal(zoomBy(more,.22).k,1.65)
  assert.deepEqual(svgPoint({a:2,b:0,c:0,d:2,e:-10,f:-8},10,12),{x:10,y:16})
  assert.ok(isDrag(3,4)&&!isDrag(3,3))
})
