"""Application entry point: creates the Flask app and connects its parts."""
from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix

import config
import errors
import i18n
import images
import security
from extensions import limiter
from routes.contact import contact
from routes.language import language
from routes.pages import pages
from routes.reviews import reviews
from routes.seo import seo
from services import spam

app = Flask(
    __name__,
    static_folder='public/static',
    static_url_path='/static',
)
app.config['MAX_CONTENT_LENGTH'] = config.MAX_CONTENT_LENGTH

# Vercel sits in front of Flask. Trust its forwarded client IP for per-IP limits.
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1)

limiter.init_app(app)
i18n.init_app(app)
images.init_app(app)
security.init_app(app)
spam.init_app(app)
errors.init_app(app)

# Every page exists twice: Slovak at /... and English at /en/...
app.register_blueprint(pages)
app.register_blueprint(pages, url_prefix='/en', name=i18n.ENGLISH_PAGES)

app.register_blueprint(language)
app.register_blueprint(contact)
app.register_blueprint(reviews)
app.register_blueprint(seo)

if __name__ == '__main__':
    app.run(debug=True)
