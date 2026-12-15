"""Build validated Virginia-only assets from public source files in .data-cache."""

from html.parser import HTMLParser
from pathlib import Path
from zipfile import ZipFile
from io import BytesIO
import csv
from collections import defaultdict, Counter
import json
import hashlib
import re
import sys
from html import unescape

from fetch_sources import CACHE, PROFILE, ROOT, SOURCES

if (CACHE / 'python').exists():
    sys.path.insert(0, str(CACHE / 'python'))

from pypdf import PdfReader
import shapefile

OUT = ROOT / 'public' / 'data'
YEARS = range(2022, 2026)
MONEY_PATTERN = r'\d[\d,]*(?:\.\d+)?'
ROW_START = re.compile(r'^\s*(\d{3}|State\s*7?)\s*([A-Za-z].+?|)\s+(\d[\d,]*\.\d{2})\s+(.+)$', re.I)


def number(value):
    value = value.strip().replace(',', '').replace('%', '')
    return float(value) if re.fullmatch(r'-?(?:\d+\.?\d*|\.\d+)', value) else None


def name_key(name):
    name = re.sub(r'\bpublic (?:school division|schools)\b|\bpublic school system\b|\b(city|county) of\b', '', name.lower())
    return re.sub('[^a-z0-9]', '', name)


def parse_funding(year):
    path = CACHE / f'finance-{year}.pdf'
    if not path.exists():
        return {}, {}
    rows, names = {}, {}
    for page in PdfReader(path).pages:
        for line in page.extract_text().splitlines():
            match = ROW_START.match(line)
            if not match:
                continue
            code, name, adm, remaining = match.groups()
            code = 'VA' if code.lower().startswith('state') else code
            values = [number(x) for x in re.findall(MONEY_PATTERN, remaining)]
            if len(values) != 10:
                print(f'Skipped ambiguous FY {year} row: {line[:180]}', flush=True)
                continue
            local, local_p, state, state_p, tax, tax_p, federal, federal_p, total, total_p = values
            denominator = number(adm)
            if abs(local + state + tax + federal - total) > 4:
                raise ValueError((year, code, name, values, 'sources do not reconcile'))
            if any(abs(raw / denominator - published) > 1.05 for raw, published in [(local, local_p), (state, state_p), (tax, tax_p), (federal, federal_p), (total, total_p)]):
                raise ValueError((year, code, name, values, 'per-pupil figures do not reconcile'))
            rows[code] = {'adm': denominator, 'local': int(local), 'state': int(state), 'salesTax': int(tax), 'federal': int(federal), 'total': int(total)}
            names[code] = re.sub(r'\s*6$', '', name).strip()
    assert 'VA' in rows and len(rows) >= 126, (year, len(rows))
    for field in ('adm', 'local', 'state', 'salesTax', 'federal', 'total'):
        diff = sum(row[field] for code, row in rows.items() if code != 'VA') - rows['VA'][field]
        assert abs(diff) < (0.8 if field == 'adm' else 150), (year, field, diff)
    print(f'FY {year}: {len(rows)-1} reporting units, reconciled to the published statewide total', flush=True)
    return rows, names


class Tables(HTMLParser):
    def __init__(self, markup):
        super().__init__(convert_charrefs=True)
        self.tables = []
        self.table = None
        self.row = None
        self.cell = None
        self.feed(markup)

    def handle_starttag(self, tag, attrs):
        if tag == 'table':
            self.table = []
        elif self.table is not None and tag == 'tr':
            self.row = []
        elif self.row is not None and tag in ('td', 'th'):
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ('td','th') and self.cell is not None and self.row is not None:
            self.row.append(' '.join(''.join(self.cell).split()))
            self.cell = None
        elif tag == 'tr' and self.row is not None:
            self.table.append(self.row)
            self.row = None
        elif tag == 'table' and self.table is not None:
            self.tables.append(self.table)
            self.table = None


def obs(value):
    amount = number(value)
    if amount is not None:
        return {'value': amount}
    if '<' in value or '>' in value:
        return {'status': 'suppressed'}
    return {'status': 'not applicable' if value.strip() == '-' else 'unavailable'}


def fraction(top, bottom):
    numerator, denominator = number(top), number(bottom)
    if '<' in top or '<' in bottom or '>' in top or '>' in bottom:
        result = {'status':'suppressed'}
    elif numerator is None or not denominator or numerator > denominator:
        result = {'status':'unavailable'}
    else:
        result = {'value': round(numerator / denominator * 100, 4), 'numerator': numerator}
    if denominator is not None:
        result['denominator'] = denominator
    return result


def parse_profile(path, is_state=False):
    markup = path.read_text(encoding='utf-8')
    if is_state:
        code, name = 'VA', 'Virginia'
    else:
        match = re.search(r'itemprop="divisionNumber">(\d+)', markup)
        if not match:
            raise ValueError(f'Missing division identifier in {path.name}')
        code = match[1].zfill(3)
        name = unescape(re.search(r'itemprop="department">([^<]+)', markup)[1])
    url = PROFILE + ('/virginia-state-quality-profile' if is_state else '/divisions/' + path.stem)
    relevant = ('Grade 3 English Reading Performance', 'Grade 5 Mathematics Performance', 'Status of Students After Four Years', 'On-Time Graduation Rate', 'FGI cohort year', 'Absenteeism by Subgroup', 'Career and Technical Education')
    tables = Tables(''.join(table for table in re.findall(r'<table\b.*?</table>', markup, re.S | re.I) if any(word in table for word in relevant))).tables
    observations = {}
    for key, title in [('reading', 'Grade 3 English Reading Performance'), ('math', 'Grade 5 Mathematics Performance')]:
        for table in tables:
            position = next((i for i,row in enumerate(table) if row and row[0] == title),None)
            if position is None:
                continue
            block = table[position:]
            row = next((r for r in block if r and r[0] == 'All Students'), [])
            observations[key] = {year[-4:]: obs(row[index]) for index, year in zip(range(3, len(row), 4), block[0][1:]) if re.fullmatch(r'20\d\d-20\d\d', year)}
            break
    graduation = re.search(r'var chartFourYearData\s*=\s*(\{[^;]*\});', markup)
    if graduation:
        labels = re.search(r"\[\s*['\"]x['\"]\s*,([^\]]+)\]", markup[graduation.end():graduation.end()+6500])
        periods = re.findall(r'20\d{2}-(20\d{2})', labels[1]) if labels else []
        series = json.loads(graduation[1]).get('5', [])
        if series and len(periods) == 3:
            wanted = next((row for row in series if row[0] == ('State' if is_state else 'Division')), series[0])
            observations['graduation'] = {year:obs(str(value)) for year,value in zip(periods, wanted[1:])}
            for table in tables:
                if not any('On-Time Graduation Rate' in cell for row in table[:3] for cell in row):
                    continue
                row = next((r for r in table if r and r[0] == 'All Students'), [])
                if len(row) >= 3 and observations['graduation'].get(periods[-1], {}).get('value') is not None:
                    counts = fraction(row[2], row[1])
                    if abs(counts.get('value', -999) - observations['graduation'][periods[-1]]['value']) < 0.55:
                        observations['graduation'][periods[-1]].update({k:v for k,v in counts.items() if k != 'value'})
                break
    for table in tables:
        if not table or not table[0]:
            continue
        first = ' '.join(table[0])
        cohort = next((' '.join(row) for row in table[:4] if 'FGI cohort year' in ' '.join(row)), '')
        headers = ' '.join(' '.join(row) for row in table[:4])
        if cohort:
            years = re.findall('20[0-9]{2}', cohort)
            row = next((r for r in table if len(r)>=(4 if is_state else 5) and r[0] == 'All Students' and (is_state or r[1] == 'Division')), [])
            if row and len(years)>=2:
                offset = 1 if is_state else 2
                observations['postsecondary'] = {years[1]: fraction(row[offset+1], row[offset])}
        if 'Absenteeism by Subgroup' in first and 'attendance' not in observations:
            row = next((r for r in table if r and r[0] == 'All Students'), [])
            values = {}
            for i, year in enumerate(re.findall(r'20\d{2}-20\d{2}', headers)):
                if len(row) <= 2 + 2*i:
                    continue
                low, high = row[1+2*i], row[2+2*i]
                denominator = (number(low) or 0) + (number(high) or 0)
                values[year[-4:]] = fraction(high, str(denominator)) if number(low) is not None else obs(low)
            if values:
                observations['attendance'] = values
        if table[0][0] == 'Career and Technical Education':
            for row in table:
                if row and row[0] == 'Students Earning One or More Credentials':
                    observations['credentials'] = {y:obs(v) for y,v in zip(re.findall(r'20\d{2}-(20\d{2})', headers), row[1 if is_state else 2:])}
                    break
    if code == '137':
        # Lexington enrolls K–8. Its high school students attend Rockbridge County under a tuition agreement.
        observations['graduation'] = {year: {'status':'not applicable'} for year in observations.get('graduation',{})}
        observations['postsecondary'] = {'2023': {'status':'not applicable'}}
    return code, {'name':name,'url':url,'observations':observations}


def round_coords(value):
    return [round_coords(v) for v in value] if not isinstance(value, (int, float)) else round(value, 5)


def make_geography(divisions):
    divisions_by_name = {name_key(item['name']):code for code,item in divisions.items()}
    alternate = {'51005':'003','51580':'003','51595':'040','51600':'029','51830':'131','51095':'131','51685':'144','51775':'790','51163':'081'}
    alternate = {key:value for key,value in alternate.items() if value in divisions}
    joint = {'51600':'029','51595':'040','51095':'131'}
    places, features = [], []
    with ZipFile(CACHE / 'county.zip') as archive:
        base = next(path[:-4] for path in archive.namelist() if path.endswith('.shp'))
        reader = shapefile.Reader(shp=BytesIO(archive.read(base+'.shp')), shx=BytesIO(archive.read(base+'.shx')), dbf=BytesIO(archive.read(base+'.dbf')), encoding='latin1')
        for index, record in enumerate(reader.iterRecords()):
            geoid = record['GEOID']
            if not geoid.startswith('51'):
                continue
            city = int(geoid[2:]) >= 500
            short = record['NAME']
            type_name = 'Independent city' if city else 'County'
            name = f'City of {short}' if city else f'{short} County'
            keys = [name_key(short + (' City' if city else ' County')), name_key(short)]
            division = next((divisions_by_name[key] for key in keys if key in divisions_by_name), alternate.get(geoid))
            if not division:
                raise ValueError(f'Unmapped locality {geoid} {name}, keys={keys}')
            place = {'id':geoid,'name':name,'type':type_name,'division':division}
            if geoid in joint:
                place['finance'] = joint[geoid]
            if geoid == '51193':
                place['additional'] = ['202']
            if geoid == '51101':
                place['additional'] = ['207']
            places.append(place)
            geo = reader.shape(index).__geo_interface__
            features.append({'type':'Feature','id':geoid,'properties':{'name':name},'geometry':{'type':geo['type'],'coordinates':round_coords(geo['coordinates'])}})
    places.sort(key=lambda item: item['name'])
    assert len(places) == 133 and len({p['id'] for p in places}) == 133
    return places, {'type':'FeatureCollection','features':features}


def import_poverty(divisions, finance, places):
    indexed = {name_key(item['name']):code for code,item in divisions.items()}
    indexed.update({name_key('Colonial Beach Town'):'202', name_key('West Point Town'):'207'})
    explicit = {'fairfaxcity':'51600','emporiacity':'51595','jamescitycounty':'51095','williamsburgcity':'51830'}
    local_codes = {place['id']:place for place in places}
    weights = {}
    geographic = {}
    state_children, state_poverty = 0, 0
    for line in (CACHE / 'saipe-0.asset').read_text().splitlines():
        entry = re.match(r'^51 (\d{5}) (.*?)\s+(\d+)\s+(\d+)\s+(\d+)\s+sd24-va', line)
        if not entry:
            continue
        lea, name, population, children, poverty = entry.groups()
        children, poverty = int(children), int(poverty)
        code = indexed.get(name_key(name))
        named = name_key(name)
        if not code and named not in explicit:
            print(f'SAIPE outside normalized division names: {name}', flush=True)
            continue
        if not children:
            continue
        record = {'2024':fraction(str(poverty),str(children))}
        if named in explicit:
            geoid = explicit[named]
            geographic[geoid] = (children,poverty)
            divisions.setdefault('local:'+geoid,{'name':local_codes[geoid]['name'],'observations':{}})['observations']['poverty'] = record
        else:
            divisions[code]['observations']['poverty'] = record
            divisions[code]['leaId'] = '51'+lea
        state_children += children
        state_poverty += poverty
        if code in finance:
            weights[code] = {'enrollment':finance[code]['adm'], 'children':children, 'poverty':poverty}
    for primary, geoids in [('029',('51600',)), ('040',('51595',)), ('131',('51095','51830'))]:
        if primary not in finance or not all(geoid in geographic for geoid in geoids):
            weights.pop(primary,None)
            continue
        if primary != '131' and primary not in weights:
            continue
        weight = weights.setdefault(primary, {'enrollment': finance[primary]['adm'], 'children':0,'poverty':0})
        for geoid in geoids:
            children,poverty = geographic[geoid]
            weight['children'] += children
            weight['poverty'] += poverty
    if state_children:
        divisions['VA']['observations']['poverty'] = {'2024':fraction(str(state_poverty),str(state_children))}
    return weights


def import_lci(places, divisions, finance_names):
    source = CACHE/'lci-house.pdf'
    if not source.exists():
        return
    known = {}
    for place in places:
        alias = name_key(place['name'])
        if place['type']=='County':
            alias = alias.removesuffix('county')
        else:
            alias += 'city'
        known[alias] = 'local:'+place['id']
        known.setdefault(alias.removesuffix('city'), 'local:'+place['id'])
    substitutions = {'alleghanyh':'alleghany','charlottesvl':'charlottesvillecity','colheights':'colonialheightscity','fredercksbrg':'fredericksburgcity','harrisonbrg':'harrisonburgcity','manassaspk':'manassasparkcity','newptnews':'newportnewscity','southamptn':'southampton','westmorelnd':'westmoreland','vabeach':'virginiabeachcity','colonialbch':'colonialbeach','colbeach':'colonialbeach','kingqueen':'kingandqueen','northamptn':'northampton','northmblnd':'northumberland','predward':'princeedward','prgeorge':'princegeorge','prwilliam':'princewilliam','rappahannck':'rappahannock'}
    lookup = {p['id']:p['name'] for p in places}
    count = 0
    for page in PdfReader(source).pages[-2:]:
        section = 'county'
        for line in page.extract_text().splitlines():
            if line.strip()=='Cities': section = 'city'
            if line.strip()=='Towns': section = 'town'
            match = re.match(r'^(.+?)\s+(\.\d{4})\s+(\.\d{4})\s*$', line)
            if not match:
                continue
            name, prior, current = match.groups()
            clean = name_key(name)
            target = substitutions.get(clean,clean)
            if section=='city' and not target.endswith('city') and target+'city' in known:
                target += 'city'
            code = known.get(target)
            if target=='colonialbeach': code = '202'
            if target=='westpoint': code = '207'
            if not code:
                print(f'Unmatched LCI name: {name}', flush=True)
                continue
            item = divisions.setdefault(code,{'name':lookup.get(code.removeprefix('local:'),finance_names.get(code,name)),'observations':{}})
            item['observations']['lci'] = {'2025':obs(prior),'2027':obs(current)}
            count += 1
    print(f'LCI: parsed {count} named rows', flush=True)


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')


def district_locales(divisions, finance):
    """Join 2024-25 directory state IDs to the EDGE district LOCALE field."""
    directory = defaultdict(list)
    edge = defaultdict(list)
    with ZipFile(CACHE/'ccd.zip') as archive:
        rows = archive.read('ccd_lea_029_2425_w_1a_073025.csv').decode('latin1').splitlines()
        for r in csv.DictReader(rows):
            if r['ST'] == 'VA' and r['SCHOOL_YEAR'] == '2024-2025':
                directory[r['ST_LEAID'].removeprefix('VA-')].append(r['LEAID'])
    with ZipFile(CACHE/'edge.zip') as archive:
        # Headerless TXT follows the accompanying DBF field order.
        dbf = archive.read('Shapefiles_LEA/EDGE_GEOCODE_PUBLICLEA_2425.dbf')
        fields = [dbf[i:i+11].strip(b'\0').decode() for i in range(32, 32*35, 32)]
        rows = archive.read('EDGE_GEOCODE_PUBLICLEA_2425.TXT').decode('latin1').splitlines()
        for line in rows:
            row = dict(zip(fields, line.split('|')))
            if row['STATE'] == 'VA' and row['SCHOOLYEAR'] == '2024-2025':
                edge[row['LEAID']].append(row['LOCALE'])
    ids = sorted(set(finance) - {'VA'})
    frequencies = Counter(lea for key in ids for lea in directory[key])
    matches, issues = {}, {}
    for code in ids:
        keys = directory[code]
        if len(keys) != 1 or frequencies[keys[0]] != 1:
            issues[code] = 'Missing or ambiguous CCD ID'
            continue
        lea = keys[0]
        if divisions[code].get('leaId', lea) != lea:
            issues[code] = 'Census ID conflict'
            continue
        locales = edge[lea]
        if len(locales) != 1 or not re.fullmatch('[1-4][1-3]', locales[0]):
            issues[code] = 'Missing, invalid or ambiguous EDGE locale'
            continue
        matches[code] = {'leaId':lea, 'code':locales[0]}
    print('District locale coverage', len(matches), '/', len(ids), 'exceptions', issues)
    if not matches:
        raise ValueError('No verified district locales')
    return matches, issues


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    funding, finance_names = {}, {}
    for year in YEARS:
        rows, names = parse_funding(year)
        if rows:
            funding[str(year)] = rows
            finance_names.update(names)
    divisions = dict(parse_profile(path) for path in sorted((CACHE/'profiles').glob('*.html')))
    state, profile = parse_profile(CACHE/'state.html', True)
    divisions[state] = profile
    places, geometry = make_geography(divisions)
    weights = import_poverty(divisions, funding['2025'], places)
    import_lci(places, divisions, finance_names)
    sources = {
        'finance': {'name':'VDOE Table 15 · Operating expenditures','url':SOURCES['finance-2025.pdf'],'coverage':'FY 2022–2025 · public copies of the actual Table 15 reports'},
        'profiles': {'name':'VDOE School Quality Profiles','url':PROFILE+'/virginia-divisions','coverage':'Published division and statewide series · school years and cohorts vary'},
        'saipe': {'name':'U.S. Census Bureau · SAIPE','url':SOURCES['saipe.html'],'coverage':'2024 school district estimates'},
        'geography': {'name':'U.S. Census Bureau · Cartographic Boundary Files','url':'https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.2025.html','coverage':'2025 county-equivalents, 1:500,000'},
        'lci': {'name':'Virginia House Appropriations · Composite Index','url':SOURCES['lci-house.pdf'],'coverage':'2024–26 and 2026–28 biennial index comparison, appendix'},
    }
    write_json(OUT/'virginia.geojson', geometry)
    locales, issues = district_locales(divisions, funding['2025'])
    sources['edge'] = {'name':'NCES EDGE Public School District File','coverage':'2024–25 district locale','url':SOURCES['edge.zip']}
    sources['ccd'] = {'name':'NCES CCD district directory','coverage':'2024–25 state and federal division IDs','url':SOURCES['ccd.zip']}
    write_json(OUT/'dashboard.json', {'places':places,'funding':funding,'financeNames':finance_names,'divisions':divisions,'sources':sources,'weights':weights,'locales':locales})
    assets = []
    for name,url in SOURCES.items():
        path = CACHE/name
        if path.exists() and name in ('edge.zip','ccd.zip','county.zip','state.html','index.html','saipe.html','lci-house.pdf',*(f'finance-{y}.pdf' for y in YEARS)):
            assets.append({'cacheFile': name, 'url':url,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()})
    poverty_file = CACHE/'saipe-0.asset'
    assets.append({'cacheFile':poverty_file.name,'url':'https://www2.census.gov/programs-surveys/saipe/datasets/2024/2024-school-districts/sd24-va.txt','sha256':hashlib.sha256(poverty_file.read_bytes()).hexdigest()})
    counts = {}
    for item in divisions.values():
        for metric, records in item['observations'].items():
            for year, record in records.items():
                slot = counts.setdefault(metric,{}).setdefault(year,{'available':0,'suppressed':0,'unavailable':0,'not applicable':0})
                slot['available' if 'value' in record else record.get('status', 'unavailable')] += 1
    write_json(OUT/'manifest.json', {'assets':assets,'localeMatched':len(locales),'localeIssues':issues,'fundingUnits':{year:len(rows)-1 for year,rows in funding.items()},'places':len(places),'profiles':sum(bool(d.get('url')) for code,d in divisions.items() if code!='VA'),'recordsByMeasure':counts,'scenarioMatchedUnits':len(weights)})
    print('Coverage:', json.dumps(counts), 'scenario units:', len(weights), flush=True)


if __name__ == '__main__':
    main()
