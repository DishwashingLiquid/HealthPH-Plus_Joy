import { useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import useOutsideClick from "../../../hooks/useOutsideClick";
import { ChartSkeleton } from "../../../components/LoadingSkeleton";
import { ToolbarButton } from "../../../components/ToolbarControls";
import Icon from "../../../components/Icon";
import { getDashboardRegionLabel } from "../dashboardRegions";

const REGISTERED_COLOR = "#32418C";
const GUEST_COLOR = "#CBD5E1";
const AXIS_TICK = { fontSize: 13, fontWeight: 600, fill: "#344054" };
const AXIS_CAPTION = { fontSize: 14, fontWeight: 700, fill: "#344054" };
const count = (value) => Number(value).toLocaleString();

function CoverageTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const region = payload[0].payload;
  const details = [
    ["Registered users", count(region.registeredReporterCount)],
    ["Unregistered users (guest sessions)", count(region.guestReporterCount)],
    ["Processed reports", count(region.reportCount)],
    ["Share across all regions", region.percentage == null ? "Unavailable" : `${region.percentage}%`],
  ];

  return (
    <div className="max-w-[320px] rounded-[8px] border border-[#E5E5E5] bg-white p-[12px] text-sm text-[#344054] shadow-sm">
      <p className="mb-[8px] font-semibold text-[#32418C]">{getDashboardRegionLabel(region.region)}</p>
      <dl className="space-y-[6px]">
        {details.map(([label, value]) => <div key={label} className="flex justify-between gap-[16px]">
          <dt>{label}</dt><dd className="shrink-0 font-semibold tabular-nums">{value}</dd>
        </div>)}
      </dl>
    </div>
  );
}
CoverageTooltip.propTypes = { active: PropTypes.bool, payload: PropTypes.arrayOf(PropTypes.object) };

export default function RegionalCoverageTab({
  availableRegions, errorMessage, isLoading, onRegionChange, onRetry,
  regionUserData, selectedRegions,
}) {
  const [showRegionDropdown, setShowRegionDropdown] = useState(false);
  const regionDropdownRef = useRef(null);
  useOutsideClick(regionDropdownRef, () => setShowRegionDropdown(false), showRegionDropdown);

  const visibleRegions = useMemo(() => (
    selectedRegions.length === 0 ? regionUserData
      : regionUserData.filter((region) => selectedRegions.includes(region.region))
  ), [regionUserData, selectedRegions]);
  const chartData = visibleRegions.map((region) => ({
    ...region, displayedUsers: region.registeredReporterCount + region.guestReporterCount,
  }));

  return (
    <section className="flex min-w-0 flex-col gap-[16px]">
      <div className="flex flex-wrap items-center justify-between gap-[12px]">
        <div className="min-w-0 flex-1 basis-[320px]">
          <h2 className="text-[18px] font-semibold text-gray-800">Distinct Mobile Reporters by Region</h2>
          <p className="mt-[4px] text-sm text-gray-500">Distinct registered users and guest sessions, grouped by the region in their processed self-reports.</p>
        </div>
        <div className="relative ml-auto" ref={regionDropdownRef}>
          <ToolbarButton
            onClick={() => setShowRegionDropdown((open) => !open)}
            disabled={isLoading || Boolean(errorMessage) || !availableRegions.length}
            aria-expanded={showRegionDropdown}
            aria-controls="regional-coverage-region-filter"
          >
            <span className="inline-flex items-center gap-[8px]">
              Filter Regions{selectedRegions.length > 0 ? ` (${selectedRegions.length})` : ""}
              <Icon iconName="ChevronDown" height="16px" width="16px" fill="#465360" />
            </span>
          </ToolbarButton>
          {showRegionDropdown && (
            <div id="regional-coverage-region-filter" role="group" aria-label="Filter regions" className="absolute right-0 top-full z-20 mt-[8px] w-[260px] max-w-[calc(100vw-64px)] rounded-[10px] border border-[#E5E5E5] bg-white py-[6px] shadow-lg">
              <p className="px-[14px] py-[8px] text-xs font-semibold text-gray-600">Select regions</p>
              <div className="max-h-[280px] overflow-y-auto">
                {availableRegions.map((region) => (
                  <label key={region} className="flex cursor-pointer items-center gap-[10px] px-[14px] py-[10px] text-sm text-gray-800 hover:bg-[#F8F9FA]">
                    <input type="checkbox" checked={selectedRegions.includes(region)} onChange={() => onRegionChange(region)} className="h-[16px] w-[16px] accent-[#32418C]" />
                    <span>{getDashboardRegionLabel(region)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {isLoading ? <ChartSkeleton height={340} label="Loading regional user coverage..." />
        : errorMessage ? (
          <div role="alert" className="flex min-h-[340px] flex-col items-center justify-center gap-[12px] text-center text-sm text-[#B42318]">
            <p>{errorMessage}</p>
            {onRetry && <ToolbarButton onClick={onRetry}>Retry</ToolbarButton>}
          </div>
        ) : !visibleRegions.length ? (
          <p role="status" className="flex min-h-[340px] items-center justify-center text-center text-sm text-gray-500">
            {regionUserData.length ? "No regions match the selected filters." : "No processed self-report coverage is available yet."}
          </p>
        ) : <>
          <ResponsiveContainer width="100%" height={340}>
            <BarChart data={chartData} margin={{ top: 24, right: 16, left: 8, bottom: 0 }}>
              <CartesianGrid stroke="#E5E5E5" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="region" interval="preserveStartEnd" minTickGap={8} angle={-40} textAnchor="end" height={84} tick={AXIS_TICK} label={{ value: "Region", position: "insideBottom", offset: 18, style: AXIS_CAPTION }} />
              <YAxis allowDecimals={false} width={64} tick={AXIS_TICK} label={{ value: "Users", angle: -90, position: "insideLeft", style: AXIS_CAPTION }} />
              <Tooltip content={<CoverageTooltip />} cursor={{ fill: "#F5F7FA" }} />
              <Bar dataKey="registeredReporterCount" name="Registered users" stackId="users" fill={REGISTERED_COLOR} maxBarSize={48} isAnimationActive={false} />
              <Bar dataKey="guestReporterCount" name="Unregistered users (guest sessions)" stackId="users" fill={GUEST_COLOR} radius={[4, 4, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                <LabelList dataKey="displayedUsers" position="top" offset={8} formatter={count} style={{ fill: "#344054", fontSize: 12, fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <ul aria-label="Regional coverage legend" className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-[13px] leading-5 text-gray-700">
            {[["Registered users", REGISTERED_COLOR], ["Unregistered users (guest sessions)", GUEST_COLOR]].map(([label, color]) => (
              <li key={label} className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />{label}</li>
            ))}
          </ul>
          <p className="text-xs text-gray-500">Each registered account or guest session counts once per region.</p>
        </>}
    </section>
  );
}

RegionalCoverageTab.propTypes = {
  availableRegions: PropTypes.arrayOf(PropTypes.string),
  errorMessage: PropTypes.string,
  isLoading: PropTypes.bool,
  onRegionChange: PropTypes.func.isRequired,
  onRetry: PropTypes.func,
  regionUserData: PropTypes.arrayOf(PropTypes.shape({
    region: PropTypes.string.isRequired,
    registeredReporterCount: PropTypes.number.isRequired, guestReporterCount: PropTypes.number.isRequired,
    reportCount: PropTypes.number.isRequired,
    percentage: PropTypes.number,
  })).isRequired,
  selectedRegions: PropTypes.arrayOf(PropTypes.string).isRequired,
};
RegionalCoverageTab.defaultProps = { availableRegions: [], errorMessage: "", isLoading: false };
