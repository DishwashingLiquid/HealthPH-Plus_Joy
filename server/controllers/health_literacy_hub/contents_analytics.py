from datetime import datetime, timedelta
from typing import Optional

from bson import ObjectId

from fastapi import HTTPException, Request, status
from jose import JWTError, jwt

from helpers.dateTimeHelpers import get_ph_datetime, to_ph_naive
from controllers.dashboard_regions import (
    USER_REGION_PATHS, dashboard_region, dashboard_region_match, mongo_region_expression, normalize_region,
)
from .constants import (
    ALLOWED_ANALYTICS_EVENTS,
    ANALYTICS_CONTENT_LABELS,
    ANALYTICS_TIME_RANGE_DAYS,
    CONTENT_INTERACTION_EVENTS,
    PUBLIC_ANALYTICS_EVENTS,
    normalize_storage_content_type,
    analytics_events_collection,
    mobile_users_collection,
    user_collection,
    content_collection,
)
from middleware.requireMobileAuth import decode_mobile_token
from middleware.requireAuth import require_auth
from models.mobileUser import MOBILE_REGISTRATION_SOURCE, MOBILE_ROLE_ID


CONTENTS_ANALYTICS_PLATFORMS = ("mobile", "website", "dashboard")

def get_optional_analytics_actor(request: Request):
    authorization = request.headers.get("Authorization", "")
    if not authorization:
        return None, None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Could not validate credentials")
    try:
        # Unverified claims select a validator only; they never establish identity.
        if jwt.get_unverified_claims(token).get("typ") == "mobile_access":
            claims = decode_mobile_token(token)
            account = mobile_users_collection.find_one({
                "id": claims["sub"], "source": MOBILE_REGISTRATION_SOURCE,
                "roleId": MOBILE_ROLE_ID,
            })
            if not account:
                raise HTTPException(401, "Mobile user not found")
            return None, account
        user_id = require_auth(token=token)
        account = user_collection.find_one({"_id": ObjectId(user_id)})
        if not account:
            raise HTTPException(401, "Web user not found")
        return account, None
    except JWTError:
        raise HTTPException(401, "Could not validate credentials",
                            headers={"WWW-Authenticate": "Bearer"}) from None


def get_range_start_date(time_range: str):
    days = ANALYTICS_TIME_RANGE_DAYS.get(time_range)

    if not days:
        return None

    start_date = get_ph_datetime().replace(hour=0, minute=0, second=0, microsecond=0)
    return start_date - timedelta(days=days - 1)


def parse_content_datetime(value):
    if not value:
        return None

    try:
        parsed = datetime.fromisoformat(str(value))
        return to_ph_naive(parsed)
    except ValueError:
        return None


def get_event_content_type_values(content_type: str) -> list[str]:
    if content_type == "all":
        return []

    normalized = normalize_storage_content_type(content_type)
    if not normalized:
        raise HTTPException(status_code=400, detail="Invalid content type filter")
    return [normalized]


def build_content_interaction_match(content_type: str, region: str) -> dict:
    match = {"event_type": {"$in": list(CONTENT_INTERACTION_EVENTS)},
             "client_platform": {"$in": list(CONTENTS_ANALYTICS_PLATFORMS)}}
    values = get_event_content_type_values(content_type)
    if values:
        match["content_type"] = {"$in": values}
    if region != "all":
        match.update(dashboard_region_match([region]))
    return match


def get_content_snapshots(content_type: str) -> list[dict]:
    query = {"contentType": {"$in": list(ANALYTICS_CONTENT_LABELS)}, "isArchived": {"$ne": True}}
    if content_type != "all":
        query["contentType"] = normalize_storage_content_type(content_type)
    return [{"contentId": str(item.get("id", "")),
             "title": item.get("title") or "Untitled content",
             "contentType": ANALYTICS_CONTENT_LABELS[item["contentType"]],
             "contentTypeKey": item["contentType"], "createdAt": item.get("createdAt")}
            for item in content_collection.find(query, {"id": 1, "title": 1, "contentType": 1, "createdAt": 1})]


def registered_account_ids(region: str) -> dict[str, set[str]]:
    mobile_match = {"source": MOBILE_REGISTRATION_SOURCE, "roleId": MOBILE_ROLE_ID}
    web_match = {"is_disabled": {"$ne": True}, "activation_pending": {"$ne": True}}
    if region != "all":
        regional = dashboard_region_match([region], USER_REGION_PATHS)
        mobile_match.update(regional)
        web_match.update(regional)
    return {
        "mobile": {item["id"] for item in mobile_users_collection.find(mobile_match, {"id": 1})
                   if isinstance(item.get("id"), str) and item["id"]},
        "web": {str(item["_id"]) for item in user_collection.find(web_match, {"_id": 1})},
    }


def ensure_contents_analytics_indexes():
    analytics_events_collection.create_index(
        [("client_platform", 1), ("event_type", 1), ("created_at", 1)],
        name="contents_analytics_channel_event_time",
    )


def grouped_content_activity(time_range, content_type, region, eligible_ids, current_start):
    match = build_content_interaction_match(content_type, region)
    if current_start:
        match["created_at"] = {"$gte": current_start - timedelta(days=ANALYTICS_TIME_RANGE_DAYS[time_range])}
    period = ({"$cond": [{"$gte": ["$created_at", current_start]}, "current", "previous"]}
              if current_start else {"$literal": "current"})
    pipeline = [
        {"$match": match},
        {"$group": {
            "_id": {"period": period, "contentType": "$content_type", "contentId": "$content_id"},
            "interactions": {"$sum": 1},
            "unknownRegionInteractions": {"$sum": {"$cond": [
                {"$eq": [mongo_region_expression(), None]}, 1, 0]}},
            "mobileUsers": {"$addToSet": {"$cond": [{"$and": [
                {"$eq": ["$client_platform", "mobile"]},
                {"$eq": ["$account_link_verified", True]},
                {"$in": ["$mobile_user_id", list(eligible_ids["mobile"])]},
            ]}, "$mobile_user_id", None]}},
            "webUsers": {"$addToSet": {"$cond": [{"$and": [
                {"$in": ["$client_platform", ["website", "dashboard"]]},
                {"$eq": ["$web_account_link_verified", True]},
                {"$in": ["$web_user_id", list(eligible_ids["web"])]},
            ]}, "$web_user_id", None]}},
        }},
    ]
    result = {key: {"items": {}, "interactions": 0, "unknown": 0,
                    "mobileUsers": set(), "webUsers": set()} for key in ("current", "previous")}
    for group in analytics_events_collection.aggregate(pipeline):
        key = group["_id"]
        target = result[key["period"]]
        mobile = set(group["mobileUsers"]) & eligible_ids["mobile"]
        web = set(group["webUsers"]) & eligible_ids["web"]
        target["mobileUsers"].update(mobile)
        target["webUsers"].update(web)
        target["interactions"] += group["interactions"]
        target["unknown"] += group["unknownRegionInteractions"]
        target["items"][(key["contentType"], key["contentId"])] = {
            "interactions": group["interactions"], "interactedUsers": len(mobile) + len(web),
        }
    return result


def ranked_content(snapshots, activity, total_users):
    rows = []
    for content in snapshots:
        counts = activity["items"].get((content["contentTypeKey"], content["contentId"]), {})
        users = counts.get("interactedUsers", 0)
        rows.append({key: value for key, value in {
            **content, "interactedUsers": users, "interactions": counts.get("interactions", 0),
            "engagementRate": users / total_users * 100 if total_users else 0,
        }.items() if key != "createdAt"})
    return sorted(rows, key=lambda item: (-item["interactions"], -item["engagementRate"],
                                         item["title"].lower(), item["contentType"], item["contentId"]))


def build_contents_analytics_overview(time_range: str, content_type: str, region: str) -> dict:
    get_event_content_type_values(content_type)  # Validate before database reads.
    start = get_range_start_date(time_range)
    eligible_ids = registered_account_ids(region)
    total_users = sum(len(ids) for ids in eligible_ids.values())
    snapshots = get_content_snapshots(content_type)
    activity = grouped_content_activity(time_range, content_type, region, eligible_ids, start)
    current = activity["current"]
    interacted_users = len(current["mobileUsers"]) + len(current["webUsers"])
    previous_ranks = {(item["contentType"], item["contentId"]): index + 1
                      for index, item in enumerate(ranked_content(snapshots, activity["previous"], total_users))
                      if item["interactions"] > 0}
    items = ranked_content(snapshots, current, total_users)
    if region != "all":
        items = [item for item in items if item["interactions"] > 0]
    top = []
    for rank, item in enumerate(items[:5], 1):
        previous = previous_ranks.get((item["contentType"], item["contentId"]))
        top.append({**item, "rank": rank, "previousRank": previous,
                    "trend": "up" if previous and rank < previous else "down" if previous and rank > previous else "maintained"})
    pieces = sum(not start or ((created := parse_content_datetime(item["createdAt"])) is not None and created >= start)
                 for item in snapshots)
    return {
        "sources": list(CONTENTS_ANALYTICS_PLATFORMS),
        "totalContentInteractions": current["interactions"],
        "unknownRegionInteractions": current["unknown"], "contentPieces": pieces,
        "engagementRate": interacted_users / total_users * 100 if total_users else 0,
        "interactedUsers": interacted_users, "totalRegisteredUsers": total_users,
        "topPerformingContent": top,
    }


def build_analytics_event_document(data, request: Request) -> dict:
    web_account, mobile_account = get_optional_analytics_actor(request)
    authenticated_user_id = str(web_account["_id"]) if web_account else None
    event_type = data.eventType.strip()

    if event_type not in ALLOWED_ANALYTICS_EVENTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported Health Literacy Hub analytics event",
        )

    topic = data.topic.strip() if data.topic else None
    vote = data.vote.strip() if data.vote else None
    metadata = data.metadata or {}
    client_platform = data.clientPlatform
    client_platform = client_platform.strip() if client_platform else None
    visitor_id = str(data.visitorId or "").strip()

    if event_type == "search" and not topic:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Search analytics events require a topic",
        )

    if authenticated_user_id and not client_platform:
        client_platform = "dashboard"
    if client_platform and client_platform not in CONTENTS_ANALYTICS_PLATFORMS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="clientPlatform must be mobile, website, or dashboard",
        )

    if client_platform == "dashboard" and not authenticated_user_id:
        raise HTTPException(401, "Dashboard activity requires a signed-in web account")
    if mobile_account and event_type not in PUBLIC_ANALYTICS_EVENTS:
        raise HTTPException(403, "This event requires dashboard authentication")
    if mobile_account and client_platform != "mobile":
        raise HTTPException(400, "Mobile credentials require clientPlatform mobile")
    if authenticated_user_id and client_platform == "mobile":
        raise HTTPException(400, "Dashboard credentials cannot identify a mobile user")

    if not authenticated_user_id and not mobile_account:
        if event_type not in PUBLIC_ANALYTICS_EVENTS:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="This analytics event requires authentication",
            )

        if not client_platform:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Public analytics events require clientPlatform",
            )

        if not visitor_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Public analytics events require visitorId",
            )

    if client_platform:
        metadata = {**metadata, "clientPlatform": client_platform}

    content_type = data.contentType or "all"
    if content_type != "all":
        content_type = normalize_storage_content_type(content_type)
        if content_type is None:
            raise HTTPException(status_code=400, detail="Invalid content type")

    mobile_user_id = mobile_account["id"] if mobile_account else None
    actor_user_id = mobile_user_id or authenticated_user_id or visitor_id
    account = mobile_account or web_account
    region = dashboard_region(account, USER_REGION_PATHS) if account else normalize_region(data.region)

    return {
        "event_type": event_type,
        "content_id": data.contentId,
        "content_title": data.contentTitle,
        "content_type": content_type,
        "client_platform": client_platform,
        "region": region,
        "mobile_user_id": mobile_user_id,
        "account_link_verified": mobile_account is not None,
        "web_user_id": authenticated_user_id,
        "web_account_link_verified": web_account is not None,
        "topic": topic,
        "vote": vote,
        "report_format": data.reportFormat,
        "visitor_id": visitor_id or actor_user_id,
        "user_id": actor_user_id,
        "metadata": metadata,
        "created_at": get_ph_datetime(),
    }
