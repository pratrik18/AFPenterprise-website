"""Prepare project photos for the website.

Creates the list of projects, and smaller copies of photos for phones.

Run after adding, replacing or removing photos:

    pip install -r requirements-dev.txt
    python scripts/build_images.py

It covers every photo in images/work_images and every image that a template
uses through img_attrs('...') or poster_url('...'). Copies are written to
public/static/responsive and listed in data/image_variants.json. Originals are
never changed.
"""
import hashlib
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from config import (  # noqa: E402
    BASE_DIR, IMAGE_VARIANTS_FILE, STATIC_DIR, WORK_PROJECTS_FILE,
)
from services.work_projects import scan_work_projects  # noqa: E402

WIDTHS = (480, 960)
QUALITY = 78
EXTENSIONS = {'.webp', '.jpg', '.jpeg', '.png'}
OUTPUT_DIR = STATIC_DIR / 'responsive'


def find_sources():
    sources = {
        path for path in (STATIC_DIR / 'images' / 'work_images').rglob('*')
        if path.suffix.casefold() in EXTENSIONS
    }
    for template in (BASE_DIR / 'templates').rglob('*.html'):
        text = template.read_text(encoding='utf-8')
        for name in re.findall(r"(?:img_attrs|poster_url)\('([^']+)'\)", text):
            sources.add(STATIC_DIR / name)
    return sorted(sources)


def build(source):
    name = source.relative_to(STATIC_DIR).as_posix()
    content = source.read_bytes()
    # The name contains a hash of the content, so a changed photo gets a new
    # URL and browsers can cache the copies permanently.
    digest = hashlib.sha256(content + f'{QUALITY}'.encode()).hexdigest()[:10]
    slug = re.sub(r'[^a-z0-9]+', '-', source.stem.casefold()).strip('-')[:40]

    with Image.open(source) as opened:
        image = ImageOps.exif_transpose(opened)
        width, height = image.size
        widths = [size for size in WIDTHS if size < width]
        if source.suffix.casefold() != '.webp' and width <= max(WIDTHS):
            widths.append(width)  # Same size, only in the smaller WebP format.

        variants = []
        for size in widths:
            target = OUTPUT_DIR / f'{slug}-{digest}-{size}.webp'
            if not target.exists():
                resized = image.resize((size, round(height * size / width)), Image.Resampling.LANCZOS)
                resized.save(target, 'WEBP', quality=QUALITY, method=6)
            if target.stat().st_size < len(content):
                variants.append({'src': target.relative_to(STATIC_DIR).as_posix(), 'width': size})

        entry = {'width': width, 'height': height, 'variants': variants}

    return name, entry


def write_json(path, data):
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    projects = scan_work_projects()
    with ThreadPoolExecutor(max_workers=4) as pool:
        manifest = dict(pool.map(build, find_sources()))

    used = {item['src'] for image in manifest.values() for item in image['variants']}
    for path in OUTPUT_DIR.glob('*.webp'):
        if path.relative_to(STATIC_DIR).as_posix() not in used:
            path.unlink()

    write_json(IMAGE_VARIANTS_FILE, manifest)
    write_json(WORK_PROJECTS_FILE, projects)
    print(f'{len(projects)} projects, {len(manifest)} photos, {len(used)} generated files')


if __name__ == '__main__':
    main()
