/* eslint-disable react/prop-types */
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartSkeleton } from "../LoadingSkeleton";
import { getRequestErrorMessage } from "../../utils/apiErrorHelpers";
import { formatPhDate } from "../../utils/dateTimeHelpers";

const CONDITIONS = [
    { code: "TB", name: "Tuberculosis", color: "#32418C" },
    { code: "PN", name: "Pneumonia", color: "#2572A5" },
    { code: "COVID", name: "COVID-19", color: "#9BCC33" },
    { code: "AURI", name: "AURI", color: "#FBD117" },
];

export default function ForecastTrendChart({ data, isFetching, isError, error, onRetry }) {
    const available = data?.status === "available";
    const conditions = CONDITIONS.filter(({ code }) => data?.results?.some((row) => row.disease_label === code));
    const byDate = new Map();
    const add = (date, key, value) => {
        if (!byDate.has(date)) byDate.set(date, { date });
        byDate.get(date)[key] = value;
    };
    if (available) {
        for (const row of data.observed_history || []) {
            add(row.date, `${row.disease_label}_actual`, row.report_count);
            byDate.get(row.date).isPartial = row.is_partial;
        }
        for (const result of data.results) {
            for (const row of result.forecast) add(row.date, `${result.disease_label}_forecast`, row.predicted_report_count);
        }
    }
    const points = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));

    return (
        <>
            <p className="mb-[12px] text-sm text-gray-500">
                Observed and forecast disease-report trends from self-reports and social media datasets.
            </p>
            {isFetching ? (
                <ChartSkeleton label="Loading forecast..." />
            ) : isError ? (
                <div role="alert" className="flex h-[280px] flex-col items-center justify-center gap-3 text-center text-sm text-[#B42318]">
                    <p>{getRequestErrorMessage(error, "Unable to load forecasting. Please try again.")}</p>
                    <button type="button" onClick={onRetry} className="font-semibold underline">Retry</button>
                </div>
            ) : !available ? (
                <p role="status" className="flex h-[280px] items-center justify-center text-center text-sm text-gray-500">
                    {data?.message || "Forecast unavailable: at least 77 consecutive completed days of classified reports are needed."}
                </p>
            ) : (
                <>
                    <div role="img" aria-label="Daily observed and forecast disease-labelled report counts">
                        <ResponsiveContainer width="100%" height={280}>
                            <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E5E5E5" />
                                <XAxis dataKey="date" minTickGap={24} tickFormatter={(value) => formatPhDate(value).replace(/, \d{4}$/, "")} tick={{ fontSize: 11 }} />
                                <YAxis width={38} domain={[0, "auto"]} tick={{ fontSize: 11 }} />
                                <Tooltip
                                    labelFormatter={formatPhDate}
                                    formatter={(value, name, item) => [
                                        Number(value).toLocaleString(undefined, { maximumFractionDigits: 1 }),
                                        name.endsWith("observed") && item.payload.isPartial ? `${name} (partial day)` : name,
                                    ]}
                                    contentStyle={{ backgroundColor: "#FFFFFF", border: "1px solid #E5E5E5", borderRadius: 8 }}
                                />
                                {conditions.flatMap(({ code, name, color }) => [
                                    <Line key={`${code}_actual`} type="linear" dataKey={`${code}_actual`} name={`${name} — observed`} stroke={color} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} isAnimationActive={false} />,
                                    <Line key={`${code}_forecast`} type="linear" dataKey={`${code}_forecast`} name={`${name} — forecast`} stroke={color} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />,
                                ])}
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                    <ul aria-label="Forecast chart legend" className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-2 text-[13px] text-gray-700">
                        {conditions.map(({ code, name, color }) => (
                            <li key={code} className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: color }} />{name}</li>
                        ))}
                    </ul>
                    <p className="mt-2 text-center text-xs text-gray-500">Solid: observed · Dashed: projected full-day totals · Missing observations remain gaps.</p>
                </>
            )}
        </>
    );
}
