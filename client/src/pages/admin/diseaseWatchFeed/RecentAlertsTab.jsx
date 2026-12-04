import { useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { formatDistanceToNow } from "date-fns";
import { ToolbarButton } from "../../../components/ToolbarControls";
import Icon from "../../../components/Icon";
import LoadingSkeleton from "../../../components/LoadingSkeleton";
import TablePagination from "../../../components/TablePagination";
import {
  alertIntervalLabel,
  getRunEvaluationControlState,
} from "./alertAutomation";
import { alertStatusLabel, recipientAssignmentLabel } from "./alertHistory";
import {
  formatPhDateTime,
  parsePhDate,
} from "../../../utils/dateTimeHelpers";

const REPORTS_PER_PAGE = 5;
const relativeDate = (value) => {
  const date = parsePhDate(value);

  return date
    ? formatDistanceToNow(date, { addSuffix: true })
    : "Unavailable";
};

function SelfReportCard({ alert }) {
  const timestamp = parsePhDate(alert.timestamp);
  const color = alert.hasDiseaseSignals ? "#32418C" : "#047857";
  const backgroundColor = alert.hasDiseaseSignals ? "#EEF2FF" : "#D1FAE5";

  return (
    <article className="rounded-[10px] border p-[16px]" style={{ borderColor: color, backgroundColor, color }}>
      <div className="flex items-start gap-[12px]">
        <span aria-hidden="true" className="mt-[2px] shrink-0">
          <Icon iconName="CircleAlert" width="20px" height="20px" fill="none" stroke={color} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-[16px]">
            <h3 className="min-w-0 break-words text-[16px] font-semibold leading-[24px]">
              {alert.disease}: {alert.region}
            </h3>
            <time dateTime={timestamp?.toISOString()} title={formatPhDateTime(alert.timestamp)} className="shrink-0 pt-[2px] text-xs">
              {relativeDate(alert.timestamp)}
            </time>
          </div>
          <p className="mt-[4px] break-words text-sm leading-[24px]">{alert.summary}</p>
        </div>
      </div>
    </article>
  );
}
SelfReportCard.propTypes = { alert: PropTypes.object.isRequired };

function RecentAlertsSkeleton() {
  return <>
    <div role="status">
      <span className="sr-only">Loading recent mobile alerts...</span>
      <div aria-hidden="true" className="grid grid-cols-1 gap-[12px] animate-pulse motion-reduce:animate-none">
        {Array.from({ length: REPORTS_PER_PAGE }, (_, index) => (
          <div key={index} className="rounded-[10px] border border-[#E5E5E5] bg-white p-[16px]">
            <div className="flex items-start gap-[12px]">
              <div className="mt-[2px] h-[20px] w-[20px] shrink-0 rounded-full bg-[#E4E7EB]" />
              <div className="min-w-0 flex-1">
                <div className="flex min-h-[24px] items-center justify-between gap-[16px]">
                  <div className="h-[20px] w-[50%] rounded-[6px] bg-[#E4E7EB]" />
                  <div className="h-[12px] w-[64px] shrink-0 rounded-[6px] bg-[#E4E7EB]" />
                </div>
                <div className="mt-[4px] flex min-h-[24px] items-center">
                  <div className="h-[14px] w-[85%] rounded-[6px] bg-[#E4E7EB]" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
    <TablePagination page={1} pageCount={1} first={0} last={0} total={0} itemLabel="reports" isLoading onPageChange={() => {}} />
  </>;
}

function AlertCards({ alerts }) {
  if (!alerts.length) return <p className="text-sm text-gray-500">No alerts to show yet.</p>;
  return <div className="grid grid-cols-1 gap-[12px]">{alerts.map((alert) => {
    const intervalLabel = alertIntervalLabel(alert.intervalMinutes);
    const reportCount = alert.reportCount == null ? "Report count unavailable" : `${Number(alert.reportCount).toLocaleString()} symptom ${Number(alert.reportCount) === 1 ? "report" : "reports"}`;
    // Historical messages describe the period recorded for the alert, not now.
    const message = alert.automated ? (alert.message || "").replace(/^\d+ (?:processed )?self-reports were recorded in [^\r\n]+ during the last \d+ (?:minutes?|hours?)\.\s*/, "") : alert.message;
    return <article key={alert.id} className="rounded-[12px] border border-[#E5E5E5] bg-white p-[16px]">
      <div className="flex gap-3">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FFF3CD] text-lg text-[#856404]">!</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[16px] font-semibold text-gray-800">{alert.automated ? `${alert.region || "Region unavailable"} · ${reportCount}` : alert.title}</h3>
            <div className="flex gap-2">
              {alert.automated && <span className="rounded-full bg-[#F3E8FF] px-2 py-1 text-xs font-semibold text-[#7E22CE]">Made automatically</span>}
              <span className="rounded-full bg-[#EFF8FF] px-2 py-1 text-xs font-semibold text-[#175CD3]">{alertStatusLabel(alert)}</span>
            </div>
          </div>
          {alert.automated && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-700">
            <span>Reports from: {formatPhDateTime(alert.windowStart)}</span>
            <span>Reports to: {formatPhDateTime(alert.windowEnd)}</span>
          </div>}
          {message && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-700">{message}</p>}
          <p role={alert.status === "Preparation failed" ? "alert" : undefined} className={`mt-3 text-sm font-medium ${alert.status === "Preparation failed" ? "text-[#B42318]" : "text-gray-700"}`}>{recipientAssignmentLabel(alert)}</p>
          <details className="mt-3 text-xs text-gray-500">
            <summary className="w-fit cursor-pointer font-medium text-gray-700">View alert details</summary>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-gray-500">
            <span>Alert title: {alert.title || "Unavailable"}</span>
            <span>Region: {alert.region || "Unavailable"}</span>
            <span>Alert created: {formatPhDateTime(alert.generatedAt)}{parsePhDate(alert.generatedAt) && ` (${relativeDate(alert.generatedAt)})`}</span>
            {alert.automated ? <>
              <span>Reports counted: {alert.reportCount == null ? "Unavailable" : Number(alert.reportCount).toLocaleString()}</span>
              <span>Report period: {intervalLabel}</span>
            </> : <>
              <span>{alert.status === "Sent" ? `Recipients queued ${relativeDate(alert.sentAt)}` : alert.status === "Cancelled" ? `Cancelled ${formatPhDateTime(alert.cancelledAt)}` : `Scheduled for ${formatPhDateTime(alert.scheduledAt)}`}</span>
            </>}
          </div>
          {alert.deliveryError && <p className="mt-2 text-xs text-[#B42318]">Technical details: {alert.deliveryError}</p>}
          </details>
        </div>
      </div>
    </article>;
  })}</div>;
}
AlertCards.propTypes = { alerts: PropTypes.arrayOf(PropTypes.object).isRequired };

function SectionData({ label, hasData, isLoading, isFetching, errorMessage, onRetry, children, loadingContent }) {
  return <>
    {errorMessage && <div role="alert" className="mb-3 text-sm text-[#B42318]">{errorMessage} {hasData && `Showing last loaded ${label.toLowerCase()}; this data may be out of date.`} <button type="button" onClick={onRetry} className="underline">Retry {label.toLowerCase()}</button></div>}
    {!hasData && !errorMessage && (isLoading || isFetching) && (loadingContent || <LoadingSkeleton className="h-[16px] w-[200px]" label={`Loading ${label.toLowerCase()}...`} />)}
    {hasData && children}
  </>;
}
SectionData.propTypes = { label: PropTypes.string.isRequired, hasData: PropTypes.bool, isLoading: PropTypes.bool, isFetching: PropTypes.bool, errorMessage: PropTypes.string, onRetry: PropTypes.func, children: PropTypes.node, loadingContent: PropTypes.node };

export default function RecentAlertsTab({ alerts, sentAlerts, canManageAlertSettings, onOpenAlertSettings, reportsErrorMessage, historyErrorMessage, hasReportsData, hasHistoryData, isReportsLoading, isReportsFetching, isHistoryLoading, isHistoryFetching, onRetryReports, onRetryHistory, alertSettings, settingsErrorMessage, isSettingsLoading, onRetrySettings, onRunEvaluation, isEvaluationRunning, evaluationFeedback, onRefresh, isRefreshing, refreshDisabled, refreshError, newAlertCount }) {
  const [page, setPage] = useState(1); const pageCount = Math.max(1, Math.ceil(alerts.length / REPORTS_PER_PAGE));
  const currentPage = Math.min(page, pageCount);
  const evaluationControl = getRunEvaluationControlState(settingsErrorMessage || isSettingsLoading ? null : alertSettings, isEvaluationRunning);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);
  const currentReports = useMemo(() => alerts.slice((currentPage - 1) * REPORTS_PER_PAGE, currentPage * REPORTS_PER_PAGE), [alerts, currentPage]);
  return (
    <div className="flex flex-col gap-[20px]">
      <section aria-labelledby="recent-alerts-title">
        <div className="mb-[16px] flex flex-wrap items-center justify-between gap-[12px]">
          <div className="min-w-0 flex-1 basis-[320px]">
            <h2 id="recent-alerts-title" className="text-[18px] font-semibold text-gray-800">Recent Mobile Alerts</h2>
            <p className="mt-[4px] text-sm text-gray-500">
              Review disease signals and reported symptoms from recent processed self-reports.
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-[10px]">
            <ToolbarButton onClick={onRefresh} disabled={isRefreshing || refreshDisabled} className="min-w-[120px] justify-center" aria-label={`Refresh alerts${newAlertCount ? `, ${newAlertCount} new alerts available` : ""}`}>
              {isRefreshing ? "Refreshing..." : "Refresh"}
              {newAlertCount > 0 && <span className="ml-[8px] inline-flex min-w-[22px] items-center justify-center rounded-full bg-[#32418C] px-[6px] py-[2px] text-xs font-semibold text-white">{newAlertCount.toLocaleString()}</span>}
            </ToolbarButton>
            <span role="status" className="sr-only">{newAlertCount > 0 ? `${newAlertCount} new alerts available. Refresh to display them.` : ""}</span>
            <ToolbarButton variant="primary" iconName="Edit" onClick={onOpenAlertSettings} disabled={!canManageAlertSettings} className="whitespace-nowrap">
              Alert Settings
            </ToolbarButton>
          </div>
        </div>
        {refreshError && <p role="alert" className="mb-[12px] text-sm text-[#B42318]">{refreshError}</p>}
        {settingsErrorMessage && <p role="alert" className="mb-[12px] text-sm text-[#B42318]">{settingsErrorMessage} Alert controls are unavailable until settings load. <button type="button" onClick={onRetrySettings} className="underline">Retry settings</button></p>}
        <SectionData label="Recent alerts" hasData={hasReportsData} isLoading={isReportsLoading} isFetching={isReportsFetching} errorMessage={reportsErrorMessage} onRetry={onRetryReports} loadingContent={<RecentAlertsSkeleton />}>
        <div className="grid grid-cols-1 gap-[12px]">
          {currentReports.length
            ? currentReports.map((alert) => <SelfReportCard key={alert.id} alert={alert} />)
            : <p className="rounded-[10px] bg-white p-4 text-sm text-gray-500">{reportsErrorMessage ? "The last successful response contained no self-reports." : "No self-reports are available yet."}</p>}
        </div>
        <TablePagination
          page={currentPage}
          pageCount={pageCount}
          first={alerts.length ? (currentPage - 1) * REPORTS_PER_PAGE + 1 : 0}
          last={Math.min(currentPage * REPORTS_PER_PAGE, alerts.length)}
          total={alerts.length}
          itemLabel="reports"
          onPageChange={(value) => setPage(Math.max(1, Math.min(pageCount, value)))}
        />
        </SectionData>
      </section>

      <section className="rounded-[12px] border border-[#E5E5E5] bg-[#FCFCFD] p-[16px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-[320px]">
            <h2 className="text-lg font-semibold text-gray-800">Alert History</h2>
            <p className="mt-1 text-sm text-gray-500">Past alerts and their availability in app inboxes.</p>
            <p className="mt-1 text-xs text-gray-500">This page does not show whether notifications were received or alerts were read.</p>
          </div>
            <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
              <p className="text-xs text-gray-500">{evaluationControl.intervalMinutes == null ? "Report period: Unavailable" : `Checks reports from the past ${alertIntervalLabel(evaluationControl.intervalMinutes)}.`}</p>
              <ToolbarButton variant="primary" onClick={() => onRunEvaluation()} disabled={!canManageAlertSettings || evaluationControl.disabled} className="whitespace-nowrap">
                {isEvaluationRunning ? "Checking reports..." : "Check reports now"}
              </ToolbarButton>
            </div>
        </div>
        {evaluationControl.helperText && <p className="mt-2 text-xs text-gray-500">{evaluationControl.helperText}</p>}
        {evaluationFeedback?.message && <p role={evaluationFeedback.type === "error" ? "alert" : "status"} className={`mt-3 rounded-[8px] p-3 text-sm ${evaluationFeedback.type === "error" ? "bg-[#FFF6F6] text-[#B42318]" : "bg-[#ECFDF3] text-[#027A48]"}`}>{evaluationFeedback.message}</p>}
        <div className="mt-4">
          <SectionData label="Alert history" hasData={hasHistoryData} isLoading={isHistoryLoading} isFetching={isHistoryFetching} errorMessage={historyErrorMessage} onRetry={onRetryHistory}>
            {historyErrorMessage && !sentAlerts.length ? <p className="text-sm text-gray-500">The last successful response contained no alerts.</p> : <AlertCards alerts={sentAlerts} />}
          </SectionData>
        </div>
      </section>
    </div>
  );
}
RecentAlertsTab.propTypes = {
  alerts: PropTypes.arrayOf(PropTypes.object).isRequired, sentAlerts: PropTypes.arrayOf(PropTypes.object),
  canManageAlertSettings: PropTypes.bool, onOpenAlertSettings: PropTypes.func,
  reportsErrorMessage: PropTypes.string, historyErrorMessage: PropTypes.string, hasReportsData: PropTypes.bool, hasHistoryData: PropTypes.bool,
  isReportsLoading: PropTypes.bool, isReportsFetching: PropTypes.bool, isHistoryLoading: PropTypes.bool, isHistoryFetching: PropTypes.bool,
  onRetryReports: PropTypes.func, onRetryHistory: PropTypes.func,
  alertSettings: PropTypes.object, settingsErrorMessage: PropTypes.string, isSettingsLoading: PropTypes.bool, onRetrySettings: PropTypes.func,
  onRunEvaluation: PropTypes.func, isEvaluationRunning: PropTypes.bool,
  evaluationFeedback: PropTypes.shape({ type: PropTypes.oneOf(["success", "error"]), message: PropTypes.string }),
  onRefresh: PropTypes.func.isRequired, isRefreshing: PropTypes.bool, refreshDisabled: PropTypes.bool,
  refreshError: PropTypes.string, newAlertCount: PropTypes.number,
};
RecentAlertsTab.defaultProps = { sentAlerts: [], canManageAlertSettings: false, onOpenAlertSettings: () => {}, alertSettings: null, onRunEvaluation: () => {}, isEvaluationRunning: false, evaluationFeedback: null, isRefreshing: false, refreshDisabled: false, refreshError: "", newAlertCount: 0 };
