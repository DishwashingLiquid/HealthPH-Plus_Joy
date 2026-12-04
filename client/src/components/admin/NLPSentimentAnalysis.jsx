/* eslint-disable react/prop-types */
import { useSelector } from "react-redux";
import {
    Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
    ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import LoadingSkeleton, { ChartSkeleton } from "../LoadingSkeleton";
import { ToolbarButton } from "../ToolbarControls";
import EmptyState from "./EmptyState";
import LabeledPieChart from "./LabeledPieChart";
import { useFetchNlpSentimentSummaryQuery } from "../../features/api/analyticsEntriesSlice";
import { getRequestErrorMessage } from "../../utils/apiErrorHelpers";

const COLORS = { calm: "#32418C", worried: "#FBD117" };
const NAMES = { calm: "Calm", worried: "Worried" };
const AXIS_TICK = { fontSize: 13, fontWeight: 600, fill: "#344054" };
const AXIS_CAPTION = { fontSize: 14, fontWeight: 700, fill: "#344054" };
const shortDate = (value) => new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila", month: "short", day: "numeric",
}).format(new Date(`${value}T00:00:00+08:00`));

export default function NLPSentimentAnalysis({ printing }) {
    const user = useSelector((state) => state.auth.user);
    const { currentData: summary, isFetching, isError, error, refetch } = useFetchNlpSentimentSummaryQuery(undefined, {
        pollingInterval: 5000, skipPollingIfUnfocused: true, refetchOnMountOrArgChange: true,
    });
    const initialLoading = !summary && isFetching;
    const total = summary?.scored_reports ?? 0;
    const pending = (summary?.pending_reports ?? 0) + (summary?.failed_reports ?? 0);
    const rows = summary?.regions ?? [];
    const trends = summary?.trends ?? [];
    // Thin only the date labels: every report date stays in the plotted series and printout.
    const dateStep = Math.max(2, Math.ceil(trends.length / 8));
    const trendTicks = trends.filter((_, index) => index % dateStep === 0 || index === trends.length - 1).map(({ date }) => date);
    const distribution = (summary?.distribution ?? []).map((item) => ({ name: NAMES[item.label], value: item.count, label: item.label, color: COLORS[item.label] }));

    const print = () => {
        if (!summary || isError || isFetching || !total) return;
        printing.startPrint({
            title: "NLP Insights — Sentiment Analysis", subtitle: "Calm and worried classifications of self-reports and social-media texts",
            generatedAt: new Date().toISOString(), generatedBy: [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Unavailable",
            totalLabel: "Reports with sentiment results", totalReports: total,
            filters: [{ label: "Sources", value: "Self-reports and social-media datasets" }, { label: "Period", value: "All recorded report dates" }],
            notes: ["Results use the model's calm/worried labels and are not clinical assessments.",
                `${pending} reports are awaiting sentiment analysis or retry; ${summary.processing_reports ?? 0} are processing.`,
                "Trends use the report/post date in Philippine time, not the date sentiment processing was run.",
                ...(summary.undated_reports ? [`${summary.undated_reports} scored reports have no valid report/post date and are excluded from the trend.`] : []),
                ...(summary.ineligible_reports ? [`${summary.ineligible_reports} processed reports have missing or overly long text and are excluded from sentiment results.`] : [])],
            sections: [
                { title: "Sentiment Distribution", itemLabel: "Sentiment", shareLabel: "Percentage of Scored Reports", rows: distribution.map((item) => ({ label: item.name, count: item.value, share: (item.value / total * 100).toFixed(2) })) },
                { title: "Sentiment by Region", columns: [
                    { key: "region", label: "Region", width: 50 }, { key: "calm", label: "Calm", width: 25, align: "right" }, { key: "worried", label: "Worried", width: 25, align: "right" },
                ], rows: rows.map((row) => ({ ...row, region: row.region === "UNMAPPED" ? "Region unavailable" : row.region })) },
                { title: "Sentiment Trends", columns: [
                    { key: "date", label: "Report/Post Date", width: 50 }, { key: "calm", label: "Calm", width: 25, align: "right" }, { key: "worried", label: "Worried", width: 25, align: "right" },
                ], rows: summary.trends },
            ],
        });
    };
    const empty = <EmptyState iconName="Information" heading="No Sentiment Results Yet" content="Results appear after self-reports or social-media datasets are processed in Data Management." />;

    return (
        <div className="flex flex-col gap-[10px]">
            <div className="flex justify-end rounded-[12px] border border-[#E5E5E5] bg-white p-[16px]">
                <ToolbarButton iconName="Printer" variant="primary" onClick={print} disabled={!total || isError || isFetching || printing.isPrinting}>
                    {printing.isPrinting ? "Preparing..." : "Print"}
                </ToolbarButton>
            </div>
            {printing.printError && <p role="alert" className="text-sm text-[#B42318]">{printing.printError}</p>}
            {isError ? <div className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]"><EmptyState iconName="Error" heading="Unable to Load Sentiment Results" content={getRequestErrorMessage(error, "Please try loading the results again.")}>
                <ToolbarButton onClick={refetch}>Retry</ToolbarButton>
            </EmptyState></div> : <div className="grid grid-cols-1 gap-[10px] xl:grid-cols-3">
                <section className="flex min-w-0 min-h-[360px] flex-col rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
                    <h2 className="text-[18px] font-semibold text-gray-800">Sentiment Distribution</h2>
                    <p className="mb-[12px] text-sm text-gray-500">Calm and worried classifications from self-reports and social media datasets.</p>
                    {initialLoading ? <ChartSkeleton variant="pie" /> : !total ? empty : (
                        <LabeledPieChart
                            data={distribution}
                            dataKey="value"
                            height={240}
                            tooltipFormatter={(value, name) => [`${Number(value).toLocaleString()} reports (${(Number(value) / total * 100).toFixed(1)}%)`, name]}
                        />
                    )}
                    {(initialLoading || total > 0) && (
                        <p className="mt-[10px] text-center text-sm text-gray-500">
                            {initialLoading ? <LoadingSkeleton className="h-[14px] w-[36px]" /> : total.toLocaleString()} reports with sentiment results.
                        </p>
                    )}
                </section>
                <section className="min-w-0 min-h-[360px] rounded-[12px] border border-[#E5E5E5] bg-white p-[20px] xl:col-span-2">
                    <h2 className="text-[18px] font-semibold text-gray-800">Sentiment by Region</h2>
                    <p className="mb-[12px] text-sm text-gray-500">Calm and worried report counts from self-reports and social media datasets, grouped by region.</p>
                    {initialLoading ? <ChartSkeleton /> : !rows.length ? empty : <ResponsiveContainer width="100%" height={320}>
                            <BarChart data={rows.map((row) => ({ ...row, region: row.region === "UNMAPPED" ? "Unknown" : row.region }))} margin={{ top: 12, left: 8, right: 16, bottom: 8 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="region" interval="preserveStartEnd" minTickGap={8} angle={-45} textAnchor="end" height={84} tick={AXIS_TICK} label={{ value: "Region", position: "insideBottom", offset: 18, style: AXIS_CAPTION }} />
                                <YAxis allowDecimals={false} width={64} tick={AXIS_TICK} label={{ value: "Reports", angle: -90, position: "insideLeft", style: AXIS_CAPTION }} />
                                <Tooltip /><Legend iconType="circle" wrapperStyle={{ paddingTop: 12 }} formatter={(value) => <span className="text-[13px] text-[#344054]">{value}</span>} /><Bar dataKey="calm" name="Calm" stackId="reports" fill={COLORS.calm} isAnimationActive={false} /><Bar dataKey="worried" name="Worried" stackId="reports" fill={COLORS.worried} isAnimationActive={false} />
                            </BarChart>
                        </ResponsiveContainer>}
                </section>
                <section className="min-w-0 min-h-[380px] rounded-[12px] border border-[#E5E5E5] bg-white p-[20px] xl:col-span-3">
                    <h2 className="text-[18px] font-semibold text-gray-800">Sentiment Trends Over Time</h2>
                    <p className="mb-[12px] text-sm text-gray-500">Daily sentiment counts from self-reports and social media datasets, by report/post date.</p>
                    {initialLoading ? <ChartSkeleton /> : !trends.length ? <EmptyState iconName="Information" heading="No Dated Sentiment Results" content="This chart requires sentiment results with a valid report/post date." /> :
                            <ResponsiveContainer width="100%" height={300}>
                                <LineChart data={trends} margin={{ top: 12, right: 20, left: 8, bottom: 12 }}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="date" ticks={trendTicks} tickFormatter={shortDate} interval="preserveStartEnd" minTickGap={32} height={56} tick={AXIS_TICK} label={{ value: "Report/Post Date", position: "insideBottom", offset: 12, style: AXIS_CAPTION }} />
                                    <YAxis allowDecimals={false} width={64} tick={AXIS_TICK} label={{ value: "Reports", angle: -90, position: "insideLeft", style: AXIS_CAPTION }} />
                                    <Tooltip labelFormatter={shortDate} /><Legend iconType="circle" wrapperStyle={{ paddingTop: 12 }} formatter={(value) => <span className="text-[13px] text-[#344054]">{value}</span>} />
                                    <Line type="linear" dataKey="calm" name="Calm" stroke={COLORS.calm} strokeWidth={2} dot={trends.length <= 30 ? { r: 2 } : false} isAnimationActive={false} /><Line type="linear" dataKey="worried" name="Worried" stroke={COLORS.worried} strokeWidth={2} dot={trends.length <= 30 ? { r: 2 } : false} isAnimationActive={false} />
                                </LineChart>
                            </ResponsiveContainer>}
                    {Boolean(summary?.undated_reports) && <p className="mt-[8px] text-xs text-gray-500">{summary.undated_reports} scored reports have no valid report/post date and are excluded from this trend.</p>}
                </section>
            </div>}
        </div>
    );
}
