import { getDashboardRegionLabel } from "../../dashboardRegions";
export const formatNumber = (value) =>
  new Intl.NumberFormat("en-US").format(value ?? 0);

export const formatPercent = (value) =>
  `${Math.round(value ?? 0)}%`;

export const getFilterLabel = (options, value) =>
  options.find((option) => option.value === value)?.label ?? value;

export const getRegionLabel = (value) => {
  if (value === "all") return "All regions";
  return getDashboardRegionLabel(value);
};
