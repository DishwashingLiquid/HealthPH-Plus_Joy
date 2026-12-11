import unittest
from datetime import datetime, timedelta

from pymongo.errors import PyMongoError

from helpers.processedSelfReportHelpers import dashboard, symptom_alert_reads


class Deliveries:
    def __init__(self, rows):
        self.rows = rows

    def find(self, query, projection):
        window = query["readAt"]
        return [row for row in self.rows if row.get("status") == query["status"]
                and isinstance(row.get("readAt"), datetime)
                and window["$gte"] <= row["readAt"] <= window["$lte"]]


class Alerts:
    def __init__(self, rows):
        self.rows = rows

    def find(self, query, projection):
        return [row for row in self.rows if row["_id"] in query["_id"]["$in"]
                and row["source"] == query["source"] and row["status"] == query["status"]
                and ("region" not in query or row["region"] in query["region"]["$in"])]


class SymptomAlertReadsTest(unittest.TestCase):
    def test_counts_first_reads_per_recipient_and_filters_alerts_and_periods(self):
        start = datetime(2026, 12, 1)
        end = start + timedelta(days=1)
        previous = start - timedelta(days=1, microseconds=1)
        def row(alert, user, at, status="Prepared"):
            return {"alertId": alert, "mobileUserId": user, "readAt": at, "status": status}
        rows = [row(1, "a", start), row(1, "a", start), row(1, "b", end),
                row(1, "c", previous), row(1, "d", start - timedelta(microseconds=1)),
                row(1, "e", end + timedelta(microseconds=1)), row(1, "f", None),
                row(1, "g", start, "Pending"), row(2, "a", start), row(3, "a", start)]
        alerts = Alerts([{"_id": 1, "source": "automated_regional_summary", "status": "Published", "region": "NCR"},
                         {"_id": 2, "source": "manual", "status": "Published", "region": "NCR"},
                         {"_id": 3, "source": "automated_regional_summary", "status": "Published", "region": "CAR"}])
        result = symptom_alert_reads(Deliveries(rows), alerts, previous, start, end, ["NCR"])
        self.assertEqual((result["current"], result["previous"], result["percentage"]), (2, 2, 0))
        self.assertTrue(result["isAvailable"])

    def test_empty_and_unavailable_sources(self):
        start = datetime(2026, 12, 1)
        self.assertEqual(symptom_alert_reads(Deliveries([]), Alerts([]), start, start, start)["current"], 0)
        self.assertFalse(symptom_alert_reads(None, Alerts([]), start, start, start)["isAvailable"])
        class Broken:
            def find(self, *args):
                raise PyMongoError("unavailable")
        self.assertFalse(symptom_alert_reads(Broken(), Alerts([]), start, start, start)["isAvailable"])

    def test_dashboard_includes_metric(self):
        class Repository:
            def records(self, **kwargs):
                return []
        start = datetime(2026, 12, 1)
        result = dashboard(Repository(), start, start, deliveries=Deliveries([]), alerts=Alerts([]))
        self.assertEqual(result["userAnalytics"]["symptomAlertsRead"]["current"], 0)


if __name__ == "__main__":
    unittest.main()
