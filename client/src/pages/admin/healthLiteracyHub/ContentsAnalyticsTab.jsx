/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";
import LoadingSkeleton from "../../../components/LoadingSkeleton";
import { ToolbarButton, ToolbarSelect } from "../../../components/ToolbarControls";
import SummaryPrintReport from "../../../components/admin/SummaryPrintReport";
import {
  useCreateHealthLiteracyAnalyticsEventMutation,
  useFetchContentsAnalyticsOverviewQuery,
} from "../../../features/api/healthLiteracyHubSlice";
import {
  CONTENTS_ANALYTICS_CONTENT_FILTERS, CONTENTS_ANALYTICS_REGIONS, CONTENTS_ANALYTICS_TIME_RANGES,
  formatNumber, formatPercent, getHealthLiteracyVisitorId,
} from "./healthLiteracyHelpers";
import { buildContentsAnalyticsPrintReport, DEFAULT_CONTENTS_ANALYTICS_FILTERS } from "./helpers/contentsAnalyticsHelpers";

const MetricCard = ({ label, value, detail, loading, detailLoading = false }) => (
  <div className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
    <p className="text-sm text-gray-500">{label}</p>
    <p className="mt-[6px] text-[28px] font-semibold leading-none text-gray-800">
      {loading ? <LoadingSkeleton className="h-[28px] w-[95px]" label={`Loading ${label.toLowerCase()}...`} /> : value}
    </p>
    {detail && <p className="mt-[6px] text-[12px] text-gray-500">
      {detailLoading ? <LoadingSkeleton className="h-[14px] w-[190px]" label="Loading engagement details..." /> : detail}
    </p>}
  </div>
);

const ContentsAnalyticsTab = () => {
  const user = useSelector((state) => state.auth.user);
  const [filters, setFilters] = useState(DEFAULT_CONTENTS_ANALYTICS_FILTERS);
  const [printReport, setPrintReport] = useState(null);
  const [printError, setPrintError] = useState("");
  const [isPrinting, setIsPrinting] = useState(false);
  const printRef = useRef(null);
  const printPending = useRef(false);
  const printLock = useRef(false);
  const {
    currentData: overview, isFetching, isError, isSuccess, refetch: retryAnalytics,
  } = useFetchContentsAnalyticsOverviewQuery(filters, { refetchOnMountOrArgChange: true });
  const available = Boolean(isSuccess && overview && !isFetching && !isError);
  const [recordEvent] = useCreateHealthLiteracyAnalyticsEventMutation();

  const print = useReactToPrint({
    content: () => printRef.current,
    documentTitle: "HealthPH+ - Contents Analytics",
    removeAfterPrint: false,
    pageStyle: "@page { size: A4 portrait; margin: 12mm; } @media print { html, body { height: auto !important; overflow: visible !important; margin: 0 !important; } }",
    onAfterPrint: () => { printLock.current = false; setIsPrinting(false); },
    onPrintError: () => {
      printLock.current = false;
      setIsPrinting(false);
      setPrintError("Unable to open the print dialog. Please try again.");
    },
  });
  useEffect(() => {
    if (printReport && printPending.current) {
      printPending.current = false;
      print();
    }
  }, [printReport, print]);

  const handlePrint = () => {
    if (!available || printLock.current) return;
    printLock.current = true;
    setIsPrinting(true);
    setPrintError("");
    printPending.current = true;
    setPrintReport(buildContentsAnalyticsPrintReport({ filters, overview, user }));
    recordEvent({
      eventType: "report_exported", reportFormat: "print",
      contentType: filters.contentType, region: filters.region,
      visitorId: getHealthLiteracyVisitorId(user?.id),
      metadata: { analyticsTab: "contents-analytics", timeRange: filters.timeRange },
    }).catch(() => {});
  };
  const updateFilter = (name) => (event) => setFilters((previous) => ({ ...previous, [name]: event.target.value }));
  const displayNumber = (value) => available ? formatNumber(value) : "Unavailable";

  return (
    <section className="flex flex-col gap-[16px]">
      <div className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
        <div className="flex flex-wrap items-start justify-between gap-[12px]">
          <div>
            <h2 className="text-[18px] font-semibold text-gray-800">Contents Analytics</h2>
            <p className="mt-[4px] text-[14px] text-gray-500">Monitor mobile, public website, and dashboard content usage and engagement.</p>
          </div>
          <div className="ml-auto flex flex-col items-end gap-[6px]">
            <ToolbarButton iconName="Printer" variant="primary" onClick={handlePrint} disabled={!available || isPrinting}>
              {isPrinting ? "Preparing print..." : "Print"}
            </ToolbarButton>
            <button type="button" onClick={() => setFilters(DEFAULT_CONTENTS_ANALYTICS_FILTERS)} className="rounded-[8px] border border-[#E5E5E5] px-[10px] py-[6px] text-xs font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500">Reset filters</button>
          </div>
        </div>
        <div className="mt-[8px] flex flex-col items-end">
          <div className="flex w-full flex-wrap items-center justify-end gap-[10px]">
            <label><span className="sr-only">Time range</span><ToolbarSelect value={filters.timeRange} onChange={updateFilter("timeRange")}>
              {CONTENTS_ANALYTICS_TIME_RANGES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </ToolbarSelect></label>
            <label><span className="sr-only">Content type</span><ToolbarSelect value={filters.contentType} onChange={updateFilter("contentType")}>
              {CONTENTS_ANALYTICS_CONTENT_FILTERS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </ToolbarSelect></label>
            <label className="min-w-0 max-w-full"><span className="sr-only">Region</span><ToolbarSelect className="max-w-full" value={filters.region} onChange={updateFilter("region")}>
              <option value="all">All Regions</option>
              {CONTENTS_ANALYTICS_REGIONS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </ToolbarSelect></label>
          </div>
        </div>
        {printError && <p role="alert" className="mt-[12px] text-sm text-[#B42318]">{printError}</p>}
      </div>

      <div className="grid grid-cols-1 gap-[12px] md:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total Content Interactions" value={displayNumber(overview?.totalContentInteractions)} detail="Mobile, public website, and dashboard activity" loading={isFetching} />
        <MetricCard label="Content Pieces" value={displayNumber(overview?.contentPieces)} detail="Uploaded items created in the selected period" loading={isFetching} />
        <MetricCard label="Engagement Rate" value={available ? formatPercent(overview.engagementRate) : "Unavailable"}
          detail={available ? `${formatNumber(overview.interactedUsers)} engaged accounts / ${formatNumber(overview.totalRegisteredUsers)} registered mobile and web accounts` : "Engaged accounts / registered mobile and web accounts"}
          loading={isFetching} detailLoading={isFetching} />
        <MetricCard label="Misinformation Reports" value="" detail="Future enhancement" />
      </div>
      <div className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
        <h3 className="text-[16px] font-semibold text-gray-800">Top Performing Content</h3>
        <p className="mb-[14px] mt-[4px] text-sm text-gray-500">Ranked by mobile, public website, and dashboard interactions in the selected period and region.</p>
        {isFetching ? <div className="flex flex-col divide-y divide-[#E5E5E5]" role="status">
          <span className="sr-only">Loading top-performing content...</span>
          {Array.from({ length: 5 }, (_, index) => <div key={index} aria-hidden="true" className="flex min-h-[64px] flex-col gap-[12px] py-[12px] sm:flex-row sm:items-center sm:justify-between sm:gap-[16px]">
            <div className="flex flex-1 flex-col gap-[6px] animate-pulse motion-reduce:animate-none">
              <div className="h-[16px] w-[70%] rounded-[6px] bg-[#E4E7EB]" />
              <div className="h-[12px] w-[85px] rounded-[6px] bg-[#E4E7EB]" />
            </div>
            <div className="flex shrink-0 flex-col items-end gap-[6px] self-end animate-pulse motion-reduce:animate-none sm:self-auto">
              <div className="h-[16px] w-[100px] rounded-[6px] bg-[#E4E7EB]" />
              <div className="h-[12px] w-[140px] rounded-[6px] bg-[#E4E7EB]" />
            </div>
          </div>)}
        </div> : !available ? <div role="alert" className="text-sm text-[#B42318]">
          <p>Contents analytics could not be loaded. Please try again.</p>
          <button type="button" className="mt-[8px] underline" onClick={retryAnalytics}>Retry</button>
        </div> : overview.topPerformingContent?.length ? <div className="flex flex-col divide-y divide-[#E5E5E5]">
          {overview.topPerformingContent.map((item) => <div key={`${item.contentType}-${item.contentId}`} className="flex min-h-[64px] flex-col gap-[12px] py-[12px] sm:flex-row sm:items-center sm:justify-between sm:gap-[16px]">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-gray-900">{item.title}</p>
              <p className="mt-[3px] text-[12px] text-gray-500">{item.contentType}</p>
            </div>
            <div className="shrink-0 self-end text-right sm:self-auto">
              <p className="text-[16px] font-semibold text-gray-900">{formatNumber(item.interactions)} interactions</p>
              <p className="mt-[3px] whitespace-nowrap text-[12px] text-gray-500">{formatPercent(item.engagementRate)} registered-account engagement</p>
            </div>
          </div>)}
        </div> : <p className="text-sm text-gray-500">{filters.region === "all"
          ? "No uploaded content matches the selected content type."
          : "No content interactions were recorded in this region for the selected period and content type."}</p>}
      </div>
      {available && overview.unknownRegionInteractions > 0 && <p className="text-sm text-gray-500">
        {formatNumber(overview.unknownRegionInteractions)} interactions have an unknown region. They are included in all-region totals.
      </p>}
      <div style={{ display: "none" }}><SummaryPrintReport ref={printRef} report={printReport} /></div>
    </section>
  );
};
export default ContentsAnalyticsTab;
