"""Public pages. Registered twice, for Slovak and for English URLs."""
from flask import Blueprint, abort, redirect, render_template, request

from i18n import SLOVAK_PAGES, cookie_language, page_url
from services.reviews import get_approved_reviews
from services.work_projects import get_work_projects

pages = Blueprint(SLOVAK_PAGES, __name__)

HOMEPAGE_PROJECTS = 6  # shown in the portfolio in rows of two


@pages.get('/')
def home():
    # Returning visitors who chose English go straight to the English homepage.
    if request.blueprint == SLOVAK_PAGES and cookie_language() == 'en':
        query = request.query_string.decode('utf-8', errors='replace')
        response = redirect(page_url('home', 'en') + (f'?{query}' if query else ''))
    else:
        response = render_template(
            'index.html',
            reviews=get_approved_reviews(),
            projects=get_work_projects()[:HOMEPAGE_PROJECTS],
        )
    return response, {'Vary': 'Cookie'}


@pages.get('/work')
def work():
    return render_template('work.html', projects=get_work_projects())


@pages.get('/work/project/<project_slug>')
def work_project(project_slug):
    project = next((item for item in get_work_projects() if item['slug'] == project_slug), None)
    if project is None:
        abort(404)
    return render_template('work-project.html', project=project)


@pages.get('/auto-moto-estetika')
def auto_moto_service():
    return render_template('auto-moto-estetika.html')


@pages.get('/promo-sluzieb')
def promo_service():
    return render_template('promo-sluzieb.html')


@pages.get('/order')
def order():
    return render_template('order.html')


@pages.get('/simplified')
def old_order():
    # Former address of the order page, kept for old links and search engines.
    return redirect(page_url('order'), 301)


@pages.get('/review')
def review():
    return render_template('review.html')
