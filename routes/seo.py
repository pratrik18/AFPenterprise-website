"""Files for search engines."""
from flask import Blueprint, current_app, render_template

from config import SITE_URL
from i18n import page_url

seo = Blueprint('seo', __name__)

SITEMAP_PAGES = ('home', 'auto_moto_service', 'promo_service', 'simplified')


@seo.get('/sitemap.xml')
def sitemap_xml():
    urls = [SITE_URL + page_url(page) for page in SITEMAP_PAGES]

    response = current_app.response_class(
        render_template('sitemap.xml', urls=urls),
        mimetype='application/xml',
    )
    response.headers['Cache-Control'] = 'no-store'
    return response


@seo.get('/robots.txt')
def robots_txt():
    return current_app.response_class(render_template('robots.txt'), mimetype='text/plain')
