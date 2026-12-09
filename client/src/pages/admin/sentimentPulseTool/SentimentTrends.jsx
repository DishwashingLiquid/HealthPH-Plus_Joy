/* eslint-disable react/prop-types */
import LoadingSkeleton, { ChartSkeleton } from "../../../components/LoadingSkeleton";
import { ComposedChart, BarChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import TrendsOverview from "./TrendsOverview";
import TrendsDistribution from "./TrendsDistribution";
import TrendsDetailedData from "./TrendsDetailedData";
import { SATISFACTION_COLORS, satisfactionTrendSeries, trendsMetrics } from "./trendsMetrics";
import { dailySeries, formatCount, formatShare, isShare, reportingScope, SENTIMENT_COLORS } from "./sentimentContract";

export default function SentimentTrends({ report, surveys = [], isLoading, isFetching, isError, filterError, onRefresh }) {
  if (filterError) return <Message error>{filterError}</Message>;
  if (isError) return <Message error>Unable to load results. <button type="button" onClick={onRefresh} className="underline">Try again</button></Message>;
  if (isLoading) return <SentimentTrendsSkeleton />;
  if (!report) return <Message>Results are unavailable.</Message>;
  const series = dailySeries(report);
  const satisfactionSeries = satisfactionTrendSeries(report);
  const distributions = trendsMetrics(report);
  const hasPredictions = report.totals?.predictedAnswers > 0;
  const hasSatisfaction = isShare(report.totals?.satisfactionShare);
  return (
    <div className="space-y-3" aria-busy={isFetching}>
      <p className="text-sm text-gray-600">{reportingScope(report)}</p>
      <section aria-labelledby="sentiment-overview" className="space-y-3">
      <h2 id="sentiment-overview" className="text-xl font-semibold text-gray-800">Overview</h2>
      <div className="rounded-xl border border-gray-200 bg-white p-5">
        <TrendsOverview report={report} />
        {report.excludedInvalidSubmissionDates > 0 && <p className="mt-3 text-sm text-gray-600">{formatCount(report.excludedInvalidSubmissionDates)} answers left out due to missing or invalid dates.</p>}
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="mb-4 text-lg font-semibold text-gray-800">Worried Share Over Time</h3>
          {hasPredictions ? <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={series} margin={{ top: 10, right: 5, left: 0, bottom: 15 }} accessibilityLayer>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis yAxisId="share" domain={[0, 100]} unit="%" width={45} />
              <YAxis yAxisId="count" orientation="right" allowDecimals={false} width={40} />
              <Tooltip formatter={(value, name) => [name === "Worried share" ? formatShare(value) : formatCount(value), name]} />
              <Legend />
              <Bar yAxisId="count" dataKey="predictedAnswers" name="Analyzed answers" fill="#5A6876" maxBarSize={35} />
              <Line yAxisId="share" type="linear" dataKey="worriedShare" name="Worried share" stroke={SENTIMENT_COLORS.worried} strokeWidth={3} connectNulls={false} />
            </ComposedChart>
          </ResponsiveContainer> : <Message>No analyzed answers to show.</Message>}
        </section>
        <section className="min-w-0 rounded-xl border border-gray-200 bg-white p-5">
          <h3 className="mb-4 text-lg font-semibold text-gray-800">Satisfaction Answers Over Time</h3>
          {hasSatisfaction ? <ResponsiveContainer width="100%" height={300}>
            <BarChart data={satisfactionSeries} margin={{ top: 10, right: 20, left: 0, bottom: 15 }} accessibilityLayer>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, "auto"]} allowDecimals={false} width={55} label={{ value: "Answers", angle: -90, position: "insideLeft" }} />
              <Tooltip formatter={(value, name) => [`${formatCount(value)} answers`, name]} />
              <Legend />
              <Bar dataKey="satisfiedAnswers" name="Satisfied" stackId="satisfaction" fill={SATISFACTION_COLORS.satisfied} maxBarSize={35} />
              <Bar dataKey="neutralSatisfactionAnswers" name="Neutral" stackId="satisfaction" fill={SATISFACTION_COLORS.neutral} maxBarSize={35} />
              <Bar dataKey="dissatisfiedAnswers" name="Dissatisfied" stackId="satisfaction" fill={SATISFACTION_COLORS.dissatisfied} maxBarSize={35} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer> : <Message>{report.satisfactionStatus === "not_configured" ? "Satisfaction is not available for these surveys." : "No satisfaction answers to show."}</Message>}
          {hasSatisfaction && satisfactionSeries.some((row) => row.satisfactionAnswers > 0 &&
            (row.neutralSatisfactionAnswers === null || row.dissatisfiedAnswers === null)) &&
            <p className="mt-2 text-xs text-gray-600">Some category results are not available.</p>}
        </section>
      </div>
      </section>
      <section aria-labelledby="sentiment-distributions" className="space-y-3">
        <h2 id="sentiment-distributions" className="text-xl font-semibold text-gray-800">Trends</h2>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <TrendsDistribution title="Sentiment Distribution" rows={distributions.sentiment}
            unavailable="No analyzed answers to show." />
          <TrendsDistribution title="Satisfaction Distribution" rows={distributions.satisfaction}
            unavailable={report.satisfactionStatus === "not_configured" ? "Satisfaction is not available for these surveys." : "No satisfaction answers to show."} />
        </div>
      </section>
      <TrendsDetailedData report={report} surveys={surveys} />
    </div>
  );
}

function Message({ children, error = false }) {
  return <div role={error ? "alert" : undefined} className={`rounded-lg border p-5 text-sm ${error ? "border-destructive-200 bg-destructive-50 text-destructive-700" : "border-dashed border-gray-300 bg-gray-50 text-gray-600"}`}>{children}</div>;
}

function SentimentTrendsSkeleton() {
  return <div className="space-y-3" aria-busy="true">
    <LoadingSkeleton className="h-[14px] w-[420px]" label="Loading reporting scope..." />
    <h2 className="text-xl font-semibold text-gray-800">Overview</h2>
    <div className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
      <h3 className="mb-[16px] text-lg font-semibold text-gray-800">Overall Sentiment</h3>
      <div className="grid grid-cols-1 gap-[16px] sm:grid-cols-2">
        {["Feedback Sentiment", "Rating Satisfaction"].map((title) => <div key={title} className="rounded-[8px] border border-[#E5E5E5] p-[16px]">
          <h4 className="mb-[12px] text-sm font-semibold text-gray-700">{title}</h4>
          <LoadingSkeleton className="h-[32px] w-[170px]" /><div className="mt-[12px]"><LoadingSkeleton className="h-[14px] w-[230px]" /></div>
        </div>)}
      </div>
      <div className="mt-[16px] border-t border-[#E5E5E5] pt-[16px]">
        <h4 className="mb-[10px] text-sm font-semibold text-gray-800">Answer Analysis Coverage</h4>
        <LoadingSkeleton className="h-[14px] w-[65%]" />
      </div>
    </div>
    <div className="grid grid-cols-1 gap-[12px] xl:grid-cols-2">
      {["Worried Share Over Time", "Satisfaction Answers Over Time"].map((title) => <section key={title} className="min-w-0 rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
        <h3 className="mb-[16px] text-lg font-semibold text-gray-800">{title}</h3><ChartSkeleton height={300} />
      </section>)}
    </div>
    <h2 className="text-xl font-semibold text-gray-800">Trends</h2>
    <div className="grid grid-cols-1 gap-[12px] xl:grid-cols-2">
      {["Sentiment Distribution", "Satisfaction Distribution"].map((title) => <section key={title} className="min-w-0 rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
        <h3 className="mb-[16px] text-lg font-semibold text-gray-800">{title}</h3><ChartSkeleton height={title === "Sentiment Distribution" ? 175 : 230} />
        <div className="mb-[12px] grid grid-cols-3 text-sm font-semibold text-gray-600"><span>Category</span><span>Percent</span><span className="text-right">Answers</span></div>
        {[1, 2, 3].slice(0, title === "Sentiment Distribution" ? 2 : 3).map((row) => <div key={row} className="flex justify-between border-t border-[#E5E5E5] py-[10px]"><LoadingSkeleton className="h-[14px] w-[25%]" /><LoadingSkeleton className="h-[14px] w-[20%]" /><LoadingSkeleton className="h-[14px] w-[15%]" /></div>)}
      </section>)}
    </div>
    <section className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
      <h2 className="mb-[16px] text-xl font-semibold text-gray-800">Detailed Data</h2>
      {[1, 2, 3].map((row) => <div key={row} className="flex gap-[16px] border-b border-[#E5E5E5] py-[16px]"><LoadingSkeleton className="h-[16px] w-[40%]" /><LoadingSkeleton className="h-[16px] w-[20%]" /><LoadingSkeleton className="h-[16px] w-[20%]" /></div>)}
    </section>
  </div>;
}
