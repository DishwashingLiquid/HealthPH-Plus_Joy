import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useReactToPrint } from "react-to-print";

import SurveillanceMap from "../../components/admin/SurveillanceMap";
import ForecastTrendChart from "../../components/admin/ForecastTrendChart";
import RespiratoryMonitoringChart from "../../components/admin/RespiratoryMonitoringChart";
import LoadingSkeleton, { ChartSkeleton } from "../../components/LoadingSkeleton";
import SummaryPrintReport from "../../components/admin/SummaryPrintReport";
import { buildSurveillancePrintReport } from "../../utils/surveillancePrintHelpers";
import { getRequestErrorMessage } from "../../utils/apiErrorHelpers";
import { useFetchEnvironmentalHistoryQuery } from "../../features/api/environmentalDataSlice";

import Regions from "../../assets/data/regions.json";
import RegionsCenter from "../../assets/data/regions_center.json";

import {
    Tooltip,
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell,
} from "recharts";

import {
    ToolbarButton,
    ToolbarSelect,
} from "../../components/ToolbarControls";

import {
    useFetchSurveillanceSummaryQuery,
    useFetchAnalyticsMapPointsQuery,
    useFetchOutbreakForecastQuery,
} from "../../features/api/analyticsEntriesSlice";

const AISurveillance = () => {
    const user = useSelector((state) => state.auth.user);
    const [printReport, setPrintReport] = useState(null);
    const [printError, setPrintError] = useState("");
    const [isPrinting, setIsPrinting] = useState(false);
    const printRef = useRef(null);
    const printPending = useRef(false);
    const printLock = useRef(false);

    const printSummary = useReactToPrint({
        content: () => printRef.current,
        documentTitle: "HealthPH+ - AI Surveillance",
        removeAfterPrint: false,
        pageStyle: "@page { size: A4 portrait; margin: 12mm; } @media print { html, body { height: auto !important; overflow: visible !important; margin: 0 !important; } }",
        onAfterPrint: () => {
            printLock.current = false;
            setIsPrinting(false);
        },
        onPrintError: () => {
            printLock.current = false;
            setIsPrinting(false);
            setPrintError("Unable to open the print dialog. Please try again.");
        },
    });

    useEffect(() => {
        if (printReport && printPending.current) {
            printPending.current = false;
            printSummary();
        }
    }, [printReport, printSummary]);

    const assignedRegions = Array.isArray(user?.accessible_regions)
        ? user.accessible_regions
        : typeof user?.accessible_regions === "string"
            ? user.accessible_regions.split(",")
            : [];

    const assignedRegionCodes = assignedRegions.map(
        (value) => String(value).trim().toUpperCase()
    );

    const canAccessAllRegions =
        user?.user_type === "SUPERADMIN"
        || assignedRegionCodes.includes("ALL");

    const accessibleRegions = Regions.regions.filter(
        (region) => canAccessAllRegions
            || assignedRegionCodes.includes(region.value)
    );

    /* MAP */
    const [filters, setFilters] = useState({
        region: accessibleRegions,
        dateRange: "24h",
        disease: "all",
    });

    const selectedTimeWindow = filters.dateRange === "24h"
        ? { hours: 24 }
        : { days: filters.dateRange };
    const selectedTimeLabel = filters.dateRange === "24h"
        ? "last 24 hours"
        : `last ${filters.dateRange} days`;

    const {
        currentData: points,
        isFetching: isPointsLoading,
        isError: isPointsError,
        refetch: refetchMapPoints,
    } = useFetchAnalyticsMapPointsQuery(
        selectedTimeWindow,
        {
            refetchOnMountOrArgChange: true,
            refetchOnFocus: true,
        }
    );

    const surveillancePoints = points || [];

    const handleChangeFilter = (key, value) => {
        setPrintError("");
        setFilters((filters) => ({
            ...filters,
            [key]: value,
        }));
    };

    const handleResetFilters = () => {
        setPrintError("");
        setFilters({
            region: accessibleRegions,
            dateRange: "24h",
            disease: "all",
        });
    };

    const getCenter = () => {
        const defaultCenter = [13, 122];

        if (user?.user_type === "USER") {
            const regionCenter = RegionsCenter.find((c) => c.region == user.region);
            return regionCenter?.center || defaultCenter;
        }

        return defaultCenter;
    };

    /* FILTERS */
    const diseaseCode = {
        tuberculosis: "TB",
        pneumonia: "PN",
        covid: "COVID",
        auri: "AURI",
    };

    const filteredSurveillancePoints = surveillancePoints.filter((point) => {
        const regionMatches =
            filters.region.length === accessibleRegions.length ||
            filters.region.some((region) => region.value === point.region);

        const diseaseMatches =
            filters.disease === "all" ||
            point.annotations?.includes(diseaseCode[filters.disease]);

        return regionMatches && diseaseMatches;
    });

    /* SUMMARY CARDS */
    const selectedRegion =
        filters.region.length === accessibleRegions.length
            ? "all"
            : filters.region[0]?.value || "all";

    const selectedDisease =
        filters.disease === "all"
            ? "all"
            : diseaseCode[filters.disease];

    // "All" is still a single region for an account with only one assignment.
    const respiratoryRegion = selectedRegion === "all" && accessibleRegions.length === 1
        ? accessibleRegions[0].value : selectedRegion;
    const respiratoryEnvironment = useFetchEnvironmentalHistoryQuery(
        { region: respiratoryRegion, ...selectedTimeWindow },
        {
            skip: respiratoryRegion === "all" || !respiratoryRegion,
            refetchOnMountOrArgChange: true,
            pollingInterval: 600000,
            skipPollingIfUnfocused: true,
        },
    );

    const forecastQuery = useFetchOutbreakForecastQuery(
        { region: selectedRegion, disease: selectedDisease, ...selectedTimeWindow },
        {
            refetchOnMountOrArgChange: true,
            refetchOnFocus: true,
            pollingInterval: 3600000,
            skipPollingIfUnfocused: true,
        },
    );

    const {
        currentData: surveillanceSummary,
        isFetching: isSummaryFetching,
        isError: isSummaryError,
        error: summaryError,
        refetch: refetchSummary,
    } = useFetchSurveillanceSummaryQuery(
        {
            region: selectedRegion,
            disease: selectedDisease,
            ...selectedTimeWindow,
        },
        {
            refetchOnMountOrArgChange: true,
            refetchOnFocus: true,
        }
    );

    const summaryReady =
        !isSummaryFetching &&
        !isSummaryError &&
        Boolean(surveillanceSummary);

    const handlePrint = () => {
        if (!summaryReady || printLock.current) return;
        const report = buildSurveillancePrintReport({
            summary: surveillanceSummary,
            timeLabel: filters.dateRange === "24h" ? "Last 24 Hours" : `Last ${filters.dateRange} Days`,
            regionLabel: selectedRegion === "all"
                ? "All permitted regions"
                : accessibleRegions.find((region) => region.value === selectedRegion)?.label || selectedRegion,
            diseaseLabel: filters.disease === "all" ? "All Impacts" : {
                tuberculosis: "Tuberculosis", pneumonia: "Pneumonia", covid: "COVID-19", auri: "AURI",
            }[filters.disease],
            user,
            forecast: forecastQuery.currentData,
            forecastPending: forecastQuery.isFetching,
            forecastError: forecastQuery.isError,
            respiratory: {
                region: respiratoryRegion,
                environment: respiratoryEnvironment.isError ? null : respiratoryEnvironment.currentData,
                isFetching: respiratoryEnvironment.isFetching,
                isError: respiratoryEnvironment.isError,
            },
        });
        printLock.current = true;
        printPending.current = true;
        setPrintError("");
        setIsPrinting(true);
        setPrintReport(report);
    };

    const formatCount = (value) =>
        typeof value === "number"
            ? value.toLocaleString()
            : value ?? "Unavailable";

    const renderDiseaseCount = (value, isTotal = false) =>
        isSummaryFetching ? (
            <LoadingSkeleton className={isTotal ? "h-[24px] w-[64px]" : "h-[12px] w-[24px]"} />
        ) : formatCount(value);

    const filteredSuspectedSymptoms = {
        TB: summaryReady ? surveillanceSummary.disease_counts.TB : null,
        PN: summaryReady ? surveillanceSummary.disease_counts.PN : null,
        COVID: summaryReady ? surveillanceSummary.disease_counts.COVID : null,
        AURI: summaryReady ? surveillanceSummary.disease_counts.AURI : null,
        total: summaryReady
            ? surveillanceSummary.disease_label_count
            : null,
    };

    const symptomCounts = summaryReady
        ? surveillanceSummary.symptom_counts || []
        : [];

    const surveillanceDataStatusMessage = isSummaryFetching
    ? "Loading surveillance summary..."
    : isSummaryError
        ? getRequestErrorMessage(
            summaryError,
            "Unable to load surveillance data. Please try again.",
        )
        : summaryReady
            ? `${formatCount(
                surveillanceSummary.processed_entry_count
            )} processed entries match the selected filters in the ${selectedTimeLabel}.`
            : "Surveillance Summary is unavailable.";

    /* SUSPECTED CONDITIONS PERCENTAGE */
    const percentageData = summaryReady
        ? [
            { code: "TB", name: "Tuberculosis", color: "#32418C" },
            { code: "PN", name: "Pneumonia", color: "#2572A5" },
            { code: "COVID", name: "COVID-19", color: "#9BCC33" },
            { code: "AURI", name: "AURI", color: "#FBD117" },
        ].map((condition) => ({
            ...condition,
            count: surveillanceSummary.disease_counts[condition.code] || 0,
        })).filter((condition) => condition.count > 0)
        : [];

    const percentageTotal = percentageData.reduce(
        (total, condition) => total + condition.count,
        0
    );
    const RADIAN = Math.PI / 180;

    return (
        <div className="flex flex-col gap-[10px]">
            {/* PAGE HEADER */}
            <div className="flex items-end justify-between gap-[12px]">
                <div className="min-w-0">
                    <h1 className="text-[24px] font-semibold text-gray-800">
                        AI Surveillance
                    </h1>

                    <p className="text-gray-500 text-[14px]">
                        Real-time disease surveillance, outbreak monitoring, and AI-driven public health analytics.
                    </p>
                </div>

                <ToolbarButton
                    iconName="Printer"
                    variant="primary"
                    onClick={handlePrint}
                    disabled={!summaryReady || isPrinting}
                    className="min-h-[48px] shrink-0 !text-[16px]"
                >
                    {isPrinting ? "Preparing..." : "Print"}
                </ToolbarButton>
            </div>
            {printError && <p role="alert" className="text-sm text-[#B42318]">{printError}</p>}
            <div style={{ display: "none" }}>
                <SummaryPrintReport ref={printRef} report={printReport} />
            </div>

            {/* MAIN CONTENT */}
            <div className="grid grid-cols-1 items-stretch gap-[10px] xl:grid-cols-[minmax(0,2fr)_minmax(360px,1fr)]">
                {/* MAP SECTION */}
                <div className="flex min-w-0 flex-col rounded-[12px] border border-[#E5E5E5] bg-white p-[16px]">
                    <h2 className="text-[18px] font-semibold text-gray-800 mb-[12px]">Real-time Outbreak Monitoring</h2>
                    <div className="relative h-[720px] flex-none overflow-hidden rounded-[12px] border border-[#E5E5E5]">
                        <SurveillanceMap
                            filters={filters}
                            highlightRegion={selectedRegion === "all" ? null : selectedRegion}
                            center={getCenter()}
                            points={filteredSurveillancePoints}
                            isPointsLoading={isPointsLoading}
                            isPointsError={isPointsError}
                            onRetry={() => refetchMapPoints()}
                        />
                    </div>

                </div>
                {/* RIGHT PANELS */}
                <div className="flex min-h-0 flex-col gap-[10px] xl:[contain:size]">
                    {/* FILTERS AND STATUS */}
                    <div className="flex flex-col gap-[8px] rounded-[12px] border border-[#E5E5E5] bg-white p-[14px]">
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="rounded-[8px] border border-[#E5E5E5] px-[10px] py-[6px] text-xs font-medium text-gray-600 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
                            >
                                Reset filters
                            </button>
                        </div>

                        <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-3">
                            <ToolbarSelect
                                className="min-h-[48px] w-full min-w-0 !px-[8px] !text-[16px] font-medium"
                                value={filters.dateRange}
                                onChange={(event) =>
                                    handleChangeFilter("dateRange", event.target.value === "24h" ? "24h" : Number(event.target.value))
                                }
                            >
                                <option value="24h">Last 24 hours</option>
                                <option value={7}>Last 7 days</option>
                                <option value={30}>Last 30 days</option>
                            </ToolbarSelect>

                            <ToolbarSelect
                                className="min-h-[48px] w-full min-w-0 !px-[8px] !text-[16px] font-medium"
                                value={
                                    filters.region.length === accessibleRegions.length
                                        ? "all"
                                        : filters.region[0]?.value || "all"
                                }
                                onChange={(event) => {
                                    const value = event.target.value;

                                    handleChangeFilter(
                                        "region",
                                        value === "all"
                                            ? accessibleRegions
                                            : accessibleRegions.filter(
                                                (region) => region.value === value
                                            )
                                    );
                                }}
                            >
                                <option value="all">All Regions</option>
                                {accessibleRegions.map((region) => (
                                    <option key={region.value} value={region.value}>
                                        {region.label}
                                    </option>
                                ))}
                            </ToolbarSelect>

                            <ToolbarSelect
                                className="min-h-[48px] w-full min-w-0 !px-[8px] !text-[16px] font-medium"
                                value={filters.disease}
                                onChange={(event) =>
                                    handleChangeFilter("disease", event.target.value)
                                }
                            >
                                <option value="all">All Impacts</option>
                                <option value="tuberculosis">Tuberculosis</option>
                                <option value="pneumonia">Pneumonia</option>
                                <option value="covid">COVID</option>
                                <option value="auri">AURI</option>
                            </ToolbarSelect>

                        </div>

                        <div
                            role={isSummaryError ? "alert" : "status"}
                            className={`rounded-[8px] border px-[12px] py-[10px] text-sm ${
                                isSummaryError
                                    ? "border-[#FCA5A5] bg-[#FEF2F2] text-[#B42318]"
                                    : "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                            }`}
                        >
                            <p>{surveillanceDataStatusMessage}</p>

                            {isSummaryError && (
                                <button
                                    type="button"
                                    onClick={() => refetchSummary()}
                                    className="mt-[8px] font-semibold underline"
                                >
                                    Retry
                                </button>
                            )}
                        </div>
                    </div>
                    {/* SUMMARY CARDS */}
                    <div className="flex min-h-0 flex-1 flex-col rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
                        {/* SUSPECTED CASES */}
                        <div aria-busy={isSummaryFetching} className="xl:col-span-1 bg-white rounded-[12px] border border-[#E5E5E5] p-[16px]">
                            <div className="flex justify-between items-center h-full">
                                {/* LEFT */}
                                <div className="flex flex-col justify-center">
                                    <p className="text-gray-500 text-sm mb-[8px]">Disease Label Detections</p>
                                    <h2 className="text-[24px] font-semibold text-gray-800 leading-none">{renderDiseaseCount(filteredSuspectedSymptoms?.total, true)}</h2>
                                </div>
                                {/* RIGHT */}
                                <div className="grid grid-cols-2 gap-x-[32px] gap-y-[8px]">
                                    <div>
                                        <p className="text-xs text-gray-500 uppercase">TB</p>
                                        <p className="text-[12px] font-semibold text-gray-800">{renderDiseaseCount(filteredSuspectedSymptoms?.TB)}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-gray-500 uppercase">COVID</p>
                                        <p className="text-[12px] font-semibold text-gray-800">{renderDiseaseCount(filteredSuspectedSymptoms?.COVID)}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-gray-500 uppercase">Pneumonia</p>
                                        <p className="text-[12px] font-semibold text-gray-800">{renderDiseaseCount(filteredSuspectedSymptoms?.PN)}</p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-gray-500 uppercase">AURI</p>
                                        <p className="text-[12px] font-semibold text-gray-800">{renderDiseaseCount(filteredSuspectedSymptoms?.AURI)}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <section
                            aria-labelledby="symptom-frequency-title"
                            className="mt-[12px] flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[#E5E5E5] bg-white"
                        >
                            <div className="border-b border-[#E5E5E5] px-[16px] py-[12px]">
                                <h2 id="symptom-frequency-title" className="text-[18px] font-semibold text-gray-800">
                                    Symptom Frequency
                                </h2>
                                <p className="mt-[4px] text-xs leading-relaxed text-gray-500">
                                    Selected self-report symptoms and extracted symptom mentions from processed reports and social media. Each report counts once per symptom.
                                </p>
                            </div>
                            <div
                                role="region"
                                aria-labelledby="symptom-frequency-title"
                                aria-busy={isSummaryFetching}
                                tabIndex={0}
                                className="min-h-0 max-h-[280px] overflow-y-auto overscroll-contain rounded-b-[12px] px-[16px] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#32418C] xl:max-h-none xl:flex-1"
                            >
                                <div className="flex justify-between gap-[12px] pb-[8px] pt-[12px] text-xs font-medium text-gray-500" aria-hidden="true">
                                    <span>Symptom</span>
                                    <span>Reports</span>
                                </div>
                                {isSummaryFetching ? (
                                    <div role="status">
                                        <span className="sr-only">Loading symptom counts...</span>
                                        <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
                                            <div className="divide-y divide-[#E5E5E5]">
                                                {[
                                                    "w-[45%]", "w-[60%]", "w-[38%]", "w-[52%]",
                                                    "w-[64%]", "w-[46%]", "w-[56%]", "w-[40%]",
                                                ].map((width, index) => (
                                                    <div key={index} className="flex min-h-[44px] items-center justify-between gap-[16px] py-[12px]">
                                                        <div className={`h-[16px] rounded-[6px] bg-[#E4E7EB] ${width}`} />
                                                        <div className="h-[16px] w-[24px] shrink-0 rounded-[6px] bg-[#E4E7EB]" />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                ) : isSummaryError ? (
                                    <div className="py-[20px] text-sm text-[#B42318]">
                                        <p>Unable to load symptom frequency.</p>
                                        <button type="button" onClick={() => refetchSummary()} className="mt-[8px] font-semibold underline">Retry</button>
                                    </div>
                                ) : !summaryReady ? (
                                    <p className="py-[20px] text-sm text-gray-500">Symptom frequency is unavailable.</p>
                                ) : symptomCounts.length === 0 ? (
                                    <p className="py-[20px] text-sm leading-relaxed text-gray-500">No symptoms found in processed self reports or social media matching these filters.</p>
                                ) : (
                                    <dl className="divide-y divide-[#E5E5E5]">
                                        {symptomCounts.map(({ symptom, report_count }) => (
                                            <div key={symptom} className="flex items-center justify-between gap-[16px] py-[12px] text-sm">
                                                <dt className="min-w-0 break-words text-gray-700">{symptom}</dt>
                                                <dd className="shrink-0 font-semibold tabular-nums text-[#32418C]">
                                                    {formatCount(report_count)}<span className="sr-only"> reports</span>
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
            {/* HEALTH MONITORING */}
            <div className="grid grid-cols-1 items-stretch xl:grid-cols-3 gap-[10px]">
                {/* RESPIRATORY MONITORING */}
                <div className="flex min-w-0 flex-col bg-white rounded-[12px] border border-[#E5E5E5] px-[20px] pt-[20px] pb-[12px]">
                    <h2 className="text-[18px] font-semibold text-gray-800">
                        Respiratory Monitoring
                    </h2>
                    <RespiratoryMonitoringChart
                        region={respiratoryRegion}
                        summary={surveillanceSummary}
                        isSummaryFetching={isSummaryFetching}
                        isSummaryError={isSummaryError}
                        onRetrySummary={() => refetchSummary()}
                        environmentQuery={respiratoryEnvironment}
                    />
                </div>

                {/* TREND FORECASTING */}
                <div className="flex min-w-0 flex-col bg-white rounded-[12px] border border-[#E5E5E5] px-[20px] pt-[20px] pb-[12px]">
                    <h2 className="text-[18px] font-semibold text-gray-800">
                        Trend Forecasting
                    </h2>
                    <ForecastTrendChart
                        data={forecastQuery.currentData}
                        isFetching={forecastQuery.isFetching}
                        isError={forecastQuery.isError}
                        error={forecastQuery.error}
                        onRetry={() => forecastQuery.refetch()}
                    />
                </div>

                {/* SUSPECTED CONDITIONS PERCENTAGE */}
                <div className="flex min-w-0 flex-col bg-white rounded-[12px] border border-[#E5E5E5] px-[20px] pt-[20px] pb-[12px]">
                    <h2 className="text-[18px] font-semibold text-gray-800 mb-[12px]">
                        Suspected Conditions Percentage
                    </h2>
                    <p className="mb-[12px] text-sm text-gray-500">
                        Share of disease label detections for the selected filters.
                        A report may contribute more than one label.
                    </p>
                    {isSummaryFetching ? (
                        <ChartSkeleton variant="pie" label="Loading condition percentages..." />
                    ) : isSummaryError ? (
                        <div role="alert" className="flex h-[280px] flex-col items-center justify-center gap-3 text-center text-sm text-red-700">
                            <p>{surveillanceDataStatusMessage}</p>
                            <button
                                type="button"
                                onClick={() => refetchSummary()}
                                className="font-semibold underline"
                            >
                                Retry
                            </button>
                        </div>
                    ) : !summaryReady || percentageTotal === 0 ? (
                        <p role="status" className="flex h-[280px] items-center justify-center text-center text-sm text-gray-500">
                            {summaryReady
                                ? "No disease detections match the selected filters."
                                : "Surveillance summary is unavailable."}
                        </p>
                    ) : (
                        <>
                        <ResponsiveContainer width="100%" height={280}>
                            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>


                                <Pie
                                    data={percentageData}
                                    nameKey="name"
                                    cx="50%"
                                    cy="50%"
                                    outerRadius="95%"
                                    paddingAngle={0}
                                    labelLine={false}
                                    label={({
                                        cx,
                                        cy,
                                        midAngle,
                                        innerRadius,
                                        outerRadius,
                                        percent,
                                    }) => {
                                        if (percent < 0.05) return null;

                                        const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
                                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                                        const y = cy + radius * Math.sin(-midAngle * RADIAN);

                                        return (
                                            <text
                                                x={x}
                                                y={y}
                                                fill="white"
                                                textAnchor={x > cx ? "start" : "end"}
                                                dominantBaseline="central"
                                            >
                                                {`${(percent * 100).toFixed(0)}%`}
                                            </text>
                                        );
                                    }}
                                    fill="#8884d8"
                                    dataKey="count"
                                >
                                    {percentageData.map((entry) => (
                                        <Cell
                                            key={entry.code}
                                            fill={entry.color}
                                        />
                                    ))}
                                </Pie>
                                <Tooltip
                                    formatter={(value, name) => [
                                        `${Number(value).toLocaleString()} detections (${(
                                            Number(value) / percentageTotal * 100
                                        ).toFixed(1)}%)`,
                                        name,
                                    ]}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                        <ChartLegend items={percentageData} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

const ChartLegend = ({ items, columns = false }) => (
    <ul
        aria-label="Chart legend"
        className={`mt-4 shrink-0 text-[13px] leading-5 text-gray-700 ${
            columns
                ? "grid grid-cols-2 gap-x-4 gap-y-2"
                : "flex flex-wrap justify-center gap-x-3 gap-y-2"
        }`}
    >
        {items.map((item) => (
            <li key={item.key || item.code} className="flex min-w-0 items-center gap-2">
                <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                />
                <span>{item.name}</span>
            </li>
        ))}
    </ul>
);

export default AISurveillance;
