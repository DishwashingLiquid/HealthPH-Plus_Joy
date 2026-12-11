/* eslint-disable react/prop-types */
import PropTypes from "prop-types";

const formatNumber = (value) =>
  new Intl.NumberFormat("en-US").format(value ?? 0);

const formatMetricPercentage = (value) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(value ?? 0);

const MetricCard = ({ label, metric }) => {
  const isUnavailable =
    metric?.isAvailable === false ||
    metric?.current === null ||
    metric?.current === undefined;

  return (
    <div className="bg-white rounded-[12px] border border-[#E5E5E5] p-[20px]">
      <p className="mb-[8px] text-sm text-gray-500">{label}</p>
      <div className="flex items-end justify-between gap-[16px]">
        <h2 className="text-[32px] font-semibold text-gray-800 leading-none">
          {isUnavailable ? "Unavailable" : formatNumber(metric.current)}
        </h2>
        <div className="text-right">
          {isUnavailable ? (
            <p className="text-sm font-semibold text-gray-500">No source</p>
          ) : metric.percentage === null ? (
            <p className="text-sm font-semibold text-gray-500">No baseline</p>
          ) : (
            <p
              className={`text-sm font-semibold ${
                metric.trend === "up" ? "text-green-600" : "text-red-600"
              }`}
            >
              {metric.trend === "up" ? "Up" : "Down"}{" "}
              {formatMetricPercentage(Math.abs(metric.percentage))}%
            </p>
          )}
          <p className="text-xs text-gray-500">
            {isUnavailable
              ? metric?.fallbackReason || "This metric is not tracked yet."
              : "vs previous period"}
          </p>
        </div>
      </div>
    </div>
  );
};

MetricCard.propTypes = {
  label: PropTypes.string.isRequired,
  metric: PropTypes.shape({
    current: PropTypes.oneOfType([PropTypes.number, PropTypes.oneOf([null])]),
    fallbackReason: PropTypes.string,
    isAvailable: PropTypes.bool,
    percentage: PropTypes.oneOfType([PropTypes.number, PropTypes.oneOf([null])]),
    trend: PropTypes.oneOf(["up", "down", null]),
  }).isRequired,
};

export default function UserAnalyticsTab({
  errorMessage,
  isLoading,
  userAnalytics,
}) {
  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-[10px] xl:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div
            key={`user-analytics-loading-${index}`}
            className="bg-white rounded-[12px] border border-[#E5E5E5] p-[20px]"
          >
            <p className="mb-[8px] text-sm text-gray-500">
              Loading metric...
            </p>
            <h2 className="text-[32px] font-semibold text-gray-800 leading-none">
              --
            </h2>
          </div>
        ))}
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="rounded-[12px] border border-[#F2CACA] bg-[#FFF6F6] px-[20px] py-[18px] text-sm text-[#B42318]">
        {errorMessage}
      </div>
    );
  }

  return (
    <div>
    <p className="mb-3 text-sm text-gray-500">Distinct identified submitters with processed reports in the reporting period: {userAnalytics.registeredReporterCount || 0} registered accounts and {userAnalytics.guestReporterCount || 0} guest sessions.</p>
    <p className="mb-3 text-sm text-gray-500">Symptom alerts read counts the first recorded read per recipient in the last 30 days.</p>
    {userAnalytics.unidentifiedReporterReports > 0 && <p className="mb-3 text-sm text-amber-700">{userAnalytics.unidentifiedReporterReports} processed reports have no stored submitter identity. They contribute to report totals and are excluded from distinct submitter totals.</p>}
    <div className="grid grid-cols-1 gap-[10px] xl:grid-cols-3">
      <MetricCard
        label="Identified Submitters"
        metric={userAnalytics.totalUsers}
      />
      <MetricCard label="Symptom Alerts Read" metric={userAnalytics.symptomAlertsRead} />
      <MetricCard label="Processed Reports" metric={userAnalytics.symptomReports} />
    </div>
    </div>
  );
}

UserAnalyticsTab.propTypes = {
  errorMessage: PropTypes.string,
  isLoading: PropTypes.bool,
  userAnalytics: PropTypes.shape({
    unidentifiedReporterReports: PropTypes.number,
    registeredReporterCount: PropTypes.number,
    guestReporterCount: PropTypes.number,
    symptomAlertsRead: PropTypes.shape({
      current: PropTypes.number,
      fallbackReason: PropTypes.string,
      isAvailable: PropTypes.bool,
      percentage: PropTypes.number,
      trend: PropTypes.oneOf(["up", "down", null]),
    }).isRequired,
    symptomReports: PropTypes.shape({
      current: PropTypes.number.isRequired,
      percentage: PropTypes.number,
      trend: PropTypes.oneOf(["up", "down"]).isRequired,
    }).isRequired,
    totalUsers: PropTypes.shape({
      current: PropTypes.number.isRequired,
      percentage: PropTypes.number,
      trend: PropTypes.oneOf(["up", "down"]).isRequired,
    }).isRequired,
  }).isRequired,
};

UserAnalyticsTab.defaultProps = {
  errorMessage: "",
  isLoading: false,
};
