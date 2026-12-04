import { formatPrintDate } from "./printHelpers";
import { formatPhDate } from "./dateTimeHelpers";
import { RESPIRATORY_SYMPTOMS, buildRespiratoryMonitoringRows } from "./respiratoryMonitoringHelpers";

export const buildSurveillancePrintReport = ({ summary, timeLabel, regionLabel, diseaseLabel, user, forecast, forecastPending = false, forecastError = false, respiratory, generatedAt = new Date().toISOString() }) => {
    const forecastReady = !forecastPending && !forecastError && forecast?.status === "available";
    const hasRespiratoryRegion = respiratory?.region && respiratory.region !== "all";
    const environment = hasRespiratoryRegion && !respiratory.isError && !respiratory.isFetching ? respiratory.environment : null;
    const respiratoryRows = buildRespiratoryMonitoringRows(summary, environment);
    const totalDetections = summary.disease_label_count;
    const diseaseRows = [
        ["TB", "Tuberculosis"],
        ["PN", "Pneumonia"],
        ["COVID", "COVID-19"],
        ["AURI", "AURI"],
    ].map(([code, label]) => ({
        label,
        count: summary.disease_counts[code] || 0,
        share: totalDetections
            ? Number(((summary.disease_counts[code] || 0) / totalDetections * 100).toFixed(1))
            : 0,
    }));

    return {
        title: "AI Surveillance",
        subtitle: "Disease Label Detections, Suspected Conditions Percentage, Symptom Frequency, Respiratory Monitoring and Trend Forecasting",
        generatedAt,
        generatedBy: [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Unavailable",
        totalLabel: "Matching processed entries",
        totalReports: summary.processed_entry_count,
        filters: [
            { label: "Time range", value: timeLabel },
            { label: "Region", value: regionLabel },
            { label: "Impact", value: diseaseLabel },
            { label: "Reporting period (PHT)", value: `${formatPrintDate(summary.period_start)} to ${formatPrintDate(summary.period_end)}` },
            { label: "Data sources", value: "Self Reports and Social Media Datasets" },
        ],
        notes: [
            `Total disease label detections: ${totalDetections.toLocaleString()}. Percentages use disease label detections as their denominator, matching the dashboard pie chart.`,
            "A report may contribute more than one disease label. When an impact is selected, only that label is counted.",
            "Symptom counts include selected self-report symptoms and non-negated extracted symptoms. Each report counts once per symptom. The complete list is included.",
            "Results are limited to the account's permitted regions. Date-only records match Philippine calendar dates covered by the reporting period.",
            "Respiratory monitoring counts reports containing cough, shortness of breath or wheezing from both sources, once per symptom per report per day. A report may appear in multiple symptom lines. Partial days follow the selected window.",
            hasRespiratoryRegion
                ? `Temperatures are available-hour daily means at ${environment?.reference_location?.name || "the selected region's reference city"}, not a regional average. ${respiratory.isFetching ? "Temperature history was still loading when this report was prepared." : respiratory.isError ? "Temperature history could not be loaded." : "Missing readings remain unavailable."}`
                : "Select a region to include its reference city's temperature. All-region report counts are still included.",
            forecastReady
                ? `Observed trend counts follow the selected time range (${formatPrintDate(forecast.display_period_start)} to ${formatPrintDate(forecast.display_period_end)}). Today and boundary days may be partial; dates without observed reports are omitted. Forecast fitting uses ${forecast.history_days} completed days (${formatPhDate(forecast.history_start)} to ${formatPhDate(forecast.history_end)}) behind the scenes. Region and impact filters apply to both. Predictions estimate full-day disease-labelled report counts from both sources, not confirmed cases or outbreak probabilities. Model selection compares historical prediction errors; values may be fractional.`
                : forecastPending ? "Forecasting was still loading when this report was prepared; predictions are not included."
                    : forecastError ? "Forecasting could not be loaded; predictions are not included."
                        : forecast?.message || "Forecast unavailable: at least 77 consecutive completed days of classified reports are needed.",
        ],
        sections: [
            {
                title: "Disease Label Detections and Suspected Conditions Percentage",
                countLabel: "Detections",
                shareLabel: "Share of detections",
                rows: diseaseRows,
            },
            {
                title: "Symptom Frequency",
                showShare: false,
                rows: (summary.symptom_counts || []).map(({ symptom, report_count }) => ({ label: symptom, count: report_count })),
            },
            ...(respiratoryRows.length ? [{
                title: "Respiratory Monitoring",
                columns: [
                    { key: "date", label: "Date", width: 18 },
                    ...RESPIRATORY_SYMPTOMS.map(({ key, label }) => ({ key, label: `${label} reports`, width: 17, align: "right" })),
                    { key: "temperature", label: "Average temperature (°C)", width: 18, align: "right" },
                    { key: "coverage", label: "Day coverage", width: 13 },
                ],
                rows: respiratoryRows.map((row) => ({
                    ...row, date: formatPhDate(row.date), coverage: row.is_partial ? "Partial day" : "Full day",
                })),
            }] : []),
            ...(forecastReady ? [{
                title: "Observed Trend Counts — Selected Time Range",
                columns: [
                    { key: "date", label: "Date", width: 30 },
                    { key: "disease", label: "Disease label", width: 25 },
                    { key: "count", label: "Reports", width: 20, align: "right" },
                    { key: "coverage", label: "Day coverage", width: 25 },
                ],
                rows: (forecast.observed_history || []).filter((row) => row.report_count !== null).map((row) => ({
                    date: formatPhDate(row.date), disease: row.disease_label, count: row.report_count,
                    coverage: row.is_partial ? "Partial day" : "Full day",
                })),
            }, {
                title: "Seven-Day Trend Forecast",
                columns: [
                    { key: "date", label: "Date", width: 25 },
                    { key: "disease", label: "Disease label", width: 25 },
                    { key: "count", label: "Predicted reports", width: 25, align: "right" },
                    { key: "model", label: "Selected method", width: 25 },
                ],
                rows: forecast.results.flatMap((result) => result.forecast.map((row) => ({
                    day: row.date, date: formatPhDate(row.date), disease: result.disease_label,
                    count: Number(row.predicted_report_count.toFixed(1)), model: result.model,
                }))).sort((a, b) => a.day.localeCompare(b.day)),
            }] : []),
        ],
    };
};
