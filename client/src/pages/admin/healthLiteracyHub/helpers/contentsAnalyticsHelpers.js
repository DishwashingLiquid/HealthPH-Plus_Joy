import { CONTENTS_ANALYTICS_CONTENT_FILTERS, CONTENTS_ANALYTICS_TIME_RANGES } from "./healthLiteracyConfig";
import { formatNumber, formatPercent, getFilterLabel, getRegionLabel } from "./healthLiteracyFormatting";

export const DEFAULT_CONTENTS_ANALYTICS_FILTERS = {
  timeRange: "last-30-days", contentType: "all", region: "all",
};

export const buildContentsAnalyticsPrintReport = ({ filters, overview, user, generatedAt = new Date().toISOString() }) => ({
  title: "Contents Analytics",
  subtitle: "Mobile, public website, and dashboard content usage and engagement",
  generatedAt,
  generatedBy: [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Unavailable",
  totalLabel: "Matching content interactions",
  totalReports: overview.totalContentInteractions,
  filters: [
    { label: "Time range", value: getFilterLabel(CONTENTS_ANALYTICS_TIME_RANGES, filters.timeRange) },
    { label: "Content type", value: getFilterLabel(CONTENTS_ANALYTICS_CONTENT_FILTERS, filters.contentType) },
    { label: "Region", value: getRegionLabel(filters.region) },
    { label: "Channels", value: "Mobile, Public Website, and Dashboard" },
  ],
  notes: [
    "Interactions across mobile, public website, and dashboard count opens, shares, and downloads; repeated actions are included. Regional interactions use the reader region recorded with each event. Unknown regions are included only in All Regions.",
    "Content Pieces counts all non-archived uploaded items created in the selected period, including dashboard drafts. Each item counts once across channels. Inventory does not change with the reader region filter.",
    "Engagement rates compare distinct authenticated mobile and web accounts that interacted against registered mobile and active activated web accounts in the selected region. Accounts are counted once each; anonymous visitors count in interactions, but not this percentage.",
    "Content is ranked by total interactions across all three channels. All Regions includes items with no activity. A selected region shows only items with recorded activity there during the selected period; it does not use the creator's region.",
    "Unavailable features are not included in this report.",
  ],
  sections: [
    {
      title: "Overview",
      columns: [
        { key: "label", label: "Metric", width: 35 },
        { key: "value", label: "Value", width: 15, align: "right" },
        { key: "detail", label: "Details", width: 50 },
      ],
      rows: [
        { label: "Total Content Interactions", value: formatNumber(overview.totalContentInteractions), detail: "Mobile, public website, and dashboard opens, shares, and downloads" },
        { label: "Content Pieces", value: formatNumber(overview.contentPieces), detail: "Uploaded items created in the selected period" },
        { label: "Engagement Rate", value: formatPercent(overview.engagementRate), detail: `${formatNumber(overview.interactedUsers)} engaged accounts / ${formatNumber(overview.totalRegisteredUsers)} registered mobile and web accounts` },
      ],
    },
    {
      title: "Top Performing Content",
      columns: [
        { key: "rank", label: "Rank", width: 6, align: "right" },
        { key: "title", label: "Title", width: 30 },
        { key: "contentType", label: "Content Type", width: 14 },
        { key: "interactions", label: "Interactions", width: 15, align: "right" },
        { key: "interactedUsers", label: "Engaged Accounts", width: 17, align: "right" },
        { key: "engagement", label: "Engagement Rate", width: 18, align: "right" },
      ],
      rows: (overview.topPerformingContent || []).map((item) => ({
        ...item, engagement: formatPercent(item.engagementRate),
      })),
    },
  ],
});
