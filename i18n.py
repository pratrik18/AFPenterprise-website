"""Language selection and language-aware URLs.

The language of a page is given by its URL (/work is Slovak, /en/work is
English), so search engines can index both. The cookie only remembers the
visitor's last choice.
"""
from flask import request, url_for
from werkzeug.exceptions import RequestEntityTooLarge

from config import SITE_URL
from translations import SUPPORTED_LANGUAGES, translate

LANGUAGE_COOKIE = 'afp_language'
SLOVAK_PAGES = 'pages'
ENGLISH_PAGES = 'pages_en'
ENGLISH_PREFIX = '/en'


def cookie_language():
    language = request.cookies.get(LANGUAGE_COOKIE, 'sk')
    return language if language in SUPPORTED_LANGUAGES else 'sk'


def get_language():
    if request.blueprint == ENGLISH_PAGES:
        return 'en'
    if request.blueprint == SLOVAK_PAGES:
        return 'sk'
    return cookie_language()


def form_language():
    """Language of a submitted form, which sends the language of its page."""
    try:
        language = request.form.get('language')
    except RequestEntityTooLarge:
        language = None
    return language if language in SUPPORTED_LANGUAGES else get_language()


def page_url(page, language=None, **values):
    """URL of a page in the given language, by default the current one."""
    language = language or get_language()
    blueprint = ENGLISH_PAGES if language == 'en' else SLOVAK_PAGES
    return url_for(f'{blueprint}.{page}', **values)


def localize_path(path, language):
    """Convert a local path to its counterpart in another language."""
    if path == ENGLISH_PREFIX or path.startswith((f'{ENGLISH_PREFIX}/', f'{ENGLISH_PREFIX}?')):
        path = path[len(ENGLISH_PREFIX):]
    # A single leading slash keeps the redirect on this site.
    path = '/' + path.lstrip('/')
    return f'{ENGLISH_PREFIX}{path}' if language == 'en' else path


def alternate_url(language):
    """Absolute URL of the current page in another language."""
    page = request.endpoint.rpartition('.')[2]
    return SITE_URL + page_url(page, language, **(request.view_args or {}))


def inject_language():
    language = get_language()
    return {
        'lang': language,
        't': lambda key: translate(language, key),
        'page_url': page_url,
        'alternate_url': alternate_url,
        'current_page': (request.endpoint or '').rpartition('.')[2],
    }


def init_app(app):
    app.context_processor(inject_language)
