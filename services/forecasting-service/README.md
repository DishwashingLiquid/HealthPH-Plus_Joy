# Forecasting service

The `healthph_forecasting` package is copied from the updated local
`Downloads/forecasting-service` handoff. It includes Prophet support; the older
`Downloads/outbreak-forecasting-service` export has different source and omits
Prophet from its requirements. The original runtime source is preserved here.
The integration requirements explicitly pin compatible dependencies, with SciPy
1.17.1 on Python 3.11 because SciPy 1.18 requires Python 3.12 or newer.

No saved weights, model ZIP, training CSV, or upstream API is needed. The service
fits and compares statistical candidates from each supplied daily count history.
The result is seven days of expected report-signal counts, not confirmed cases,
outbreak probabilities, or confidence intervals.

The service accepts 77–366 consecutive completed days, one to four disease
labels (TB, PN, COVID, AURI), and positive eligible-report counts on every day.
Observed zero disease detections are valid only on days with classified reports.
Missing dates, mixed calendars, invalid counts, and today's partial data are
rejected. Validation compares three chronological seven-day folds; final fitting
uses only the provided history. Runtime source and dependency versions are
fingerprinted in the response.

The dashboard aggregates saved disease results from self-reports and social
media. This combined source is an application integration choice; it changes the
interpretation from the research handoff's sampled social-post counts to combined
report signals. The model is not asked to classify report text again. Changes in
reporting volume/source mix can affect the forecast.

For standalone local use, install `requirements-inference.txt` in a separate
virtual environment, then run `python -m healthph_forecasting.api --port 8005`
from this folder. Port 8004 remains reserved for the optional XLM-R service.
The shared Render worker starts this API internally on port 8005, serializes CPU
work with the NLP models, and caches a bounded number of identical forecasts.

Private endpoints:

- `GET /health/live`
- `GET /health/ready`
- `POST /v1/outbreak/forecast`

The browser uses the protected dashboard endpoint rather than these private
routes. The observed chart series follows the dashboard's 24-hour/7-day/30-day
filter. A longer completed-day history is used behind the scenes for forecasting.
Today's observed counts and boundary days may be partial; model forecasts are
full-day estimates. Region and disease access checks apply to both series.
Insufficient coverage remains unavailable; it is never
filled with invented observations.
