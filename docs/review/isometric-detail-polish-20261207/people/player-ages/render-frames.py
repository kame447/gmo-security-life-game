"""Render production integer pixel records as legible two-panel contact sheets."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser()
parser.add_argument('pixels', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('--font', default='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')
args = parser.parse_args()
metadata = json.loads((args.pixels / 'metadata.json').read_text())
args.output.mkdir(parents=True, exist_ok=True)
font = ImageFont.truetype(args.font, 13)
small = ImageFont.truetype(args.font, 11)
scale, cell_width, row_height, left, panel_width, top = 2, 92, 110, 64, 800, 56
records = []
for path in sorted(args.pixels.glob('profile-*.json.gz')):
    with gzip.open(path, 'rt') as source:
        person = json.load(source)
    index = person['index']
    profile = person['profile']
    image = Image.new('RGB', (1600, 1156), '#f4f1e7')
    draw = ImageDraw.Draw(image)
    label = f"{person['variant']} / {person['stage']}" if 'variant' in person else profile['identity']
    draw.text((8, 5), f"Profile {index:03d} | {label} | {profile['age']}, {profile['build']}, {profile['garment']}, {profile['bottom']} | all 160 frames | production pixels 2x | source {metadata['sourceCommit']}", font=font, fill='#263d37')
    for half in range(2):
        offset_x = half * panel_width
        for column, heading in enumerate(person['headings']):
            draw.text((offset_x + left + column * cell_width + cell_width // 2 - 6, 33), heading, font=font, fill='#263d37')
        for row, pose in enumerate(person['poses'][half * 10:half * 10 + 10]):
            y = top + row * row_height
            draw.text((offset_x + 4, y + 40), pose['action'], font=small, fill='#263d37')
            draw.text((offset_x + 6, y + 57), str(pose['frame']), font=small, fill='#263d37')
            for column, heading in enumerate(person['headings']):
                x = offset_x + left + column * cell_width
                draw.rectangle((x, y, x + cell_width - 3, y + row_height - 3), fill='#dfe7dc' if (row + column) % 2 else '#e8ebdf')
                frame = person['frames'][(half * 10 + row) * 8 + column]
                for px, py, color in frame['pixels']:
                    xx, yy = x + cell_width // 2 + px * scale, y + 86 + py * scale
                    draw.rectangle((xx, yy, xx + scale - 1, yy + scale - 1), fill=person['palette'][color])
    name = f'profile-{index:03d}.png'
    image.save(args.output / name)
    records.append({
        **{key: person[key] for key in ('index', 'priorIndex', 'variant', 'stage', 'profile', 'stages', 'placements', 'duplicatePriorReview') if key in person},
        'identity': profile['identity'], 'file': name, 'frames': 160,
        'sha256': hashlib.sha256((args.output / name).read_bytes()).hexdigest(),
    })
manifest = {
    **metadata, 'appearances': len(records), 'scale': 2, 'imageWidth': 1600, 'imageHeight': 1156,
    'layout': {'headings': metadata['headings'], 'leftRows': metadata['poses'][:10], 'rightRows': metadata['poses'][10:]},
    'method': 'Production humanPixels. Each native pixel is one 2x2 rectangle, without interpolation or generated art. Only semitransparent contact shadows omitted to inspect feet.',
    'reviews': 'Image generation is not visual review. See review.json or the assigned range review JSONs.',
    'profiles': records,
}
(args.output / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'appearances': len(records), 'frames': len(records) * 160}))
