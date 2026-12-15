export type Status = 'available' | 'suppressed' | 'unavailable' | 'not applicable'
export type Observation = { value?: number; numerator?: number; denominator?: number; status?: Status; source?: string }
export type Funding = { adm: number; local: number; state: number; salesTax: number; federal: number; total: number }
export type History<T> = Record<string, T>
export type Place = { id: string; name: string; type: 'County' | 'Independent city'; division: string; additional?: string[]; finance?: string }
export type Division = { name: string; url?: string; observations: Partial<Record<MetricId, History<Observation>>> }
export type Dataset = {
  places: Place[];
  funding: History<Record<string, Funding>>;
  divisions: Record<string, Division>;
  financeNames: Record<string, string>;
  sources: Record<string, { name: string; url: string; coverage: string }>;
  locales?: Record<string,{leaId:string;code:string}>;
  weights?: Record<string, { enrollment: number; poverty: number; children: number }>;
}

type Format = 'dollar' | 'per pupil' | 'percent' | 'count' | 'index'
export type Metric = { id: string; label: string; format: Format; group: 'Funding' | 'Student outcomes' | 'Student context'; definition: string; source: string }
export const metrics = {
  spending: {label:'Operating spending per pupil',format:'per pupil',group:'Funding',definition:'Total operating spending divided by end-of-year average daily membership (ADM).',source:'finance'},
  total: {label:'Total operating spending',format:'dollar',group:'Funding',definition:'Operating spending from local, state and federal sources. Excludes capital outlay and debt service.',source:'finance'},
  local: {label:'Local spending per pupil',format:'per pupil',group:'Funding',definition:'Operating spending supported by local sources per pupil.',source:'finance'},
  state: {label:'State spending per pupil',format:'per pupil',group:'Funding',definition:'Operating spending supported by state sources, including state retail sales and use tax, per pupil.',source:'finance'},
  federal: {label:'Federal spending per pupil',format:'per pupil',group:'Funding',definition:'Operating spending supported by federal sources per pupil.',source:'finance'},
  graduation: {label:'On-time graduation',format:'percent',group:'Student outcomes',definition:'Share of the adjusted cohort earning a Virginia-recognized diploma on time under the state definition.',source:'profiles'},
  reading: {label:'Grade 3 reading',format:'percent',group:'Student outcomes',definition:'All-student grade 3 reading Standards of Learning (SOL) pass rate.',source:'profiles'},
  math: {label:'Grade 5 math',format:'percent',group:'Student outcomes',definition:'All-student grade 5 mathematics Standards of Learning (SOL) pass rate.',source:'profiles'},
  postsecondary: {label:'College enrollment within 16 months',format:'percent',group:'Student outcomes',definition:'Recorded postsecondary enrollment within 16 months among eligible graduates. The reporting cohort includes Standard, Advanced Studies and IB diplomas.',source:'profiles'},
  attendance: {label:'Chronic absenteeism',format:'percent',group:'Student outcomes',definition:'Published VDOE profile measure. Divides students absent 10% or more of the school year by the reported attendance population.',source:'profiles'},
  credentials: {label:'Students earning a CTE credential',format:'count',group:'Student outcomes',definition:'Students earning one or more published career and technical education credentials.',source:'profiles'},
  enrollment: {label:'Average daily membership',format:'count',group:'Student context',definition:'End-of-year ADM used in the Table 15 operating expenditure calculation.',source:'finance'},
  poverty: {label:'School-age poverty estimate',format:'percent',group:'Student context',definition:'Estimated share of resident children ages 5–17 in families in poverty. The Census estimate describes district geography.',source:'saipe'},
  lci: {label:'Local Composite Index',format:'index',group:'Student context',definition:'VDOE’s measure of local ability to pay the costs of the Standards of Quality.',source:'lci'},
} as const satisfies Record<string, Omit<Metric, 'id'>>

export type MetricId = keyof typeof metrics
export const metricList = Object.entries(metrics).map(([id, item]) => ({ id: id as MetricId, ...item }))
export const isFinance = (metric: MetricId) => metrics[metric].source === 'finance'
export const stateAmount = (funding: Funding) => funding.state + funding.salesTax
export const money = new Intl.NumberFormat('en-US', {style:'currency',currency:'USD',maximumFractionDigits:0})
export const number = new Intl.NumberFormat('en-US', {maximumFractionDigits:1})
export const statusText: Record<Status, string> = {available:'Available',suppressed:'Suppressed',unavailable:'Unavailable','not applicable':'Not applicable'}

export function formatValue(id: MetricId, value: number) {
  const format = metrics[id].format
  if (format === 'dollar' || format === 'per pupil') return money.format(value)
  if (format === 'percent') return `${number.format(value)}%`
  if (format === 'index') return value.toFixed(4)
  return number.format(value)
}

export function sourceValue(funding: Funding, metric: MetricId): number | undefined {
  switch (metric) {
    case 'spending': return funding.total / funding.adm
    case 'total': return funding.total
    case 'local': return funding.local / funding.adm
    case 'state': return stateAmount(funding) / funding.adm
    case 'federal': return funding.federal / funding.adm
    case 'enrollment': return funding.adm
    default: return undefined
  }
}

export function schoolYear(year: string) {
  return `${Number(year) - 1}–${year.slice(2)}`
}

export function labelYear(metric: MetricId, year: string) {
  if (isFinance(metric)) return `FY ${year}`
  if (metric === 'lci') return `FY ${year}–${String(Number(year) + 1).slice(2)}`
  return metric === 'poverty' ? year : schoolYear(year)
}

export function financeKey(place: Place, year: string, override?: string) {
  const division = override || place.division
  if (override) return override
  if (place.id === '51580' && Number(year) <= 2022) return '107'
  return place.finance || division
}

export function getRecord(data: Dataset, place: Place | undefined, metric: MetricId, year: string, override?: string) {
  const locality = place && !override && (metric === 'lci' || metric === 'poverty') && data.divisions[`local:${place.id}`]?.observations[metric] ? `local:${place.id}` : undefined
  const id = isFinance(metric) ? (place ? financeKey(place, year, override) : 'VA') : (locality || override || place?.division || 'VA')
  const observation: Observation = isFinance(metric)
    ? { value: data.funding[year]?.[id] ? sourceValue(data.funding[year][id], metric) : undefined }
    : data.divisions[id]?.observations[metric]?.[year] || {}
  const status = observation.value !== undefined ? 'available' as const : observation.status || 'unavailable'
  const baselineName = isFinance(metric) && id === '003' && Number(year) <= 2022 ? 'Alleghany County' : data.financeNames[id]
  const name = id === 'VA' ? 'Virginia' : (isFinance(metric) ? baselineName : data.divisions[id]?.name) || place?.name || 'Virginia'
  return { ...observation, status, id, name, year }
}

export type RecordValue = ReturnType<typeof getRecord>

export function yearsFor(data: Dataset, id: MetricId) {
  if (isFinance(id)) return Object.keys(data.funding).sort().reverse()
  return [...new Set(Object.values(data.divisions).flatMap(division => Object.keys(division.observations[id] || {})))].sort().reverse()
}

const polarity:Record<MetricId,number>={
  spending:1,total:1,local:1,state:1,federal:1,reading:1,math:1,graduation:1,
  postsecondary:1,attendance:-1,credentials:0,enrollment:0,poverty:0,lci:0
}
export function comparison(id:MetricId, self:RecordValue, other?:RecordValue){
  if(!other || self.status!=='available'||other.status!=='available'||self.value===undefined||other.value===undefined||
    !Number.isFinite(self.value)||!Number.isFinite(other.value)) return {}
  if(self.year!==other.year) return {reason:'Different years'}
  if(self.id===other.id) return {reason:'Shared result'}
  const format=metrics[id].format
  const scale=format==='index'?10000:format==='percent'||format==='count'?10:1
  const rounded=(x:number)=>Number(formatValue(id,x).replace(/[$,%]/g,''))
  const gap=(Math.round(rounded(self.value)*scale)-Math.round(rounded(other.value)*scale))/scale
  const sign=gap>0?'+':gap<0?'−':''
  const magnitude=format==='percent'?number.format(Math.abs(gap))+' pp':formatValue(id,Math.abs(gap))
  const score=polarity[id]*gap
  return {gap,text:sign+magnitude,tone:score>0?'gain':score<0?'loss':'neutral'}
}

const clean = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim()
export function searchPlaces(places: Place[], query: string) {
  const term = clean(query)
  const score = (place: Place) => {
    const full = clean(place.name)
    const alternate = full.replace(/^city of /,'') + (place.type === 'Independent city' ? ' city' : '')
    if (!term || full === term || alternate === term) return 0
    if (full.startsWith(term) || alternate.startsWith(term)) return 1
    if (term.split(' ').every(part => full.includes(part) || alternate.includes(part))) return 2
    return 3
  }
  return places.filter(place => score(place) < 3).sort((a,b) => score(a)-score(b) || a.name.localeCompare(b.name))
}

export function allocate(total: number, weights: {id: string; weight: number}[]) {
  const amount = Math.max(0, Math.round(total))
  const eligible = weights.filter(item => Number.isFinite(item.weight) && item.weight > 0)
  const sum = eligible.reduce((count, item) => count + item.weight, 0)
  const quotas = eligible.map(item => ({ id:item.id, raw:amount * item.weight / sum }))
  quotas.sort((a,b) => (b.raw % 1)-(a.raw % 1) || a.id.localeCompare(b.id))
  const remainder = amount - quotas.reduce((count, item) => count + Math.floor(item.raw), 0)
  return Object.fromEntries(quotas.map((item,index) => [item.id, Math.floor(item.raw) + Number(index < remainder)]))
}
