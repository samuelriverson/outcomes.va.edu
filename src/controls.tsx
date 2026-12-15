import { useState } from 'react'
import { Button, ComboBox, Input, Label, ListBox, ListBoxItem, Popover } from 'react-aria-components'
import { searchPlaces, type Place } from './model'

const paths = {
  search: <><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4.5 4.5"/></>,
  chevron: <path d="m6 9 6 6 6-6"/>,
  arrow: <><path d="M5 12h13"/><path d="m13 7 5 5-5 5"/></>,
  external: <><path d="M7 17 17 7M8 7h9v9"/></>,
  scatter: <><path d='M3 3v18h18M6 16l14-11'/><circle cx='8' cy='9' r='1'/><circle cx='17' cy='14' r='1'/></>,
  map: <path d="m3 5 6-2 6 2 6-2v15l-6 2-6-2-6 2zM9 3v15m6-13v15"/>,
  sliders: <><path d="M5 4v5m0 4v7M12 4v9m0 4v3M19 4v2m0 4v10M3 9h4m3 8h4m3-11h4"/></>,
  book: <><path d="M4 5a3 3 0 0 1 3-3h13v19H7a3 3 0 0 1 0-6h13M4 5v13M8 7h8m-8 4h6"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  close: <path d="m6 6 12 12M18 6 6 18"/>,
  swap: <path d="M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4"/>,
  link: <path d="m10 13 4-4M8 15l-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m5 1 1-1a3 3 0 0 0-4-4l-4 4m6 0a3 3 0 0 1 0 4l-4 4"/>,
  download: <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/></>,
  layers: <><path d="m12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5M3 16l9 5 9-5"/></>,
  compare: <path d="M4 6h16M4 18h16M8 3v6m8 6v6"/>,
}

export function Icon({name, size=18}: {name: keyof typeof paths; size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export function PlacePicker({places, place, label, onSelect, onClear, autoFocus=false}: {
  places: Place[]; place?: Place; label: string; onSelect: (id: string) => void; onClear?: () => void; autoFocus?: boolean
}) {
  const [query,setQuery] = useState(place?.name || '')
  const matches = searchPlaces(places, query === place?.name ? '' : query)
  return <div className="picker-wrap">
    <ComboBox items={matches} selectedKey={place?.id ?? null} inputValue={query}
      onInputChange={setQuery} onSelectionChange={key => { if (key !== null) onSelect(String(key)) }} menuTrigger="input">
      <Label>{label}</Label>
      <div className="picker-field">
        <Icon name="search" size={17}/>
        <Input placeholder="Search county or city" autoFocus={autoFocus}/>
        <Button aria-label="Show localities" className="icon-button"><Icon name="chevron" size={16}/></Button>
      </div>
      <Popover className="picker-popover" offset={7}>
        <ListBox className="picker-list" renderEmptyState={() => <span className="picker-empty">No localities match this search.</span>}>
          {(item: Place) => <ListBoxItem id={item.id} textValue={item.name} className="picker-option">
            <span>{item.name}</span><small>{item.type}</small>
          </ListBoxItem>}
        </ListBox>
      </Popover>
    </ComboBox>
    {place && onClear && <button className="clear-picker icon-button" type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={onClear}><Icon name="close" size={14}/></button>}
  </div>
}

export function downloadCsv(name: string, records: (string | number | undefined)[][]) {
  const csv = records.map(row => row.map(value => `"${String(value ?? '').replaceAll('"','""')}"`).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
