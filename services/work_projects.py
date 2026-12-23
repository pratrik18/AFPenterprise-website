"""Work gallery projects, described by folders in images/work_images.

The folders are not available to the application on Vercel, so the website
reads a list prepared from them by scripts/build_projects.py.
"""
import json
import re
import unicodedata

from config import STATIC_DIR, WORK_PROJECTS_FILE

WORK_IMAGE_EXTENSIONS = {'.avif', '.gif', '.jpeg', '.jpg', '.png', '.webp'}
WORK_VIDEO_EXTENSIONS = {'.m4v', '.mov', '.mp4', '.ogv', '.webm'}
WORK_MEDIA_EXTENSIONS = WORK_IMAGE_EXTENSIONS | WORK_VIDEO_EXTENSIONS


def is_work_poster(path):
    return bool(re.search(r'[-_ ]?poster$', path.stem, flags=re.IGNORECASE))


def find_work_poster(media_path, candidates):
    media_stem = media_path.stem.casefold()
    for candidate in candidates:
        if not is_work_poster(candidate):
            continue
        poster_stem = re.sub(r'[-_ ]?poster$', '', candidate.stem, flags=re.IGNORECASE)
        if candidate.parent == media_path.parent and poster_stem.casefold() == media_stem:
            return candidate
    return None


def work_media_sort_key(path, project_dir):
    """Sort numbered camera exports in their natural sequence."""
    relative = path.relative_to(project_dir)
    relative_parts = list(relative.parts)
    relative_parts[-1] = path.stem.casefold()
    relative_path = '/'.join(relative_parts)
    return tuple(
        (1, int(part)) if part.isdigit() else (0, part)
        for part in re.split(r'(\d+)', relative_path)
    )


def get_work_projects():
    """Projects for the Work gallery and project pages."""
    return json.loads(WORK_PROJECTS_FILE.read_text(encoding='utf-8'))


def scan_work_projects():
    """Build the list of projects from work_images folders."""
    static_root = STATIC_DIR
    projects_root = static_root / 'images' / 'work_images'
    if not projects_root.is_dir():
        return []

    projects = []
    used_slugs = set()

    for project_dir in sorted(projects_root.iterdir(), key=lambda path: path.name.casefold()):
        if not project_dir.is_dir():
            continue

        thumbnail_dir = project_dir / 'thumbnail'
        thumbnail_files = sorted(
            (path for path in thumbnail_dir.iterdir()
             if path.is_file()
             and path.suffix.casefold() in WORK_MEDIA_EXTENSIONS
             and not is_work_poster(path)),
            key=lambda path: path.name.casefold(),
        ) if thumbnail_dir.is_dir() else []
        if len(thumbnail_files) != 1:
            continue
        thumbnail_path = thumbnail_files[0]
        thumbnail_type = 'video' if thumbnail_path.suffix.casefold() in WORK_VIDEO_EXTENSIONS else 'image'
        thumbnail_poster = find_work_poster(thumbnail_path, thumbnail_dir.iterdir()) if thumbnail_dir.is_dir() else None

        background_dirs = sorted(
            (path for path in project_dir.iterdir()
             if path.is_dir() and path.name.casefold() == 'background'),
            key=lambda path: path.name.casefold(),
        )
        background_files = sorted(
            (path for path in background_dirs[0].iterdir()
             if path.is_file()
             and path.suffix.casefold() in WORK_MEDIA_EXTENSIONS
             and not is_work_poster(path)),
            key=lambda path: work_media_sort_key(path, project_dir),
        ) if background_dirs else []

        project_assets = sorted(
            (path for path in project_dir.rglob('*')
             if path.is_file()
             and path.suffix.casefold() in WORK_MEDIA_EXTENSIONS
             and not is_work_poster(path)
             and not any(part.casefold() in {'thumbnail', 'background'}
                         for part in path.relative_to(project_dir).parts)
             ),
            key=lambda path: work_media_sort_key(path, project_dir),
        )
        if not project_assets and not background_files:
            continue

        root_media = sorted(
            (path for path in project_dir.iterdir()
             if path.is_file()
             and path.suffix.casefold() in WORK_MEDIA_EXTENSIONS
             and not is_work_poster(path)),
            key=lambda path: work_media_sort_key(path, project_dir),
        )
        preferred_hero = [
            path for path in root_media
            if path.stem.casefold() in {'hero', 'cover', 'main', 'hlavna', 'hlavne'}
        ]
        hero_path = (background_files or preferred_hero or root_media or thumbnail_files)[0]
        hero_type = 'video' if hero_path.suffix.casefold() in WORK_VIDEO_EXTENSIONS else 'image'

        video_posters = {}
        for path in project_dir.rglob('*'):
            if not path.is_file() or path.suffix.casefold() not in WORK_IMAGE_EXTENSIONS:
                continue
            if is_work_poster(path):
                poster_stem = re.sub(r'[-_ ]?poster$', '', path.stem, flags=re.IGNORECASE)
                video_posters[(path.parent, poster_stem.casefold())] = path

        hero_poster = None
        if hero_type == 'video':
            hero_poster = find_work_poster(hero_path, hero_path.parent.iterdir())
            if hero_poster is None and thumbnail_type == 'image':
                hero_poster = thumbnail_path

        if thumbnail_type == 'video' and thumbnail_poster is None and hero_type == 'image':
            thumbnail_poster = hero_path

        gallery_paths = sorted(
            [*project_assets, thumbnail_path, *background_files],
            key=lambda path: work_media_sort_key(path, project_dir),
        )
        media = []
        for path in gallery_paths:
            # A root-level hero asset is already shown at the top. Special
            # thumbnail/background assets are intentionally repeated in the
            # gallery as regular project media.
            if path == hero_path and path not in background_files:
                continue
            asset = {
                'type': 'video' if path.suffix.casefold() in WORK_VIDEO_EXTENSIONS else 'image',
                'src': path.relative_to(static_root).as_posix(),
            }
            if asset['type'] == 'image':
                asset['alt'] = f"{project_dir.name} — fotografia"
            else:
                poster = video_posters.get((path.parent, path.stem.casefold()))
                if poster is None and path in background_files and thumbnail_type == 'image':
                    poster = thumbnail_path
                if poster:
                    asset['poster'] = poster.relative_to(static_root).as_posix()
            media.append(asset)

        name_parts = [part for part in re.split(r'[_\s-]+', project_dir.name.strip()) if part]
        display_parts = [
            part.upper() if part.isupper() or any(char.isdigit() for char in part) else part.capitalize()
            for part in name_parts
        ]
        title = ' '.join(display_parts) or project_dir.name
        brand_word_count = 2 if project_dir.name.casefold() == 'beach_bar_autoshow' else 1
        brand = ' '.join(display_parts[:brand_word_count]) if len(display_parts) > 1 else ''
        model = ' '.join(display_parts[brand_word_count:]) if len(display_parts) > brand_word_count else ''

        slug_source = unicodedata.normalize('NFKD', project_dir.name)
        slug_source = slug_source.encode('ascii', 'ignore').decode('ascii').casefold()
        base_slug = re.sub(r'[^a-z0-9]+', '-', slug_source).strip('-') or 'project'
        slug = base_slug
        suffix = 2
        while slug in used_slugs:
            slug = f'{base_slug}-{suffix}'
            suffix += 1
        used_slugs.add(slug)

        projects.append({
            'slug': slug,
            'title': title,
            'brand': brand,
            'model': model,
            'thumbnail': thumbnail_path.relative_to(static_root).as_posix(),
            'thumbnail_type': thumbnail_type,
            'thumbnail_poster': thumbnail_poster.relative_to(static_root).as_posix() if thumbnail_poster else None,
            'hero_background': {
                'type': hero_type,
                'src': hero_path.relative_to(static_root).as_posix(),
                'poster': hero_poster.relative_to(static_root).as_posix() if hero_poster else None,
            },
            'media': media,
        })

    return projects
