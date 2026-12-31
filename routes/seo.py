"""Files for search engines."""
from flask import Blueprint, current_app, render_template

from config import SITE_URL
from i18n import page_url
from services.work_projects import get_work_projects

seo = Blueprint('seo', __name__)

SITEMAP_PAGES = ('home', 'work', 'auto_moto_service', 'promo_service', 'order')


# Search Console never processed /sitemap.xml, although Google can download it.
# The same file therefore has a second address, which is the one to submit.
@seo.get('/sitemap.xml')
@seo.get('/sitemap-pages.xml')
def sitemap_xml():
    entries = [(page, {}) for page in SITEMAP_PAGES]
    entries += [('work_project', {'project_slug': item['slug']}) for item in get_work_projects()]
    urls = [
        {language: SITE_URL + page_url(page, language, **values) for language in ('sk', 'en')}
        for page, values in entries
    ]

    response = current_app.response_class(
        render_template('sitemap.xml', urls=urls),
        mimetype='application/xml',
    )
    response.headers['Cache-Control'] = 'no-store'
    return response


@seo.get('/robots.txt')
def robots_txt():
    return current_app.response_class(render_template('robots.txt'), mimetype='text/plain')
