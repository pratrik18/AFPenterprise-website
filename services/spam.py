"""Protection of the public forms against spam bots, invisible to visitors.

Every form carries a signed time stamp and a field that people do not see
(templates/components/form-guard.html). A bot that posts straight to the
address has no valid stamp, one that fills in the page answers too quickly or
fills in the hidden field as well.
"""
import hashlib
import hmac
import os
import re
import time
from functools import lru_cache

import config  # noqa: F401  (loads .env)

HONEYPOT_FIELD = 'company_url'
TOKEN_FIELD = 'form_token'

MIN_SECONDS = 3  # nobody fills in a form faster
MAX_SECONDS = 7 * 24 * 60 * 60  # a page may stay open for a few days
MAX_LINKS = 3

LINK = re.compile(r'https?://|www\.', re.IGNORECASE)


@lru_cache(maxsize=1)
def _signing_key():
    """All server instances need the same key, so it comes from a secret they
    already share. It cannot be turned back into that secret."""
    secret = os.getenv('SUPABASE_KEY')
    if not secret:
        return os.urandom(32)
    return hmac.new(secret.encode(), b'form-token', hashlib.sha256).digest()


def _sign(issued_at):
    return hmac.new(_signing_key(), issued_at.encode(), hashlib.sha256).hexdigest()


def create_form_token():
    issued_at = str(int(time.time()))
    return f'{issued_at}.{_sign(issued_at)}'


def _token_problem(token):
    issued_at, _, signature = token.partition('.')
    if not hmac.compare_digest(signature.encode(), _sign(issued_at).encode()):
        return 'token'
    age = time.time() - int(issued_at)
    if age < MIN_SECONDS:
        return 'too fast'
    if age > MAX_SECONDS:
        return 'expired'
    return None


def find_spam(form, name, text):
    """Why the submission looks like spam, or None for a genuine one."""
    if form.get(HONEYPOT_FIELD):
        return 'honeypot'
    problem = _token_problem(form.get(TOKEN_FIELD) or '')
    if problem:
        return problem
    if LINK.search(name) or len(LINK.findall(text)) > MAX_LINKS:
        return 'links'
    return None


def init_app(app):
    app.jinja_env.globals['form_token'] = create_form_token
