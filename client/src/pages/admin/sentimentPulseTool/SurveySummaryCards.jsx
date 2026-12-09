import PropTypes from "prop-types";
import LoadingSkeleton from "../../../components/LoadingSkeleton";
import { formatShare, surveyCardSentiment, formatCount } from "./sentimentContract";
import { formatPhDateTime, parsePhDate } from "../../../utils/dateTimeHelpers";

const monthLabel = (month) => {
  const date = parsePhDate(`${month}-01`);
  return date ? new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", month: "short", year: "numeric" }).format(date) : "Unavailable";
};
const cardClass = "min-w-0 rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]";
const headingClass = "mb-[8px] text-sm text-gray-500";
const valueClass = "text-[28px] font-semibold leading-tight text-gray-800";
const detailClass = "mt-[6px] text-xs text-gray-500";

export default function SurveySummaryCards({ summary, isLoading, isError, sentimentReport, isSentimentLoading, isSentimentError, onRetry }) {
  const assessment = surveyCardSentiment(sentimentReport);
  const sentimentLabel = ({ "Not configured": "Not available", "No eligible feedback": "No answers to analyze", "Not processed": "No results yet" })[assessment.label] || assessment.label;
  const change = summary?.responseChangePercent;
  const changeText = !summary ? "Unavailable" : change === null ? summary.surveyResponses === 0 ? "No responses yet" : "No comparison yet"
    : Number.isFinite(change) ? `${change > 0 ? "↑" : change < 0 ? "↓" : "→"} ${Math.abs(change).toFixed(1)}%` : "Unavailable";
  return <div className="grid grid-cols-1 gap-[10px] md:grid-cols-2 xl:grid-cols-4" aria-busy={isLoading || isSentimentLoading}>
    {isError && <p role="alert" className="text-sm text-[#B42318] md:col-span-2 xl:col-span-4">
      {summary ? "Unable to update the summary. Showing the last loaded values." : "Unable to load the summary."}
      {onRetry && <button type="button" onClick={onRetry} className="ml-[8px] underline">Retry</button>}
    </p>}
    <div className={cardClass}>
      <h3 className={headingClass}>Sentiment Score</h3>
      <p className={valueClass}>{isSentimentLoading ? <LoadingSkeleton className="h-[28px] w-[150px]" label="Loading sentiment score..." /> : isSentimentError ? "Unavailable" : <>
        {sentimentLabel}{assessment.share !== null && <span className="text-xl"> · {formatShare(assessment.share)}{assessment.kind === "tie" ? " each" : ""}</span>}
      </>}</p>
      <p className={detailClass}>{isSentimentLoading ? <LoadingSkeleton className="h-[12px] w-[140px]" label="Loading analyzed answer count..." />
        : !isSentimentError && sentimentReport ? `${formatCount(sentimentReport.totals?.predictedAnswers)} analyzed answers` : "Analyzed mobile answers"}</p>
      {!isSentimentLoading && !isSentimentError && sentimentReport?.totals?.answersWithoutResults > 0 && <p className={detailClass}>{formatCount(sentimentReport.totals.answersWithoutResults)} without results</p>}
    </div>
    <div className={cardClass}>
      <h3 className={headingClass}>Survey Responses</h3>
      <p className={valueClass}>{isLoading ? <LoadingSkeleton className="h-[28px] w-[90px]" label="Loading survey response count..." /> : summary ? formatCount(summary.surveyResponses) : "Unavailable"}</p>
      <p className="mt-[8px] whitespace-nowrap text-xs text-gray-500">
        {isLoading ? <LoadingSkeleton className="h-[12px] w-[180px]" label="Loading response comparison..." /> : <>
          <span className={`font-semibold ${change > 0 ? "text-[#166534]" : change < 0 ? "text-[#B42318]" : "text-gray-500"}`}>{changeText}</span>
          {Number.isFinite(change) && summary?.previousPublicationMonth && ` vs ${monthLabel(summary.previousPublicationMonth)}`}
        </>}
      </p>
    </div>
    <div className={cardClass}>
      <h3 className={headingClass}>Active Regions</h3>
      <p className={valueClass}>{isLoading ? <LoadingSkeleton className="h-[28px] w-[90px]" label="Loading active regions..." /> : summary ? `${summary.activeRegions}/${summary.totalRegions}` : "Unavailable"}</p>
      <p className={`${detailClass} whitespace-nowrap`}>Regions with survey responses</p>
    </div>
    <div className={cardClass}>
      <h3 className={headingClass}>Latest Response</h3>
      <p className="text-lg font-semibold text-gray-800">{isLoading ? <LoadingSkeleton className="h-[22px] w-[190px]" label="Loading latest response date..." /> : !summary ? "Unavailable" : summary.responseCutoff ? formatPhDateTime(summary.responseCutoff) : "No responses yet"}</p>
      <p className={detailClass}>Philippine time</p>
    </div>
  </div>;
}
SurveySummaryCards.propTypes = {
  summary: PropTypes.object, isLoading: PropTypes.bool, isError: PropTypes.bool,
  sentimentReport: PropTypes.object, isSentimentLoading: PropTypes.bool, isSentimentError: PropTypes.bool, onRetry: PropTypes.func,
};
