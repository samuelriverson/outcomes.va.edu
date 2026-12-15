"""Acquire public files separately from the deterministic local import."""

from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urljoin
from time import sleep
import re

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / '.data-cache'
PROFILE = 'https://schoolquality.virginia.gov'
SOURCES = {
    'edge.zip': 'https://nces.ed.gov/programs/edge/data/EDGE_GEOCODE_PUBLICLEA_2425.zip',
    'ccd.zip': 'https://nces.ed.gov/ccd/Data/zip/ccd_lea_029_2425_w_1a_073025.zip',
    'county.zip': 'https://www2.census.gov/geo/tiger/GENZ2025/shp/cb_2025_us_county_500k.zip',
    'county2024.zip': 'https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_500k.zip',
    'county-atlas.json': 'https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/counties-10m.json',
    'finance-2025.xlsm': 'https://www.doe.virginia.gov/home/showpublisheddocument/77140',
    'finance-2025.pdf': 'https://files-backend.assets.thrillshare.com/documents/asset/uploaded_file/2340/Kqcps/53009c0d-244a-4a40-9299-706c61a699ba/Per-Pupil-Spending-final-fy25-table-15.pdf?disposition=inline',
    **{f'finance-{year}.pdf': f'https://core-docs.s3.us-east-1.amazonaws.com/documents/asset/uploaded_file/2340/kqcps/{5575532-(year-2022)}/Per_Pupil_Spending_final-fy{str(year)[-2:]}-table-15.pdf' for year in (2022, 2023, 2024)},
    'annual.html': 'https://www.doe.virginia.gov/data-policy-funding/data-reports/statistics-reports/superintendent-s-annual-report',
    'sol.html': 'https://www.doe.virginia.gov/data-policy-funding/data-reports/statistics-reports/sol-test-pass-rates-other-results',
    'lci.html': 'https://www.doe.virginia.gov/data-policy-funding/school-finance/budget-grants-management/composite-index-of-local-ability-to-pay',
    'lci-house.pdf': 'https://legacy.hac.virginia.gov/committee/files/2025/11-18-25%20Retreat/V%20-%20Rebenchmarking.pdf',
    'saipe.html': 'https://www.census.gov/data/datasets/2024/demo/saipe/2024-school-districts.html',
    'state.html': PROFILE + '/virginia-state-quality-profile',
    'index.html': PROFILE + '/virginia-divisions',
}


def fetch(name, url):
    path = CACHE / name
    if path.exists():
        return path
    for attempt in range(2):
        try:
            request = Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; VirginiaPublicEducationData/1.0)'})
            with urlopen(request, timeout=24) as response:
                content = response.read()
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(content)
            return path
        except (OSError, TimeoutError) as error:
            if attempt == 0:
                sleep(0.5)
    print(f'Unavailable: {name} ({url})', flush=True)
    return None


class Links(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.anchor = None
        self.feed(path.read_text(encoding='utf-8', errors='replace'))

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.anchor = (dict(attrs).get('href', ''), [])

    def handle_data(self, data):
        if self.anchor:
            self.anchor[1].append(data)

    def handle_endtag(self, tag):
        if tag == 'a' and self.anchor:
            href, parts = self.anchor
            self.links.append((href, ' '.join(''.join(parts).split())))
            self.anchor = None


def main():
    CACHE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda item: fetch(*item), SOURCES.items()))
        index = CACHE / 'index.html'
        pages = {index} if index.exists() else set()
        if pages:
            links = Links(index).links
            pagination = sorted({href for href, _ in links if re.search(r'virginia-divisions\?.*(page|filter)=', href) or re.match(r'^\?(page|filter)=', href)})
            if not pagination:
                print('No directory pagination anchors found', flush=True)
            tasks = [(f'directory/{i}.html', urljoin(PROFILE + '/virginia-divisions', href)) for i, href in enumerate(pagination)]
            pages.update(path for path in pool.map(lambda item: fetch(*item), tasks) if path)
            slugs = sorted({href.split('/')[-1] for page in pages for href, _ in Links(page).links if re.search(r'/divisions/[\w-]+$', href)})
            print(f'Directory contains {len(slugs)} division profiles', flush=True)
            tasks = [(f'profiles/{slug}.html', PROFILE + '/divisions/' + slug) for slug in slugs]
            downloaded = list(pool.map(lambda item: fetch(*item), tasks))
            print(f'Acquired {sum(bool(path) for path in downloaded)} profiles', flush=True)
        assets = {}
        for page, pattern in [('annual.html', 'sources of financial support'), ('sol.html', 'division test-by-test'), ('lci.html', 'composite index of local ability-to-pay'), ('saipe.html', 'virginia')]:
            path = CACHE / page
            if not path.exists():
                continue
            hits = [(href, label) for href, label in Links(path).links if pattern in label.lower()]
            print(f'{page}: {hits[:10]}', flush=True)
            for i, (href, label) in enumerate(hits[:4]):
                if 'showpublisheddocument' in href or href.endswith('.txt'):
                    assets[f'{page[:-5]}-{i}.asset'] = urljoin(SOURCES[page], href)
        list(pool.map(lambda item: fetch(*item), assets.items()))
        (CACHE / 'sources.txt').write_text('\n'.join(f'{name} {url}' for name, url in (SOURCES | assets).items()), encoding='utf-8')


if __name__ == '__main__':
    main()
