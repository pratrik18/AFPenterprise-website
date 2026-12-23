"""Flask extensions, created here so that routes can import them."""
import os

import config  # noqa: F401  (loads .env before the settings below are read)
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

limiter = Limiter(
    get_remote_address,
    storage_uri=os.getenv('RATELIMIT_STORAGE_URI', 'memory://'),
    headers_enabled=True,
)
