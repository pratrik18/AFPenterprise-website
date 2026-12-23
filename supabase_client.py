"""Connection to Supabase, opened on first use.

Missing or wrong settings then affect only reviews and forms, not every page.
"""
import os
from functools import lru_cache

import config  # noqa: F401  (loads .env)
from supabase import create_client


@lru_cache(maxsize=1)
def get_supabase():
    url = os.getenv('SUPABASE_URL')
    key = os.getenv('SUPABASE_KEY')
    if not url or not key:
        raise RuntimeError('Chýba konfigurácia SUPABASE_URL alebo SUPABASE_KEY.')
    return create_client(url, key)
