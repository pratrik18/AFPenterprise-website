"""Language switch: remembers the choice and returns to the same page."""
from flask import Blueprint, make_response, redirect, request

from i18n import LANGUAGE_COOKIE, localize_path, page_url
from translations import SUPPORTED_LANGUAGES

language = Blueprint('language', __name__)


def safe_local_path(destination):
    """Return the path only if it cannot lead to another website."""
    if (
        not destination.startswith('/')
        or destination.startswith('//')
        or '\\' in destination
        # Browsers strip tabs/newlines, which can turn '/\t/host' into '//host'.
        or any(ord(char) < 32 or ord(char) == 127 for char in destination)
    ):
        return '/'
    return destination


@language.get('/language/<language>')
def set_language(language):
    if language not in SUPPORTED_LANGUAGES:
        return redirect(page_url('home', 'sk'))

    destination = safe_local_path(request.args.get('next', '/'))
    response = make_response(redirect(localize_path(destination, language)))
    response.set_cookie(
        LANGUAGE_COOKIE,
        language,
        max_age=60 * 60 * 24 * 365,
        httponly=True,
        secure=request.is_secure,
        samesite='Lax',
        path='/',
    )
    return response
