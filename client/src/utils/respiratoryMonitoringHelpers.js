export const RESPIRATORY_SYMPTOMS = [
    { value: "cough", key: "cough", label: "Cough", color: "#32418C" },
    { value: "shortness of breath", key: "shortness_of_breath", label: "Shortness of breath", color: "#2572A5" },
    { value: "wheezing", key: "wheezing", label: "Wheezing", color: "#9BCC33" },
];

export const RESPIRATORY_TEMPERATURE_COLOR = "#FBD117";

const finiteNumber = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;

export function buildRespiratoryMonitoringRows(summary, environment) {
    const reports = new Map((summary?.symptom_trends || []).map((row) => [row.date, row]));
    const readings = new Map((environment?.daily || []).map((row) => [row.date, row]));
    const start = (summary?.period_start || environment?.requested_start || "").slice(0, 10);
    const end = (summary?.period_end || environment?.requested_end || "").slice(0, 10);
    return [...new Set([...reports.keys(), ...readings.keys()])]
        .filter((date) => (!start || date >= start) && (!end || date <= end))
        .sort()
        .map((date) => {
            const report = reports.get(date);
            const reading = readings.get(date);
            return {
                date,
                ...Object.fromEntries(RESPIRATORY_SYMPTOMS.map(({ value, key }) => [
                    key, report ? finiteNumber(report.symptom_counts?.[value] ?? 0) : null,
                ])),
                temperature: finiteNumber(reading?.temperature),
                is_partial: Boolean(report?.is_partial || reading?.is_partial),
            };
        });
}
