"""Shared settings. Secrets are read from environment variables (.env locally)."""
from pathlib import Path

from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / 'public' / 'static'
IMAGE_VARIANTS_FILE = BASE_DIR / 'data' / 'image_variants.json'
WORK_PROJECTS_FILE = BASE_DIR / 'data' / 'work_projects.json'

SITE_URL = 'https://www.afpstudio.eu'
MAX_CONTENT_LENGTH = 16 * 1024  # 16 KB per request

CONTACT_NOTIFICATION_RECIPIENTS = [
    'ajanega@afpstudio.eu',
    'flezo@afpstudio.eu',
    'pvrabec@afpstudio.eu',
]
