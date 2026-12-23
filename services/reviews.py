"""Reading and storing customer reviews."""
from flask import current_app

from supabase_client import get_supabase


def get_approved_reviews():
    """Approved reviews, newest first. An outage must not break the homepage."""
    try:
        response = (
            get_supabase()
            .table("reviews")
            .select("name, rating, review, service, created_at")
            .eq("approved", True)
            .order("created_at", desc=True)
            .execute()
        )
        return response.data or []
    except Exception:
        current_app.logger.exception('Could not load approved reviews from Supabase.')
        return []


def save_review(name, rating, review, service):
    """Store a review; it is published only after manual approval."""
    get_supabase().table("reviews").insert({
        "name": name,
        "rating": rating,
        "review": review,
        "service": service,
        "approved": False,
    }).execute()
