import {expect,test,type Page} from '@playwright/test'

test('Correlation changes sample, restores matched periods and exports pairs',async({page})=>{
  await page.goto('/?a=51059')
  await page.getByRole('button',{name:'Correlation'}).click()
  await expect(page.locator('.stats')).toContainText('95 of 95')
  await expect(page.locator('.marked')).toHaveCount(1)
  await page.getByLabel('Geography').selectOption('all')
  await expect(page.locator('.stats')).toContainText('Holm p')
  await page.getByRole('combobox',{name:'Student outcome'}).selectOption('postsecondary')
  await expect(page.getByLabel('Matched period')).toHaveValue('2023')
  await expect(page.locator('.stats')).toContainText('128 of 131')
  await page.reload()
  await expect(page.locator('.scatter [role=button]')).toHaveCount(128)
  await expect(page.locator('option[value="202"]')).toHaveCount(0)
  await page.getByLabel('Find a reporting unit').selectOption('207')
  await expect(page.getByRole('link',{name:'Open in Explore'})).toHaveAttribute('href',/da=207/)
  const pending=page.waitForEvent('download')
  await page.getByRole('button',{name:'CSV'}).click()
  const file=await pending
  const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8')
  expect(csv.split('\r\n')).toHaveLength(129)
  await page.goBack()
  await expect(page.getByLabel('Matched period')).toHaveValue('2025')
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  await page.goForward()
  await expect(page.getByLabel('Matched period')).toHaveValue('2023')
})

test('active pair switches from Virginia to B',async({page})=>{
  await page.goto('/?a=51059')
  const row=page.locator('.metric-row').first()
  async function checkColors(){
    for(const area of [row,page.locator('.comparison-strip')]){
      await expect(area.locator('.delta.gain')).toHaveCSS('color','rgb(17, 100, 67)')
      await expect(area.locator('.delta.loss')).toHaveCSS('color','rgb(164, 50, 40)')
      for(const primary of await area.locator('.cell-value > span:first-child').all()){
        await expect(primary).toHaveCSS('color','rgb(23, 46, 46)')
      }
      await expect(area.locator('.delta > [aria-hidden]')).toHaveText([/^\([+−]\$[0-9,]+\)$/, /^\([+−]\$[0-9,]+\)$/])
    }
  }
  await checkColors()
  await page.goto('/?a=51059&b=51105')
  await checkColors()
  await expect(row.locator('td')).toHaveCount(3)
  await expect(row.locator('td').last().locator('.delta')).toHaveCount(0)
  const download=page.waitForEvent('download')
  await page.getByRole('button',{name:'CSV',exact:true}).first().click()
  const file=await download
  const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8')
  expect(csv.split('\r\n')[0]).toContain('Signed gap')
  expect(csv.split('\r\n')[3]).toMatch(/"","",""$/)
  const first=await row.locator('td').first().innerText()
  await page.getByRole('button',{name:'Swap localities'}).click()
  await expect(row.locator('td').nth(1)).toHaveText(first,{useInnerText:true})
})

async function locationOnMap(page:Page){
  return page.locator('.state-map').evaluate(svg=>{
    const box=svg.getBoundingClientRect()
    for(let i=4;i<=6;i++)for(let j=4;j<=7;j++){
      const x=box.x+box.width*i/10,y=box.y+box.height*j/10
      const id=document.elementFromPoint(x,y)?.getAttribute('data-locality')
      if(id&&id!=='51059') return {x,y,id}
    }
    throw Error('No land found')
  })
}

test('map drag preserves pending comparison, next click selects',async({page})=>{
  await page.goto('/?a=51059')
  const layer=page.locator('.state-map > g')
  const transform=()=>layer.getAttribute('transform')
  await page.getByRole('button',{name:'Compare with',exact:true}).click()
  await page.getByRole('combobox',{name:'Locality B'}).press('Escape')
  await layer.waitFor()
  const map=page.locator('.state-map')
  await map.scrollIntoViewIfNeeded()
  const box=(await map.boundingBox())!
  const drag=async(x:number,y:number,dx:number,dy:number)=>{
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x+dx,y+dy,{steps:6})
    await page.mouse.up()
  }
  const start=await transform()
  await drag(box.x+5,box.y+5,25,0)
  expect(await transform()).toBe(start)
  await page.getByLabel('Zoom in').click()
  const centered=await transform()
  const pos=await locationOnMap(page)
  const marker=page.locator('.state-map g[pointer-events=none] circle')
  const before=(await marker.boundingBox())!
  await page.mouse.move(pos.x,pos.y)
  await page.mouse.down()
  await page.mouse.move(pos.x+18,pos.y)
  await page.mouse.move(pos.x,pos.y)
  await page.mouse.up()
  await expect(page.getByText('Select a second locality on the map.')).toBeVisible()
  await drag(pos.x,pos.y,23,12)
  expect(await transform()).not.toBe(centered)
  const after=(await marker.boundingBox())!
  expect(after.x-before.x).toBeCloseTo(23,0)
  expect(after.y-before.y).toBeCloseTo(12,0)
  await drag(box.x+5,box.y+8,0,box.height+50)
  await expect(map).not.toHaveClass(/moving/)
  await expect(page.getByText('Select a second locality on the map.')).toBeVisible()
  await page.getByLabel('Pan down').press('Enter')
  const next=await locationOnMap(page)
  await drag(next.x,next.y,1,1)
  await expect(page).toHaveURL(new RegExp('b='+next.id))
  await page.getByLabel('Reset map view').click()
  expect(await transform()).toBe(start)
})

test('Touch panning, cancel and resize',async({browser})=>{
  const page=await browser.newPage({hasTouch:true,viewport:{width:390,height:844}})
  await page.goto('/?a=51059')
  const map=page.locator('.state-map')
  await map.waitFor()
  expect(await map.evaluate(e=>getComputedStyle(e).touchAction)).toBe('auto')
  for(let i=0;i<3;i++)await page.getByLabel('Zoom in').click()
  const layer=page.locator('.state-map > g')
  const before=await layer.getAttribute('transform')
  const {x,y}=await locationOnMap(page)
  const session=await page.context().newCDPSession(page)
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
  await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+45,y}]})
  await expect(layer).not.toHaveAttribute('transform',before!)
  await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
  await expect(map).not.toHaveClass(/moving/)
  await page.setViewportSize({width:360,height:760})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(360)
  await page.close()
})
