from typing import Annotated

from fastapi import Depends

from config.database import analytics_entries_collection
from helpers.analyticsAccessHelpers import get_allowed_analytics_regions
from helpers.analyticsSentimentHelpers import (
    ENTRY_FIELDS, SOURCES, summarize_sentiments,
)
from middleware.requirePage import require_page

NlpUser = Annotated[dict, Depends(require_page("NLP Insights"))]


def _entries():
    return analytics_entries_collection.find({
        "analysis_status": "PROCESSED", "source_type": {"$in": list(SOURCES)},
    }, ENTRY_FIELDS).sort("_id", -1)


def fetch_nlp_sentiment_summary(current_user: NlpUser):
    return summarize_sentiments(_entries(), get_allowed_analytics_regions(current_user))
