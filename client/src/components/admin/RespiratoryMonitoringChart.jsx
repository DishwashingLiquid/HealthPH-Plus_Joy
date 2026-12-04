/* eslint-disable react/prop-types */
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartSkeleton } from "../LoadingSkeleton";
import { formatPhDate } from "../../utils/dateTimeHelpers";
import { getRequestErrorMessage } from "../../utils/apiErrorHelpers";
import {
    RESPIRATORY_SYMPTOMS, RESPIRATORY_TEMPERATURE_COLOR, buildRespiratoryMonitoringRows,
} from "../../utils/respiratoryMonitoringHelpers";

export default function RespiratoryMonitoringChart({
    region, summary, isSummaryFetching, isSummaryError, onRetrySummary,
    environmentQuery,
}) {
    const hasRegion = Boolean(region) && region !== "all";
    const environment = !hasRegion || environmentQuery.isError ? null : environmentQuery.currentData;
    const reports = isSummaryError ? null : summary;
    const points = buildRespiratoryMonitoringRows(reports, environment);
    const hasReadings = points.some((row) => row.temperature !== null);
    const hasReports = points.some((row) => RESPIRATORY_SYMPTOMS.some(({ key }) => row[key] !== null));
    const loading = isSummaryFetching || (hasRegion && environmentQuery.isFetching);

    return (
        <>
            <p className="mb-[12px] text-sm text-gray-500">
                Daily respiratory symptom reports from self-reports and social media datasets, alongside average temperature.
            </p>
            {loading ? (
                <ChartSkeleton label="Loading respiratory monitoring..." />
            ) : !hasReports && !hasReadings ? (
                <div role="status" className="flex h-[280px] items-center justify-center text-center text-sm text-gray-500">
                    Respiratory and environmental data are unavailable for these filters.
                </div>
            ) : (
                <>
                    <div role="img" aria-label="Daily cough, shortness of breath and wheezing report counts with average temperature in degrees Celsius">
                        <ResponsiveContainer width="100%" height={280}>
                            <LineChart data={points} margin={{ top: 12, right: 0, bottom: 0, left: 0 }}>
                                <CartesianGrid stroke="#E5E5E5" strokeDasharray="3 3" />
                                <XAxis dataKey="date" minTickGap={28} tick={{ fontSize: 11 }} tickFormatter={(value) => formatPhDate(value).replace(/, \d{4}$/, "")} />
                                <YAxis yAxisId="reports" width={42} domain={[0, "auto"]} allowDecimals={false} tick={{ fontSize: 11, fill: "#32418C" }} label={{ value: "Reports", angle: -90, position: "insideLeft", style: { fontSize: 11, fill: "#32418C" } }} />
                                {hasReadings && <YAxis yAxisId="environment" orientation="right" width={52} domain={["auto", "auto"]} tick={{ fontSize: 11, fill: "#465360" }} label={{ value: "°C", angle: 90, position: "insideRight", style: { fontSize: 11, fill: "#465360" } }} />}
                                <Tooltip
                                    labelFormatter={(value, payload) => `${formatPhDate(value)}${payload?.[0]?.payload?.is_partial ? " · Partial day" : ""}`}
                                    formatter={(value, name, item) => item.dataKey === "temperature"
                                        ? [`${Number(value).toLocaleString(undefined, { maximumFractionDigits: 1 })} °C`, "Average temperature"]
                                        : [Number(value).toLocaleString(), name]}
                                    contentStyle={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E5E5", borderRadius: 8 }}
                                />
                                {RESPIRATORY_SYMPTOMS.map(({ key, label, color }) => (
                                    <Line key={key} yAxisId="reports" dataKey={key} name={`${label} reports`} type="linear" stroke={color} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} isAnimationActive={false} />
                                ))}
                                {hasReadings && <Line yAxisId="environment" dataKey="temperature" name="Average temperature (°C)" type="linear" stroke={RESPIRATORY_TEMPERATURE_COLOR} strokeWidth={2} strokeDasharray="5 3" dot={{ r: 2 }} connectNulls={false} isAnimationActive={false} />}
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                    <ul aria-label="Respiratory monitoring legend" className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[13px] text-gray-700">
                        {RESPIRATORY_SYMPTOMS.map(({ key, label, color }) => (
                            <li key={key} className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />{label} reports</li>
                        ))}
                        {hasReadings && <li className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: RESPIRATORY_TEMPERATURE_COLOR }} />Average temperature (°C)</li>}
                    </ul>
                </>
            )}
            {!hasRegion && !loading && <p role="status" className="mt-2 text-xs text-gray-500">Select a region in the page filters to include its reference city&apos;s temperature.</p>}
            {!loading && isSummaryError && (
                <p role="alert" className="mt-2 text-xs text-[#B42318]">Report counts could not be loaded. <button type="button" className="font-semibold underline" onClick={onRetrySummary}>Retry reports</button></p>
            )}
            {hasRegion && !loading && (environmentQuery.isError || !hasReadings) && (
                <p role="alert" className="mt-2 text-xs text-[#B42318]">
                    {environmentQuery.isError ? getRequestErrorMessage(environmentQuery.error, "Environmental history could not be loaded.") : "Temperature history is unavailable for this period."}
                    {" "}<button type="button" className="font-semibold underline" onClick={() => environmentQuery.refetch()}>Retry environment</button>
                </p>
            )}
            {hasRegion && environment?.reference_location && (
                <p className="mt-2 text-xs text-gray-500">
                    Environmental reference: {environment.reference_location.name}. Daily model estimates, not a regional average.
                    {" "}<a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="underline">Open-Meteo</a>.
                    {environment.weather_coverage?.status === "partial" && " Some hourly readings are missing."}
                </p>
            )}
        </>
    );
}
