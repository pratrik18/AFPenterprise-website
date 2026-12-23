"""Public pages."""
from flask import Blueprint, render_template

from i18n import PAGES
from services.reviews import get_approved_reviews

pages = Blueprint(PAGES, __name__)


@pages.get('/')
def home():
    return render_template('index.html', reviews=get_approved_reviews())


@pages.get('/simplified')
def simplified():
    return render_template('simplified.html')


@pages.get('/review')
def review():
    return render_template('review.html')
