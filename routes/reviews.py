"""Review form endpoint. The page itself is in routes/pages.py."""
from flask import Blueprint, current_app, redirect, request

from extensions import limiter
from i18n import form_language, page_url
from services.reviews import save_review
from services.spam import find_spam
from translations import translate

reviews = Blueprint('reviews', __name__)

ALLOWED_SERVICES = {
    'Oficiálne slávnosti',
    'Promo služieb',
    'Auto & moto estetika',
    'Strih videa & úprava fotiek',
    'Iné',
}


def has_disallowed_controls(value, allow_newlines=False):
    allowed_controls = '\n\r\t' if allow_newlines else ''
    return any(
        (ord(char) < 32 and char not in allowed_controls) or ord(char) == 127
        for char in value
    )


@reviews.post('/review')
@limiter.limit('3 per 5 minutes')
def submit_review():
    """Validate and store a review for approval."""
    first_name = (request.form.get('first_name') or '').strip()
    last_name = (request.form.get('last_name') or '').strip()
    review_text = (request.form.get('review_text') or '').strip()
    rating = (request.form.get('rating') or '').strip()
    service = (request.form.get('service') or '').strip()
    privacy_consent = request.form.get('privacy_consent') == 'on'

    language = form_language()

    spam = find_spam(request.form, f'{first_name} {last_name}', review_text)
    if spam:
        current_app.logger.warning('Review rejected as spam: %s', spam)
        return translate(language, 'form.rejected'), 400

    if not first_name or len(first_name) > 80 or has_disallowed_controls(first_name):
        return translate(language, 'review.error.first_name'), 400
    if not last_name or len(last_name) > 80 or has_disallowed_controls(last_name):
        return translate(language, 'review.error.last_name'), 400
    if (
        not review_text
        or len(review_text) > 2000
        or has_disallowed_controls(review_text, allow_newlines=True)
    ):
        return translate(language, 'review.error.text'), 400
    if rating not in {'1', '2', '3', '4', '5'}:
        return translate(language, 'review.error.rating'), 400
    if service not in ALLOWED_SERVICES:
        return translate(language, 'review.error.service'), 400
    if not privacy_consent:
        return translate(language, 'review.error.privacy'), 400

    try:
        save_review(f"{first_name} {last_name}", int(rating), review_text, service)

        return redirect(page_url('review', language))

    except Exception as e:
        current_app.logger.exception('Failed to store review in Supabase: %r', e)
        return translate(language, 'review.error.server'), 500
