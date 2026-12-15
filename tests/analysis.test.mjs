import {test} from 'node:test'
import assert from 'node:assert/strict'
import {comparison} from '../src/model.ts'
import {home,pan,zoomBy,svgPoint,isDrag} from '../src/viewport.ts'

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
