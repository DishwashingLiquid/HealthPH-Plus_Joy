/* eslint-disable react/prop-types */
import { useEffect, useRef, useState } from "react";
import {
  DASHBOARD_REGIONS as REGIONS,
  getDashboardRegionLabel as getRegionLabel,
} from "../dashboardRegions";

export default function SentimentPulseFilters({
  timeRange,
  onTimeRangeChange,
  selectedRegions,
  onRegionChange,
  onSelectAllRegions,
  customStartDate,
  customEndDate,
  onCustomStartDateChange,
  onCustomEndDateChange,
  maxDate,
  children,
  trailingAction,
}) {
  const [showRegionDropdown, setShowRegionDropdown] = useState(false);
  const regionDropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        regionDropdownRef.current &&
        !regionDropdownRef.current.contains(event.target)
      ) {
        setShowRegionDropdown(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <div className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
      <div className={children || trailingAction ? "flex flex-col gap-[12px] sm:flex-row sm:flex-wrap sm:items-center" : "flex flex-col gap-[12px] sm:flex-row"}>
        <div className="w-full sm:w-[140px]">
          <select
            value={timeRange}
            aria-label="Reporting time range"
            onChange={(event) => onTimeRangeChange(event.target.value)}
            className="min-h-[40px] w-full rounded-[10px] border border-[#E5E5E5] bg-white px-[14px] py-[10px] text-sm text-gray-800 outline-none focus:border-[#32418C] focus:ring-2 focus:ring-[#D9E3F2]"
          >
            <option value="last-7-days">Last 7 Days</option>
            <option value="last-30-days">Last 30 Days</option>
            <option value="last-90-days">Last 90 Days</option>
            <option value="custom">Custom Range</option>
          </select>
        </div>

        <div className="w-full sm:w-[140px]">
          <div className="relative" ref={regionDropdownRef}>
            <button
              type="button"
              aria-expanded={showRegionDropdown}
              aria-label="Select reporting regions"
              onKeyDown={(event) => { if (event.key === "Escape") setShowRegionDropdown(false); }}
              onClick={() => setShowRegionDropdown(!showRegionDropdown)}
              className="flex min-h-[40px] w-full items-center justify-between gap-[12px] rounded-[10px] border border-[#E5E5E5] bg-white px-[14px] py-[10px] text-left text-sm text-gray-800 outline-none transition hover:bg-[#F8F9FA] focus:border-[#32418C] focus:ring-2 focus:ring-[#D9E3F2]"
            >
              <span>
                {selectedRegions.length === 0
                  ? "All Regions"
                  : `${selectedRegions.length} Selected`}
              </span>
              <span className="text-xs font-semibold text-gray-500">v</span>
            </button>

            {showRegionDropdown && (
              <div onKeyDown={(event) => { if (event.key === "Escape") { setShowRegionDropdown(false); regionDropdownRef.current?.querySelector("button")?.focus(); } }} className="absolute left-0 right-0 top-full z-20 mt-[8px] max-h-[260px] overflow-y-auto rounded-[12px] border border-[#E5E5E5] bg-white shadow-lg">
                <div className="border-b border-[#E5E5E5] px-[14px] py-[10px]">
                  <label className="flex cursor-pointer items-center">
                    <input
                      type="checkbox"
                      checked={selectedRegions.length === REGIONS.length}
                      onChange={onSelectAllRegions}
                      className="h-[16px] w-[16px] accent-[#32418C]"
                    />
                    <span className="ml-[10px] text-sm font-semibold text-gray-800">
                      Select All
                    </span>
                  </label>
                </div>

                {REGIONS.map((region) => (
                  <div
                    key={region.value}
                    className="px-[14px] py-[10px] hover:bg-[#F8F9FA]"
                  >
                    <label className="flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        checked={selectedRegions.includes(region.value)}
                        onChange={() => onRegionChange(region.value)}
                        className="h-[16px] w-[16px] accent-[#32418C]"
                      />
                      <span className="ml-[10px] text-sm text-gray-800">
                        {region.label}
                      </span>
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        {children}
        {trailingAction && <div className="w-full sm:ml-auto sm:w-auto">{trailingAction}</div>}
      </div>

      {timeRange === "custom" && onCustomStartDateChange && (
        <div className="mt-[12px] grid grid-cols-1 gap-[12px] sm:grid-cols-2">
          <label className="text-sm font-medium text-gray-700">
            Start date
            <input
              type="date"
              value={customStartDate}
              max={maxDate}
              onChange={(event) => onCustomStartDateChange(event.target.value)}
              className="mt-[6px] min-h-[40px] w-full rounded-[10px] border border-[#E5E5E5] bg-white px-[14px] py-[8px] text-sm text-gray-800 outline-none focus:border-[#32418C] focus:ring-2 focus:ring-[#D9E3F2]"
            />
          </label>
          <label className="text-sm font-medium text-gray-700">
            End date
            <input
              type="date"
              value={customEndDate}
              min={customStartDate}
              max={maxDate}
              onChange={(event) => onCustomEndDateChange(event.target.value)}
              className="mt-[6px] min-h-[40px] w-full rounded-[10px] border border-[#E5E5E5] bg-white px-[14px] py-[8px] text-sm text-gray-800 outline-none focus:border-[#32418C] focus:ring-2 focus:ring-[#D9E3F2]"
            />
          </label>
          <p className="text-xs text-[#667085] sm:col-span-2">
            Dates are interpreted as complete Philippine calendar days; today ends at the current server time.
          </p>
        </div>
      )}

      {selectedRegions.length > 0 && (
        <div className="mt-[16px] border-t border-[#E5E5E5] pt-[14px]">
          <p className="mb-[8px] text-sm text-gray-500">Active filters:</p>
          <div className="flex flex-wrap gap-[8px]">
            {selectedRegions.map((region) => (
              <span
                key={region}
                className="inline-flex items-center gap-[8px] rounded-full border border-[#D9E3F2] bg-[#F5F8FD] px-[10px] py-[5px] text-xs font-semibold text-[#32418C]"
              >
                {getRegionLabel(region)}
                <button
                  type="button"
                  aria-label={`Remove ${getRegionLabel(region)} filter`}
                  onClick={() => onRegionChange(region)}
                  className="text-[#32418C] hover:text-[#27346F]"
                >
                  x
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
