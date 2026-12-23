"""Language selection and page URLs.

The visitor's choice is remembered in a cookie.
"""
from flask import request, url_for
from werkzeug.exceptions import RequestEntityTooLarge

from translations import SUPPORTED_LANGUAGES, translate

LANGUAGE_COOKIE = 'afp_language'
PAGES = 'pages'


def get_language():
    language = request.cookies.get(LANGUAGE_COOKIE, 'sk')
    return language if language in SUPPORTED_LANGUAGES else 'sk'


def form_language():
    """Language of a submitted form, which sends the language of its page."""
    try:
        language = request.form.get('language')
    except RequestEntityTooLarge:
        language = None
    return language if language in SUPPORTED_LANGUAGES else get_language()


def page_url(page, language=None, **values):
    """URL of a public page. Both languages share it for now."""
    return url_for(f'{PAGES}.{page}', **values)


def inject_language():
    language = get_language()
    return {
        'lang': language,
        't': lambda key: translate(language, key),
        'page_url': page_url,
        'current_page': (request.endpoint or '').rpartition('.')[2],
    }


def init_app(app):
    app.context_processor(inject_language)
