import { useMapView } from './useMapView'
import { useId, useMemo } from 'react'
import { geoConicConformal, geoPath } from 'd3-geo'
import type { FeatureCollection, Geometry } from 'geojson'
import { formatValue, metrics, money, statusText, type MetricId, type Place } from './model'
import { Icon } from './controls'

export type Boundary = FeatureCollection<Geometry, {name: string}>
type MapDatum = {value?: number; status: string}
const colors = ['#e5eee5', '#c1d8c8', '#8ab9aa', '#5c9b90', '#367f79', '#21625f', '#164b4b']
const fundingThresholds = [13000,15000,17000,19000,22000,26000]

function thresholdsFor(metric: MetricId, data: Record<string, MapDatum>) {
  if (metric === 'spending') return fundingThresholds
  if (metrics[metric].format === 'percent') return [25,40,55,70,85,95]
  if (metric === 'lci') return [0.15,0.25,0.35,0.45,0.55,0.7]
  const sorted = Object.values(data).flatMap(item => item.value === undefined ? [] : [item.value]).sort((a,b) => a-b)
  return colors.slice(1).map((_, i) => sorted[Math.floor((sorted.length - 1)*(i+1)/colors.length)] ?? i)
}

export function StateMap({ geography, places, data, scaleValues, metric, activeA, activeB, picking, onPick, year }: {
  geography: Boundary; places: Place[]; data: Record<string,MapDatum>; scaleValues: Record<string,MapDatum>; metric: MetricId;
  activeA?: string; activeB?: string; picking: boolean; onPick: (id: string) => void; year: string;
}) {
  const {view,hover,setHover,events,dragging,shift,zoomBy,reset}=useMapView()
  const pattern = useId()
  const zoom=view.k
  const placeById = useMemo(() => Object.fromEntries(places.map(place => [place.id,place])),[places])
  const paths = useMemo(() => {
    const projection = geoConicConformal().parallels([36.75,39]).rotate([79.2,0]).fitExtent([[28,24],[836,416]],geography)
    const draw = geoPath(projection).digits(2)
    return {
      areas: geography.features.map(feature => ({ id:String(feature.id), path:draw(feature), center:draw.centroid(feature) })),
      labels: (['Winchester','Richmond','Roanoke','Virginia Beach','Chesapeake','Bristol'] as const).flatMap(name => {
        const spot = {'Winchester':[-78.16,39.18], 'Richmond':[-77.44,37.54], 'Roanoke':[-79.94,37.27], 'Virginia Beach':[-75.98,36.84], 'Chesapeake':[-76.42,36.67], 'Bristol':[-82.19,36.61]}[name]
        const point = projection(spot as [number,number])
        return point ? [{name,point}] : []
      }),
    }
  },[geography])
  const thresholds = useMemo(() => thresholdsFor(metric,scaleValues),[metric,scaleValues])
  const missing = (id: string) => data[id]?.status === 'suppressed' ? `url(#${pattern})` : '#e7e7df'
  const fill = (id: string) => {
    const value = data[id]?.value
    if (value === undefined) return missing(id)
    return colors[thresholds.filter(limit => value >= limit).length]
  }
  const hovered = hover && placeById[hover]
  const hoveredDatum = hover ? data[hover] : undefined
  const label = (n: number) => metric === 'spending' ? `$${n/1000}k` : formatValue(metric,n)

  return <section className="panel map-panel" aria-labelledby="map-heading">
    <div className="panel-heading">
      <div><p className="small-label">Statewide map</p><h2 id="map-heading">{metrics[metric].label}</h2></div>
      <span className="quiet-tag">{year}</span>
    </div>
    <div className="map-surface">
      <div className="map-location"><span className="map-dot"/> Virginia{zoom>1 && " · Drag to move"}</div>
      <svg className={'state-map'+(zoom>1?' zoomed':'')+(dragging?' moving':'')} viewBox="0 0 865 440" role="img" aria-label={`${metrics[metric].label} by Virginia locality. Use the locality search for keyboard selection.`} {...events}>
        <defs><pattern id={pattern} width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#eee7d8"/><path d="M0 5 5 0" stroke="#aa9270" strokeWidth="1"/></pattern></defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${zoom})`}>
          {paths.areas.map(area => <path key={area.id} data-locality={area.id} data-testid={`map-${area.id}`} d={area.path || ''} fill={fill(area.id)}
            stroke={hover === area.id ? '#172e2e' : '#f9faf1'} strokeWidth={hover === area.id ? 1.8 : 0.85} vectorEffect="non-scaling-stroke" className="county-shape"
            onPointerEnter={() => !dragging && setHover(area.id)} onClick={() => onPick(area.id)}>
            <title>{placeById[area.id]?.name}</title>
          </path>)}
          <g className="map-labels" aria-hidden="true">{paths.labels.map(({name,point}) => <g key={name} transform={`translate(${point.join(' ')})`}>
            <circle r="2"/><text x="6" y="3">{name}</text>
          </g>)}</g>
          {([['A',activeA,'#102f31'],['B',activeB,'#ab542d']] as const).map(([letter,id,stroke]) => {
            const area = paths.areas.find(a => a.id === id)
            return area ? <g key={letter} pointerEvents="none">
              <path d={area.path || ''} fill="none" stroke="#fffdf4" strokeWidth="5" vectorEffect="non-scaling-stroke"/>
              <path d={area.path || ''} fill="none" stroke={stroke} strokeWidth="2.6" strokeDasharray={letter==='B'?'5 3':undefined} vectorEffect="non-scaling-stroke"/>
              <g transform={`translate(${area.center[0]} ${area.center[1]}) scale(${1/zoom})`}>
                <circle r="11" fill={stroke} stroke="#fffdf4" strokeWidth="1.5"/><text fill="white" textAnchor="middle" dy=".34em" fontSize="11" fontWeight="650">{letter}</text>
              </g>
            </g> : null
          })}
        </g>
      </svg>
      <div className="map-tooltip" aria-hidden="true">{hovered && hoveredDatum && <><strong>{hovered.name}</strong><span>{hoveredDatum.value === undefined ? statusText[hoveredDatum.status as keyof typeof statusText] : formatValue(metric,hoveredDatum.value)}</span></>}</div>
    </div>
    <div className="map-tools" role="group" aria-label="Map controls">
      {zoom>1 && ([['left','←',90,0],['up','↑',0,65],['down','↓',0,-65],['right','→',-90,0]] as const).map(([name,arrow,dx,dy])=>
        <button key={name} type="button" aria-label={'Pan '+name} onClick={()=>shift(dx,dy)}
          disabled={dx>0?view.x>=0:dx<0?view.x<=865*(1-zoom):dy>0?view.y>=0:view.y<=440*(1-zoom)}>{arrow}</button>)}
      <button type="button" aria-label="Reset map view" onClick={reset} disabled={zoom<=1}>↺</button>
      <button type="button" aria-label="Zoom out" onClick={()=>zoomBy(-.22)} disabled={zoom<=1}>−</button>
      <button type="button" aria-label="Zoom in" onClick={()=>zoomBy(.22)} disabled={zoom>=1.65}>+</button>
    </div>
    <div className="map-footer">
      <div className="legend" aria-label={`Map scale ${thresholds.map(label).join(', ')}`}>
        <div className="legend-colors">{colors.map(color => <span style={{background:color}} key={color}/>)}</div>
        <div className="legend-labels">{thresholds.map((value,index) => <span key={index}>{label(value)}</span>)}</div>
      </div>
      <div className="map-notes"><span><i className="missing-key"/>Unavailable</span><span><i className="suppressed-key"/>Suppressed</span></div>
    </div>
    <div className="map-source"><span><Icon name={picking ? 'compare' : 'info'} size={15}/>{picking ? 'Select a second locality on the map.' : 'Select a county or independent city for details.'}</span><span>Census 2025 · VDOE</span></div>
  </section>
}
