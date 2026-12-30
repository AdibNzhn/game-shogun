#!/usr/bin/env python3
"""
Draws src/render/atlasData.ts: the real coasts and borders of Japan and Malaysia as run-length text.

Source: Natural Earth, "Admin 1 – States, Provinces", 1:10m. Public domain, https://www.naturalearthdata.com
  curl -LO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
  python3 tools/make-atlas.py ne_10m_admin_1_states_provinces.geojson

The projections must match `jp` and `my` in src/game/atlas.ts.
"""
import json
import string
import sys
import unicodedata

from PIL import Image, ImageDraw

SCALE = 6
LETTERS = string.ascii_letters
SEA, ABROAD = 0, 255


def plain(name):
    return ''.join(c for c in unicodedata.normalize('NFD', name or '?') if not unicodedata.combining(c))


def jp(lon, lat):
    return (lon - 128.4) / 17.6 * 100, (45.8 - lat) / 13.87 * 100


def my(lon, lat):
    # The sea between the peninsula and Borneo is drawn 3.2 degrees narrower.
    return ((lon - 3.2 if lon > 107 else lon) - 99.2) / 17.2 * 100, (8.2 - lat) / 17.2 * 100


SHEETS = {
    'isles': dict(country='Japan', at=jp, size=(100, 112), skip={'Okinawa'}, near={'South Korea', 'North Korea', 'Russia', 'China'}, gap=None),
    'melayu': dict(country='Malaysia', at=my, size=(100, 52), skip=set(), near={'Thailand', 'Indonesia', 'Brunei', 'Singapore', 'Philippines'}, gap=(104.7, 109.0)),
}
MERGED = {'Kuala Lumpur': 'Selangor', 'Putrajaya': 'Selangor', 'Labuan': 'Sabah'}


def rings(geometry):
    return geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else [geometry['coordinates']]


def sheet(features, country, at, size, skip, near, gap):
    w, h = size[0] * SCALE, size[1] * SCALE
    image = Image.new('L', (w, h), SEA)
    pen = ImageDraw.Draw(image)
    counties = sorted({MERGED.get(plain(f['properties']['name']), plain(f['properties']['name'])) for f in features if f['properties']['admin'] == country} - skip)
    if 'Mie' in counties:
        counties.append('Shima')
    for home in (False, True):
        for f in features:
            p = f['properties']
            name = plain(p['name'])
            if (p['admin'] == country) != home or (not home and p['admin'] not in near) or name in skip:
                continue
            ink = counties.index(MERGED.get(name, name)) + 1 if home else ABROAD
            for polygon in rings(f['geometry']):
                lons = [q[0] for q in polygon[0]]
                if gap and gap[0] < sum(lons) / len(lons) < gap[1] and max(lons) - min(lons) < 4:
                    continue
                for i, ring in enumerate(polygon):
                    points = [tuple(v * SCALE for v in at(*q[:2])) for q in ring]
                    if len(points) > 2:
                        pen.polygon(points, fill=SEA if i else ink)
    if 'Mie' in counties:
        # Mie is the old Iga in the hills and Ise and Shima on the coast.
        mie, shima = counties.index('Mie') + 1, counties.index('Shima') + 1
        px = image.load()
        for y in range(h):
            for x in range(w):
                lon, lat = 128.4 + x / SCALE * 0.176, 45.8 - y / SCALE * 0.1387
                if px[x, y] == mie and (lon > 136.36 or lat < 34.5):
                    px[x, y] = shima
    # tostring, then runs of "letter, length"; a dot is sea and a star is somebody else's country.
    data, out, i = image.tobytes(), [], 0
    while i < len(data):
        j = i
        while j < len(data) and data[j] == data[i]:
            j += 1
        out.append(f"{'.' if data[i] == SEA else '*' if data[i] == ABROAD else LETTERS[data[i] - 1]}{j - i if j - i > 1 else ''}")
        i = j
    return {'width': w, 'height': h, 'counties': counties, 'runs': ''.join(out)}


def main():
    features = json.load(open(sys.argv[1], encoding='utf8'))['features']
    lines = [
        '/**', ' * The coasts and borders of Japan and Malaysia. Written by tools/make-atlas.py, so do not edit by hand.',
        ' * Made with Natural Earth, which is in the public domain. naturalearthdata.com', ' */',
        "import type { Land } from '../game/types';", '',
        '/** `runs` lists the pixels row by row: a letter for a county, a dot for sea, a star for land outside the game, then how many. */',
        'export const ATLAS: Record<Land, { width: number; height: number; counties: string[]; runs: string }> = {']
    for land, how in SHEETS.items():
        s = sheet(features, **how)
        names = ', '.join(f"'{c}'" for c in s['counties'])
        lines += [f"  {land}: {{", f"    width: {s['width']}, height: {s['height']},", f'    counties: [{names}],', f"    runs: '{s['runs']}',", '  },']
        print(land, s['width'], s['height'], len(s['runs']))
    open('src/render/atlasData.ts', 'w', encoding='utf8').write('\n'.join(lines + ['};', '']))


main()
