import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";

import {
  AlertDistribution,
  EarlyWarning,
  SymptomReporting,
} from "../../../assets/icons/icons";
import {
  useGetProcessedSelfReportDashboardQuery,
  useGetRegionalAlertsQuery,
  useGetRegionalAlertSettingsQuery,
  useSaveRegionalAlertSettingsMutation,
  useRunRegionalAlertEvaluationMutation,
} from "../../../features/api/diseaseWatchFeedSlice";
import RecentAlertsTab from "./RecentAlertsTab";
import AlertSettingsModal from "./AlertSettingsModal";
import RegionalCoverageTab from "./RegionalCoverageTab";
import UserAnalyticsTab from "./UserAnalyticsTab";
import { buildRecentAlerts } from "./recentAlerts";
import { hasDiseaseWatchFeedAccess, hasSavedAlertSettings } from "./alertAutomation";

import { getRequestErrorMessage } from "../../../utils/apiErrorHelpers";
import useUrlTab from "../../../hooks/useUrlTab";

const TABS = [
  { id: "recent-alerts", label: "Recent Alerts" },
  { id: "regional-coverage", label: "Regional Coverage" },
  { id: "user-analytics", label: "User Analytics" },
];

const STATIC_SUMMARY_CARDS = [
  {
    title: "Alert Distribution",
    subtitle: "Regional symptom alerts prepared for assigned app inboxes",
    icon: AlertDistribution,
    iconColor: "#ef4444",
  },
  {
    title: "Early Warning",
    subtitle: "Submitted symptoms support early awareness; not confirmed diagnoses",
    icon: EarlyWarning,
    iconColor: "#f59e0b",
  },
  {
    title: "Symptom Reporting",
    subtitle: "Community-driven symptom reporting for early detection",
    icon: SymptomReporting,
    iconColor: "#3b82f6",
  },
];

const EMPTY_USER_ANALYTICS = {
  totalUsers: {
    current: 0,
    previous: 0,
    change: 0,
    percentage: 0,
    trend: "up",
  },
  alertOpenRate: {
    current: null,
    previous: null,
    change: null,
    percentage: null,
    trend: null,
    isAvailable: false,
    fallbackReason: "No alert-open source available.",
  },
  symptomReports: {
    current: 0,
    previous: 0,
    change: 0,
    percentage: 0,
    trend: "up",
  },
};

const renderTopMetricCards = () => (
  <div className="grid grid-cols-1 gap-[10px] lg:grid-cols-3">
    {STATIC_SUMMARY_CARDS.map((card) => (
      <section
        key={card.title}
        className="flex min-h-[96px] min-w-0 items-center gap-[12px] rounded-[12px] border border-[#E5E5E5] bg-white p-[14px]"
      >
        <div
          className="flex h-[32px] w-[32px] shrink-0 items-center justify-center"
          style={{ color: card.iconColor }}
        >
          <card.icon aria-hidden="true" className="h-[28px] w-[28px]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold leading-[20px] text-gray-800">
            {card.title}
          </h2>
          <p className="mt-[4px] text-[12px] leading-[18px] text-gray-500">
            {card.subtitle}
          </p>
        </div>
      </section>
    ))}
  </div>
);

export default function DiseaseWatchFeed() {
  const [activeTab, setActiveTab] = useUrlTab(
    "tab",
    TABS.map(({ id }) => id),
    "recent-alerts",
  );
  const [selectedRegions, setSelectedRegions] = useState([]);
  const [isAlertSettingsOpen, setIsAlertSettingsOpen] = useState(false);
  const [evaluationFeedback, setEvaluationFeedback] = useState(null);
  const [reviewedResults, setReviewedResults] = useState({ dashboard: undefined, history: undefined });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const refreshLock = useRef(false);
  const user = useSelector((state) => state.auth.user);
  const [accessDenied, setAccessDenied] = useState(false);
  const canView = hasDiseaseWatchFeedAccess(user) && !accessDenied;

  const handleRegionChange = (regionName) => {
    setSelectedRegions((currentRegions) =>
      currentRegions.includes(regionName)
        ? currentRegions.filter((region) => region !== regionName)
        : [...currentRegions, regionName]
    );
  };

  const {
    data: dashboardResponse,
    error: dashboardError,
    isFetching: isDashboardFetching,
    isLoading: isDashboardLoading,
    refetch: refetchDashboard,
  } = useGetProcessedSelfReportDashboardQuery(undefined, {
    skip: !canView,
    pollingInterval: 30000,
    refetchOnMountOrArgChange: true,
  });

  const { data: regionalAlertsResponse, error: regionalAlertsError, isLoading: isHistoryLoading, isFetching: isHistoryFetching, refetch: refetchRegionalAlerts } =
    useGetRegionalAlertsQuery(undefined, { skip: !canView, pollingInterval: activeTab === "recent-alerts" ? 30000 : 0 });
  const { data: alertSettingsResponse, error: settingsError, isLoading: isSettingsLoading, refetch: refetchAlertSettings } =
    useGetRegionalAlertSettingsQuery(undefined, { skip: !canView, refetchOnMountOrArgChange: true });
  const [saveRegionalAlertSettings, { isLoading: isSavingSettings }] = useSaveRegionalAlertSettingsMutation();
  const [runRegionalAlertEvaluation, { isLoading: isEvaluationRunning }] = useRunRegionalAlertEvaluationMutation();
  const readForbidden = [dashboardError, regionalAlertsError, settingsError].some((error) => error?.status === 403);
  const canManageAlertSettings = canView && !readForbidden && !settingsError && !isSettingsLoading && hasSavedAlertSettings(alertSettingsResponse?.item);

  useEffect(() => {
    if (readForbidden) setAccessDenied(true);
  }, [readForbidden]);

  // First successful responses are shown immediately. Subsequent background
  // checks update the query cache, but only an explicit refresh replaces this view.
  useEffect(() => {
    setReviewedResults((current) => {
      const dashboard = current.dashboard ?? dashboardResponse;
      const history = current.history ?? regionalAlertsResponse;
      return dashboard === current.dashboard && history === current.history
        ? current : { dashboard, history };
    });
  }, [dashboardResponse, regionalAlertsResponse]);

  const newAlertCount = useMemo(() => {
    if (!reviewedResults.history) return 0;
    const displayedIds = new Set(reviewedResults.history.items.map(({ id }) => id));
    return new Set((regionalAlertsResponse?.items || [])
      .filter(({ id }) => id && !displayedIds.has(id))
      .map(({ id }) => id)).size;
  }, [reviewedResults.history, regionalAlertsResponse]);

  const alerts = useMemo(
    () => buildRecentAlerts(reviewedResults.dashboard?.items || []),
    [reviewedResults.dashboard]
  );
  const regionUserData = useMemo(
    () => dashboardResponse?.regionalCoverage || [],
    [dashboardResponse]
  );
  const userAnalytics = dashboardResponse?.userAnalytics || EMPTY_USER_ANALYTICS;
  const availableRegions = useMemo(
    () => regionUserData.map((region) => region.region),
    [regionUserData]
  );

  useEffect(() => {
    if (availableRegions.length === 0) {
      return;
    }

    setSelectedRegions((currentRegions) =>
      currentRegions.filter((region) => availableRegions.includes(region))
    );
  }, [availableRegions]);

  const isRegionalCoverageLoading = isDashboardLoading;

  const handleSaveAlertSettings = async (form) => {
    if (!canManageAlertSettings) return;
    try {
      await saveRegionalAlertSettings(form).unwrap();
      setIsAlertSettingsOpen(false);
      await refreshRegionalAlertData();
    } catch (error) {
      if (error?.status === 403) setAccessDenied(true);
      throw error;
    }
  };

  const refreshRegionalAlertData = async () => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setIsRefreshing(true);
    setRefreshError("");
    try {
      const [dashboard, settings, history] = await Promise.allSettled([
        refetchDashboard().unwrap(),
        refetchAlertSettings().unwrap(),
        refetchRegionalAlerts().unwrap(),
      ]);
      setReviewedResults((current) => ({
        dashboard: dashboard.status === "fulfilled" ? dashboard.value : current.dashboard,
        history: history.status === "fulfilled" ? history.value : current.history,
      }));
      const failed = [[dashboard, "self-reports"], [settings, "alert settings"], [history, "alert history"]]
        .filter(([result]) => result.status === "rejected")
        .map(([, label]) => label);
      if (failed.length) setRefreshError(`Unable to refresh ${failed.join(", ")}. Previously loaded data is kept for those sections.`);
    } finally {
      refreshLock.current = false;
      setIsRefreshing(false);
    }
  };

  const handleRunEvaluation = async () => {
    if (!canManageAlertSettings || !alertSettingsResponse.item.enabled) return;
    setEvaluationFeedback(null);
    try {
      await runRegionalAlertEvaluation().unwrap();
      setEvaluationFeedback({
        type: "success",
        message: "Report evaluation completed.",
      });
    } catch (requestError) {
      if (requestError?.status === 403) setAccessDenied(true);
      setEvaluationFeedback({
        type: "error",
        message: getRequestErrorMessage(requestError, "Could not check reports. Please try again."),
      });
    } finally {
      await refreshRegionalAlertData();
    }
  };

  if (!canView || readForbidden) {
    return <p role="alert" className="rounded-xl border border-red-200 bg-white p-5 text-sm text-red-700">Disease Watch Feed access is unavailable for your account.</p>;
  }

  return (
    <div className="flex flex-col gap-[10px]">
      <div>
        <h1 className="text-[24px] font-semibold text-gray-800">
          Disease Watch Feed
        </h1>
        <p className="text-[14px] text-gray-500">
          Processed self-reports, regional coverage, and submitter activity from the last 30 days.
        </p>
      </div>

      {renderTopMetricCards()}

      <div className="bg-white rounded-[12px] border border-[#E5E5E5] p-[12px]">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-[8px] bg-[#F5F5F5] rounded-[10px] p-[6px]">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-[16px] py-[10px] rounded-[8px] text-sm font-medium transition ${
                activeTab === tab.id
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[12px] border border-[#E5E5E5] p-[20px] min-h-[400px]">
        {activeTab === "recent-alerts" && (
          <RecentAlertsTab
            alerts={alerts}
            sentAlerts={reviewedResults.history?.items || []}
            canManageAlertSettings={canManageAlertSettings && !isRefreshing}
            onRefresh={refreshRegionalAlertData}
            isRefreshing={isRefreshing}
            refreshDisabled={isEvaluationRunning || isSavingSettings}
            refreshError={refreshError}
            newAlertCount={newAlertCount}
            settingsErrorMessage={settingsError ? getRequestErrorMessage(settingsError, "Failed to load saved alert settings.") : !isSettingsLoading && !hasSavedAlertSettings(alertSettingsResponse?.item) ? "Saved alert settings are unavailable." : ""}
            isSettingsLoading={isSettingsLoading}
            onRetrySettings={refetchAlertSettings}
            onOpenAlertSettings={() => setIsAlertSettingsOpen(true)}
            alertSettings={alertSettingsResponse?.item}
            onRunEvaluation={handleRunEvaluation}
            isEvaluationRunning={isEvaluationRunning}
            evaluationFeedback={evaluationFeedback}
            hasReportsData={reviewedResults.dashboard !== undefined}
            hasHistoryData={reviewedResults.history !== undefined}
            isReportsLoading={isDashboardLoading}
            isReportsFetching={isDashboardFetching}
            isHistoryLoading={isHistoryLoading}
            isHistoryFetching={isHistoryFetching}
            reportsErrorMessage={dashboardError ? getRequestErrorMessage(dashboardError, "Failed to load processed reports.") : ""}
            historyErrorMessage={regionalAlertsError ? getRequestErrorMessage(regionalAlertsError, "Failed to load alert history.") : ""}
            onRetryReports={refreshRegionalAlertData}
            onRetryHistory={refreshRegionalAlertData}
          />
        )}
        {activeTab === "regional-coverage" && (
          <RegionalCoverageTab
            unknownRegionReports={dashboardResponse?.totals?.unknownRegionReports || 0}
            availableRegions={availableRegions}
            errorMessage={
              dashboardError
                ? getRequestErrorMessage(
                    dashboardError,
                    "Failed to load regional coverage."
                  )
                : ""
            }
            isLoading={isRegionalCoverageLoading}
            onRegionChange={handleRegionChange}
            regionUserData={regionUserData}
            selectedRegions={selectedRegions}
          />
        )}
        {activeTab === "user-analytics" && (
          <UserAnalyticsTab
            errorMessage={
              dashboardError
                ? getRequestErrorMessage(
                    dashboardError,
                    "Failed to load user analytics."
                  )
                : ""
            }
            isLoading={isDashboardLoading}
            userAnalytics={userAnalytics}
          />
        )}
      </div>
      {isAlertSettingsOpen && canManageAlertSettings && (
        <AlertSettingsModal
          onClose={() => setIsAlertSettingsOpen(false)}
          onSave={handleSaveAlertSettings}
          isSaving={isSavingSettings}
          settings={alertSettingsResponse?.item}
          isLoading={isSettingsLoading}
        />
      )}
    </div>
  );
}
