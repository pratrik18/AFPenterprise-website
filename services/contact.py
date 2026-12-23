"""Storing contact requests and notifying the team."""
import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from config import CONTACT_NOTIFICATION_RECIPIENTS
from supabase_client import get_supabase


def save_contact_request(name, email, category, message):
    get_supabase().table('contact_requests').insert({
        'Name': name,
        'Email': email,
        'Category': category,
        'Message': message,
    }).execute()


def send_contact_notification(name, email, category, message):
    """Send the submitted contact request to the AFP team through Resend."""
    api_key = os.getenv('RESEND_API_KEY')
    sender = os.getenv('CONTACT_FROM_EMAIL')
    if not api_key or not sender:
        raise RuntimeError('Chýba konfigurácia RESEND_API_KEY alebo CONTACT_FROM_EMAIL.')

    safe_name = ' '.join(name.split())
    text = (
        'Nový dopyt z webovej stránky AFP\n\n'
        'Niekto odoslal kontaktný formulár a má záujem o službu.\n\n'
        f'Meno a priezvisko: {name}\n'
        f'E-mail klienta: {email}\n'
        f'Služba: {category}\n'
        'Potvrdenie oboznámenia s informáciami o spracúvaní údajov: Áno\n\n'
        'Správa:\n'
        f'{message or "(Klient neuviedol správu.)"}\n'
    )
    payload = {
        'from': sender,
        'to': CONTACT_NOTIFICATION_RECIPIENTS,
        'reply_to': email,
        'subject': f'Nový dopyt z webu AFP – {safe_name}',
        'text': text,
    }
    req = Request(
        'https://api.resend.com/emails',
        data=json.dumps(payload, ensure_ascii=False).encode('utf-8'),
        headers={
            'Authorization': f'Bearer {api_key}',
            'Content-Type': 'application/json',
            'User-Agent': 'AFPStudio-ContactForm/1.0 (+https://www.afpstudio.eu)',
        },
        method='POST',
    )

    try:
        with urlopen(req, timeout=10) as response:
            if response.status < 200 or response.status >= 300:
                raise RuntimeError(f'Resend vrátil HTTP {response.status}.')
    except HTTPError as error:
        # Resend returns a JSON body with the actionable reason (for example,
        # an unverified sender domain or an API-key permission issue). Keep the
        # API key private by logging only the response body, never request headers.
        details = error.read().decode('utf-8', errors='replace').strip()
        raise RuntimeError(
            f'Resend vrátil HTTP {error.code}: {details or error.reason}'
        ) from error
