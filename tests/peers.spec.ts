import {expect,test} from '@playwright/test'

test('Old links retain division and clean settings, switching preserves history',async({page})=>{
  await page.goto('/?view=correlation&a=51105&scope=all&mode=actual&outcome=reading&period=2025')
  const heading=page.locator('.peer-summary h2')
  await expect(heading).toContainText('Lee County')
  await expect(page).toHaveURL(/\?view=peers&a=51105$/)
  await expect(page.locator('.peer-scroll tbody tr')).toHaveCount(8)
  await expect(page.locator('.peer-table')).toContainText('$2,080 per pupil above')
  await expect(page.locator('.peer-table')).toContainText('9.5 percentage points below')
  const picker=page.getByRole('combobox',{name:'School division'})
  await picker.fill('Fairfax County')
  await page.getByRole('option',{name:/Fairfax County/}).click()
  await expect(heading).toContainText('Fairfax County')
  await expect(page).toHaveURL(/division=029/)
  await expect(page.locator('.peer-warning')).toContainText('At least 5')
  await expect(page.locator('.peer-table')).toContainText('$18,771')
  await page.reload()
  await expect(heading).toContainText('Fairfax County')
  await page.goBack()
  await expect(heading).toContainText('Lee County')
  await page.goForward()
  await expect(heading).toContainText('Fairfax County')
  await page.getByRole('button',{name:'Data & methods'}).click()
  await expect(page.getByText(/88 qualified/)).toBeVisible()
})

test('Mobile keyboard, distinct Richmond divisions, shared IDs and town overrides',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('/?view=correlation&a=51193&da=202')
  const heading=page.locator('.peer-summary h2')
  await expect(heading).toContainText('Colonial Beach')
  const input=page.getByRole('combobox',{name:'School division'})
  await input.fill('Richmond')
  await expect(page.getByRole('option',{name:/Richmond City/})).toBeVisible()
  await expect(page.getByRole('option',{name:/Richmond County/})).toBeVisible()
  await input.fill('Richmond County')
  await input.press('ArrowDown')
  await input.press('Enter')
  await expect(heading).toContainText('Richmond County')
  await expect(page).toHaveURL(/division=079/)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  await page.goto('/?view=peers&a=51600')
  await expect(heading).toContainText('Fairfax County')
})

test('Attendance review follows division, history, missing roster and keyboard selection',async({page})=>{
  await page.goto('/?view=peers&division=003')
  const card=page.locator('.investigation')
  await expect(card).toContainText('Elevated chronic absenteeism')
  await expect(card).toContainText('Persistent across 2023–24 and 2024–25')
  await expect(card).toContainText('27.3%')
  await expect(card).toContainText('Break down chronic absenteeism by school and grade.')
  await expect(card.locator('a').first()).toHaveAttribute('href',/alleghany/)
  await page.setViewportSize({width:390,height:844})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390)
  const picker=page.getByRole('combobox',{name:'School division'})
  for(const [name,message] of [['Lee County','No gap met the review rule'],['Fairfax County','Not enough comparable data']]){
    await picker.fill(name)
    await picker.press('ArrowDown')
    await picker.press('Enter')
    await expect(card).toContainText(message)
    await expect(card).not.toContainText('Break down')
  }
  await expect(card).toContainText('Trend not assessed.')
  await page.goBack()
  await expect(card).toContainText('No gap met the review rule')
  await page.goBack()
  await expect(card).toContainText('27.3%')
})

test('Peer tab refreshes a cached pre-peer snapshot and survives a stale retry',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  let staleRetry=false
  await page.route('**/data/dashboard.json*',async route=>{
    const response=await route.fetch()
    const data=await response.json()
    if(staleRetry||!route.request().url().includes('refresh=')){
      delete data.locales
      delete data.sources.edge
    }
    await route.fulfill({response,json:data})
  })
  await page.goto('/?a=51105')
  await page.getByRole('button',{name:'Peer Comparison'}).click()
  await expect(page.locator('.peer-scroll tbody tr')).toHaveCount(8)
  staleRetry=true
  await page.goto('/?view=peers&division=052')
  await expect(page.locator('.peer-warning')).toContainText('could not be refreshed')
  await expect(page.locator('.peer-table')).toContainText('$18,771')
  staleRetry=false
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.locator('.peer-scroll tbody tr')).toHaveCount(8)
  expect(errors).toEqual([])
})
