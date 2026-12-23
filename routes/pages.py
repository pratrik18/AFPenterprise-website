"""Public pages."""
from flask import Blueprint, render_template

from i18n import PAGES
from services.reviews import get_approved_reviews

pages = Blueprint(PAGES, __name__)


@pages.get('/')
def home():
    return render_template('index.html', reviews=get_approved_reviews())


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
