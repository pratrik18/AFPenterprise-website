"""Security headers, mainly the Content Security Policy (CSP).

The CSP lists every place the browser may load code, styles and media from.
When a page starts using a new external service, add it here, otherwise the
browser blocks it and reports the reason in its console.

Inline <script> tags need nonce="{{ csp_nonce() }}".
"""
import secrets

from flask import g

CSP = {
    'default-src': ["'self'"],
    'script-src': [
        "'self'",
        'https://cdn.jsdelivr.net/npm/three@0.187.0/',
        'https://cdn.jsdelivr.net/npm/gsap@3.12.5/',
        'https://esm.sh/ogl@1.0.11',
        'https://esm.sh/ogl@1.0.11/',
    ],
    'style-src': ["'self'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com'],
    # blob: is how three.js reads the textures packed inside .glb models.
    'img-src': ["'self'", 'data:', 'blob:'],
    'connect-src': ["'self'", 'blob:'],
    'media-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
}


HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    # Other websites learn only our domain, not which page the visitor was on.
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    # Browser features the website does not need, also for scripts it loads.
    'Permissions-Policy': (
        'camera=(), microphone=(), geolocation=(), payment=(), usb=(), '
        'serial=(), bluetooth=(), browsing-topics=()'
    ),
    # For older browsers that do not know frame-ancestors in the CSP.
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
}


def csp_nonce():
    """One-time token that allows this response's own inline scripts."""
    if 'csp_nonce' not in g:
        g.csp_nonce = secrets.token_urlsafe(16)
    return g.csp_nonce


def build_csp():
    directives = {name: list(sources) for name, sources in CSP.items()}
    if 'csp_nonce' in g:
        directives['script-src'].append(f"'nonce-{g.csp_nonce}'")
    return '; '.join(f"{name} {' '.join(sources)}" for name, sources in directives.items())


def add_security_headers(response):
    response.headers['Content-Security-Policy'] = build_csp()
    response.headers.update(HEADERS)
    return response


def init_app(app):
    app.after_request(add_security_headers)
    app.jinja_env.globals['csp_nonce'] = csp_nonce
