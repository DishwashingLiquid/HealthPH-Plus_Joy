import PropTypes from "prop-types";
import LoadingSkeleton from "../../../components/LoadingSkeleton";
import { ToolbarButton } from "../../../components/ToolbarControls";

const formatNumber = (value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
const metricShape = PropTypes.shape({
  current: PropTypes.number,
  isAvailable: PropTypes.bool,
  percentage: PropTypes.number,
  trend: PropTypes.oneOf(["up", "down"]),
  submittedUserCount: PropTypes.number,
  notSubmittedUserCount: PropTypes.number,
});

function MetricCard({ label, metric, isLoading, isPercentage = false, comparisonLabel = "vs previous 30 days", children }) {
  const isUnavailable = metric?.isAvailable === false || metric?.current == null;

  return (
    <section className="flex min-w-0 flex-col gap-[12px] rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
      <h3 className="text-sm text-gray-500">{label}</h3>
      <div className="flex flex-wrap items-end justify-between gap-[12px]">
        <p className={`${isUnavailable && !isLoading ? "text-[24px]" : "text-[32px]"} font-semibold leading-none text-gray-800 tabular-nums`}>
          {isLoading ? <LoadingSkeleton className="h-[32px] w-[100px]" label={`Loading ${label.toLowerCase()}...`} />
            : isUnavailable ? "Unavailable" : `${formatNumber(metric.current)}${isPercentage ? "%" : ""}`}
        </p>
        {!isUnavailable && !isLoading && metric.percentage != null && (
          <div className="text-right">
            <p className="text-sm font-semibold" style={{ color: metric.trend === "up" ? "#047857" : "#B42318" }}>
              {metric.trend === "up" ? "Up" : "Down"} {formatNumber(Math.abs(metric.percentage))}%
            </p>
            <p className="text-xs text-gray-500">{comparisonLabel}</p>
          </div>
        )}
      </div>
      {children}
    </section>
  );
}

MetricCard.propTypes = {
  label: PropTypes.string.isRequired,
  metric: metricShape,
  isLoading: PropTypes.bool,
  isPercentage: PropTypes.bool,
  comparisonLabel: PropTypes.string,
  children: PropTypes.node,
};

export default function UserAnalyticsTab({ errorMessage = "", isLoading = false, onRetry, userAnalytics }) {
  const loading = isLoading || (!userAnalytics && !errorMessage);
  const totalUsers = userAnalytics?.totalUsers;

  return (
    <section className="flex min-w-0 flex-col gap-[16px]">
      <div>
        <h2 className="text-[18px] font-semibold text-gray-800">Mobile User Analytics</h2>
        <p className="mt-[4px] text-sm text-gray-500">Registered mobile users, alert engagement, and processed self-reports.</p>
      </div>

      {errorMessage ? (
        <div role="alert" className="flex flex-col items-center gap-[12px] rounded-[12px] border border-[#F2CACA] bg-[#FFF6F6] px-[20px] py-[18px] text-center text-sm text-[#B42318]">
          <p>{errorMessage}</p>
          {onRetry && <ToolbarButton onClick={onRetry}>Retry</ToolbarButton>}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-[10px] xl:grid-cols-3">
          <MetricCard label="Total Mobile Users" metric={totalUsers} isLoading={loading} comparisonLabel="vs 30 days ago">
            <div className="text-sm text-gray-500">
              <p className="mb-[8px] text-xs">Registered accounts · all time</p>
              <dl className="flex flex-col gap-[6px]">
                {[["Submitted a report", totalUsers?.submittedUserCount], ["Not yet submitted", totalUsers?.notSubmittedUserCount]].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-[16px]">
                    <dt>{label}</dt><dd className="font-semibold text-gray-800 tabular-nums">{loading ? <LoadingSkeleton className="h-[14px] w-[32px]" label={`Loading users: ${label.toLowerCase()}...`} /> : value == null ? "Unavailable" : formatNumber(value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </MetricCard>
          <MetricCard label="Mobile Alert Open Rate" metric={userAnalytics?.alertOpenRate} isLoading={loading} isPercentage />
          <MetricCard label="Processed Mobile Reports" metric={userAnalytics?.symptomReports} isLoading={loading} comparisonLabel="vs 30 days ago">
            <p className="text-xs text-gray-500">Processed self-reports · all time</p>
          </MetricCard>
        </div>
      )}
    </section>
  );
}

UserAnalyticsTab.propTypes = {
  errorMessage: PropTypes.string,
  isLoading: PropTypes.bool,
  onRetry: PropTypes.func,
  userAnalytics: PropTypes.shape({
    alertOpenRate: metricShape,
    symptomReports: metricShape,
    totalUsers: metricShape,
  }),
};
