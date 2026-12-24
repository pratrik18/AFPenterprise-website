"""Contact form endpoint."""
import re

from flask import Blueprint, current_app, jsonify, request

from extensions import limiter
from i18n import form_language
from services.contact import save_contact_request, send_contact_notification
from services.spam import find_spam
from translations import translate

contact = Blueprint('contact', __name__)


@contact.route('/api/contact', methods=['POST'])
@limiter.limit('5 per hour')
def submit_contact():
    """Validate and store a contact form submission in Supabase."""
    language = form_language()

    name = (request.form.get('name') or '').strip()
    email = (request.form.get('email') or '').strip()
    category = (request.form.get('type') or '').strip()
    message = (request.form.get('message') or '').strip()
    privacy_acknowledgement = request.form.get('privacy_acknowledgement')

    spam = find_spam(request.form, name, message)
    if spam:
        current_app.logger.warning('Kontaktný formulár odmietnutý ako spam: %s', spam)
        return jsonify(error=translate(language, 'form.rejected')), 400

    allowed_categories = {
        'Promo služieb',
        'Auto & moto estetika',
        'Iné',
    }

    if not name or len(name) > 120:
        return jsonify(error=translate(language, 'contact.validation.name')), 400
    if not email or len(email) > 254 or not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
        return jsonify(error=translate(language, 'contact.validation.email')), 400
    if category not in allowed_categories:
        return jsonify(error=translate(language, 'contact.validation.service')), 400
    if len(message) > 5000:
        return jsonify(error=translate(language, 'contact.validation.message')), 400
    if not privacy_acknowledgement:
        return jsonify(error=translate(language, 'contact.validation.privacy')), 400

    try:
        save_contact_request(name, email, category, message)
    except Exception as e:
        current_app.logger.exception('Chyba pri ukladaní kontaktného dopytu do Supabase: %r', e)
        return jsonify(error=translate(language, 'contact.send_failed')), 500

    try:
        send_contact_notification(name, email, category, message)
    except Exception:
        # The request is already safely stored in Supabase; don't make the
        # visitor resubmit it and risk creating duplicate contact requests.
        current_app.logger.exception('Nepodarilo sa odoslať e-mailové upozornenie tímu AFP.')

    return jsonify(message=translate(language, 'contact.success')), 201
