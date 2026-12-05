"""Build read-only daily report counts and validate the private forecast response.

No text, personal fields, coordinates, or report identifiers leave this adapter.
Missing/unfinished days are unavailable, never synthetic zero observations.
"""

from collections import Counter, defaultdict
from datetime import datetime, timedelta
import hashlib
import json
import math
import os
import re

import httpx

from helpers.analyticsAccessHelpers import get_analytics_entry_region
from helpers.dateTimeHelpers import PH_TIMEZONE, parse_analytics_datetime, is_within_surveillance_window

LABELS = ("AURI", "PN", "TB", "COVID")
MIN_DAYS, MAX_DAYS = 77, 366
MODELS = {"zero", "last_value", "seasonal_naive_7", "mean_7", "ets_add_damped_weekly", "prophet"}


class ForecastServiceError(RuntimeError):
    pass


def _classification(entry):
    analysis = entry.get("analysis") or {}
    if not isinstance(analysis, dict):
        return None
    classification = analysis.get("disease_classification") or {}
    if not isinstance(classification, dict):
        return None
    labels = analysis.get("disease_labels")
    thresholds = classification.get("thresholds_used")
    version = classification.get("model_version")
    if (
        entry.get("analysis_status") != "PROCESSED"
        or classification.get("status") != "completed"
        or not isinstance(version, str) or not version.strip()
        or not isinstance(labels, list)
        or any(not isinstance(label, str) or label not in LABELS for label in labels)
        or len(labels) != len(set(labels))
        or not isinstance(thresholds, dict) or set(thresholds) != set(LABELS)
        or any(type(value) not in (int, float) or not math.isfinite(value) or not 0 <= value <= 1
               for value in thresholds.values())
    ):
        return None
    return (version, tuple(float(thresholds[label]) for label in LABELS)), set(labels)


def build_forecast_history(entries, *, allowed_regions=None, region=None, disease="ALL", today=None, display_window=None):
    today = today or datetime.now(PH_TIMEZONE).date()
    end = today - timedelta(days=1)
    earliest = today - timedelta(days=MAX_DAYS)
    days = defaultdict(list)
    seen = {}
    invalid_days = set()
    display_counts = defaultdict(Counter)
    display_eligible = Counter()
    display_seen = set()
    selected_labels = LABELS if disease == "ALL" else (disease,)

    for entry in entries:
        source = entry.get("source_type")
        if source not in ("self_report", "social_media"):
            continue
        entry_region = get_analytics_entry_region(entry)
        if allowed_regions is not None and entry_region not in allowed_regions:
            continue
        if region and entry_region != region:
            continue
        stamp = parse_analytics_datetime(entry.get("event_time"))
        if stamp is None:
            continue
        day = stamp.date()
        # One self-report may have both a raw and processed representation.
        # Social-media analytics entries each represent a CSV row; CSV IDs are
        # not globally unique across uploads, matching the surveillance summary.
        identifier = (entry.get("report_id") or entry.get("source_id") or entry.get("_id")) if source == "self_report" else entry.get("_id")
        key = (source, str(identifier))
        # Displayed observations follow the SAME window/date-only convention as
        # the page summary, including today's partial counts. The model input
        # below still uses completed days and its independent coverage rules.
        if (
            display_window and identifier is not None and key not in display_seen
            and entry.get("analysis_status") == "PROCESSED"
            and is_within_surveillance_window(entry, *display_window)
        ):
            analysis = entry.get("analysis")
            raw_labels = analysis.get("disease_labels") if isinstance(analysis, dict) else None
            if isinstance(raw_labels, list):
                labels = {label.strip().upper() for label in raw_labels if isinstance(label, str)} & set(LABELS)
                display_counts[day].update(labels)
                display_eligible[day] += 1
                display_seen.add(key)
        if not earliest <= day <= end:
            continue
        classification = _classification(entry)
        if identifier is None:
            invalid_days.add(day)
            continue
        value = (day, classification)
        if key in seen:
            if seen[key] != value:
                invalid_days.update((day, seen[key][0]))
            continue
        seen[key] = value
        if classification is None:
            invalid_days.add(day)
        else:
            days[day].append((source, *classification))

    calendar = []
    signature = None
    reason = "history_limit"
    for offset in range(MAX_DAYS):
        day = end - timedelta(days=offset)
        rows = days.get(day, [])
        if day in invalid_days:
            reason = "incomplete_classification"
            break
        if not rows:
            reason = "missing_day"
            break
        signatures = {row[1] for row in rows}
        if len(signatures) != 1 or (signature is not None and signature not in signatures):
            reason = "classifier_changed"
            break
        signature = next(iter(signatures))
        calendar.append(day)
    calendar.reverse()
    observations = []
    source_counts = Counter()
    for day in calendar:
        rows = days[day]
        counts = Counter(label for _, _, labels in rows for label in labels)
        source_counts.update(row[0] for row in rows)
        observations.extend({
            "date": day.isoformat(), "disease_label": label,
            "post_count": counts[label], "eligible_post_count": len(rows),
        } for label in selected_labels)
    # Service fingerprint is canonical in its own label order, then date order.
    observations.sort(key=lambda row: (LABELS.index(row["disease_label"]), row["date"]))
    coverage = {
        "history_start": calendar[0].isoformat() if calendar else None,
        "history_end": end.isoformat(), "history_days": len(calendar),
        "minimum_history_days": MIN_DAYS, "maximum_history_days": MAX_DAYS,
        "coverage_stop_reason": reason, "source_report_counts": dict(source_counts),
        "classifier_version": signature[0] if signature else None,
        "classification_thresholds": dict(zip(LABELS, signature[1])) if signature else None,
    }
    if display_window:
        start, stop = display_window
        display_days = [start.date() + timedelta(days=i) for i in range((stop.date() - start.date()).days + 1)]
        coverage.update({
            "display_period_start": start.isoformat(), "display_period_end": stop.isoformat(),
            "observed_history": [
                {"date": day.isoformat(), "disease_label": label,
                 "report_count": display_counts[day][label] if display_eligible[day] else None,
                 "is_partial": day == stop.date() or (day == start.date() and bool(start.hour or start.minute or start.second or start.microsecond))}
                for day in display_days for label in selected_labels
            ],
        })
    if len(calendar) < MIN_DAYS:
        reasons = {
            "incomplete_classification": "Some reports on the next required day are not fully classified.",
            "missing_day": "The next required day has no observed reports.",
            "classifier_changed": "The next required day uses different disease-model versions or thresholds.",
        }
        return {
            "status": "unavailable", "reason": "insufficient_history", **coverage,
            "message": f"Forecast unavailable: at least {MIN_DAYS} consecutive completed days of classified reports ending yesterday are needed. {len(calendar)} days are available. " + reasons.get(reason, ""),
        }, []
    return {"status": "available", **coverage}, observations


def _number(value):
    if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
        raise ValueError("Invalid forecast number")
    return value


def validate_forecast(payload, observations, coverage):
    """Validate only fields exposed by the dashboard, without ML dependencies."""
    fingerprint = "sha256:" + hashlib.sha256(json.dumps(
        observations, sort_keys=True, separators=(",", ":"),
    ).encode()).hexdigest()
    if (
        payload["origin_date"] != coverage["history_end"]
        or payload["timezone"] != "Asia/Manila"
        or type(payload["horizon_days"]) is not int or payload["horizon_days"] != 7
        or type(payload["history_days"]) is not int or payload["history_days"] != coverage["history_days"]
        or payload["input_fingerprint"] != fingerprint
        or not re.fullmatch(r"sha256:[0-9a-f]{64}", payload["forecast_version"])
    ):
        raise ValueError("Forecast metadata does not match the requested history")
    labels = {row["disease_label"] for row in observations}
    results = payload["results"]
    if not isinstance(results, list) or len(results) != len(labels) or {row["disease_label"] for row in results} != labels:
        raise ValueError("Incomplete disease forecasts")
    origin = datetime.fromisoformat(coverage["history_end"]).date()
    expected_dates = [(origin + timedelta(days=i)).isoformat() for i in range(1, 8)]
    validated = []
    for row in results:
        forecast = row["forecast"]
        if row["model"] not in MODELS or not isinstance(forecast, list) or [item["date"] for item in forecast] != expected_dates:
            raise ValueError("Invalid model or forecast dates")
        predictions = [{"date": item["date"], "predicted_report_count": _number(item["predicted_post_count"])} for item in forecast]
        mae, rmse = _number(row["validation_mae"]), _number(row["validation_rmse"])
        candidates = row["candidate_metrics"]
        if not isinstance(candidates, list) or not 4 <= len(candidates) <= len(MODELS):
            raise ValueError("Invalid model evaluation")
        metrics = {}
        for candidate in candidates:
            name = candidate["model"]
            if name not in MODELS or name in metrics or type(candidate["n"]) is not int or candidate["n"] != 21:
                raise ValueError("Invalid validation candidates")
            metrics[name] = (_number(candidate["mae"]), _number(candidate["rmse"]))
        if not {"zero", "last_value", "seasonal_naive_7", "mean_7"} <= set(metrics) or metrics.get(row["model"]) != (mae, rmse):
            raise ValueError("Selected validation metrics do not match")
        surge = row["surge"]
        week_total = sum(item["predicted_report_count"] for item in predictions)
        past = [item["post_count"] for item in observations if item["disease_label"] == row["disease_label"]][-56:]
        totals = [sum(past[i:i + 7]) for i in range(0, 56, 7)]
        mean = sum(totals) / 8
        std = math.sqrt(sum((value - mean) ** 2 for value in totals) / 7)
        threshold = mean + 2 * std
        if (
            surge["rule"] != "weekly_mean_plus_2_sample_sd_v1"
            or type(surge["flag"]) is not bool or surge["flag"] != (week_total > threshold)
            or not math.isclose(_number(surge["threshold"]), threshold, rel_tol=1e-10, abs_tol=1e-10)
            or not math.isclose(_number(surge["predicted_week_total"]), week_total, rel_tol=1e-10, abs_tol=1e-10)
        ):
            raise ValueError("Inconsistent forecast totals")
        validated.append({
            "disease_label": row["disease_label"], "model": row["model"],
            "validation_mae": mae, "validation_rmse": rmse, "forecast": predictions,
            "weekly_signal_flag": surge["flag"], "weekly_signal_threshold": threshold,
        })
    return {"forecast_version": payload["forecast_version"], "input_fingerprint": fingerprint,
            "origin_date": coverage["history_end"], "horizon_days": 7, "results": validated}


def fetch_forecast(observations, coverage):
    try:
        timeout = float(os.getenv("HEALTHPH_FORECAST_TIMEOUT_SECONDS", "120"))
        if not math.isfinite(timeout) or timeout <= 0:
            raise ValueError("Invalid timeout")
        origin = os.getenv("HEALTHPH_FORECAST_URL", "http://127.0.0.1:8005").rstrip("/")
        with httpx.Client(timeout=timeout, trust_env=False, follow_redirects=False) as client:
            response = client.post(f"{origin}/v1/outbreak/forecast", json={"observations": observations, "model": "auto"})
            response.raise_for_status()
        return validate_forecast(response.json(), observations, coverage)
    except httpx.TimeoutException as error:
        raise ForecastServiceError("Forecasting took too long. Please try again.") from error
    except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError) as error:
        raise ForecastServiceError("Unable to load a valid forecast. Please check the forecasting service and try again.") from error
