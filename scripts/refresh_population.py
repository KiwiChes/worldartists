"""Refresh World Bank population observations. Never replace a valid snapshot with incomplete data."""
import csv
import json
import os
import pathlib
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
TARGET = ROOT / 'src/assets/data/population.json'
API = 'https://api.worldbank.org/v2/'
ISO = json.loads((ROOT / 'scripts/iso-population-ids.json').read_text(encoding='utf-8'))

def request(url):
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'WorldArtists population refresh'})
            with urllib.request.urlopen(req, timeout=30) as response:
                return json.load(response)
        except (OSError, ValueError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)

def pages(endpoint, **params):
    page = 1
    while True:
        query = urllib.parse.urlencode(dict(params, format='json', per_page=400, page=page))
        result = request(API + endpoint + '?' + query)
        if not isinstance(result,list) or len(result) != 2 or not isinstance(result[1],list):
            raise ValueError('Invalid World Bank response')
        yield from result[1]
        if page >= int(result[0]['pages']):
            break
        page += 1

def validate(data):
    rows = data.get('records', {})
    if len(rows) < 180 or not {'840','356','156','392','566'}.issubset(rows):
        raise ValueError('Incomplete population snapshot')
    for ident,row in rows.items():
        if not ident.isdigit() or type(row.get('population')) is not int or row['population'] <= 0 or (not row.get('approximate') and (type(row.get('year')) is not int or not 1900 <= row['year'] <= 2100)):
            raise ValueError('Invalid population record: '+ident)
    return data

def fetch():
    with (ROOT / 'src/assets/data/countries.csv').open(encoding='utf-8-sig',newline='') as f:
        valid_ids = {row['id'] for row in csv.DictReader(f)}
    economies = {row['id'] for row in pages('country') if row.get('region',{}).get('value') != 'Aggregates'}
    records = {}
    for row in pages('country/all/indicator/SP.POP.TOTL', mrnev=1):
        code = row.get('countryiso3code')
        ident = ISO.get(code)
        value = row.get('value')
        if code not in economies or ident not in valid_ids or type(value) is not int or value <= 0:
            continue
        year = int(row['date'])
        if ident not in records or year > records[ident]['year']:
            records[ident] = {'population':value,'year':year,'source':'World Bank SP.POP.TOTL',
                              'url':'https://data.worldbank.org/indicator/SP.POP.TOTL?locations='+row['country']['id']}
    return validate({'indicator':'SP.POP.TOTL','snapshot':'world-bank','records':records})

def previous():
    if not TARGET.exists():
        return None
    return validate(json.loads(TARGET.read_text(encoding='utf-8')))

def main():
    # Fetch first; on failure leave the committed snapshot untouched and fail the refresh job.
    data = fetch()
    old = previous()
    if old:
        for ident,row in old['records'].items():
            current = data['records'].get(ident)
            if current is None or (not row.get('approximate') and row['year'] > current['year']):
                data['records'][ident] = row
    validate(data)
    text = json.dumps(data,sort_keys=True,ensure_ascii=False,indent=2)+'\n'
    if not TARGET.exists() or TARGET.read_text(encoding='utf-8') != text:
        tmp = TARGET.with_suffix('.tmp')
        tmp.write_text(text,encoding='utf-8')
        os.replace(tmp,TARGET)
    print('Population records:',len(data['records']))

if __name__ == '__main__':
    main()
