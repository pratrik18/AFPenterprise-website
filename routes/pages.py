"""Public pages."""
from flask import Blueprint, abort, render_template

from i18n import PAGES
from services.reviews import get_approved_reviews
from services.work_projects import get_work_projects

pages = Blueprint(PAGES, __name__)


@pages.get('/')
def home():
    return render_template('index.html', reviews=get_approved_reviews())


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


@pages.get('/simplified')
def simplified():
    return render_template('simplified.html')


@pages.get('/review')
def review():
    return render_template('review.html')
