"""Responses for rejected requests."""
from flask import jsonify, request

from i18n import form_language
from translations import translate


def _error_response(key, status):
    message = translate(form_language(), key)
    if request.path.startswith('/api/'):
        return jsonify(error=message), status
    return message, status


def rate_limit_exceeded(error):
    return _error_response('contact.rate_limited', 429)


def request_too_large(error):
    return _error_response('contact.too_large', 413)


def init_app(app):
    app.register_error_handler(429, rate_limit_exceeded)
    app.register_error_handler(413, request_too_large)
