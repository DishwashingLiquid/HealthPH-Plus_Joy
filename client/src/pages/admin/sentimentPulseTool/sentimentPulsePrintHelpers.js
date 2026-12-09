import { getDashboardRegionLabel } from "../dashboardRegions";
import { isCount, formatShare, reportingScope, surveyCardSentiment } from "./sentimentContract";
import { getVisibleRegionalRows, regionalAnswerRows, regionalCardRows, regionalRow, regionalAssessment, regionalDisplayLabel,
  REGIONAL_ANSWER_SCOPE, REGIONAL_SUBMISSION_SCOPE, REGIONAL_SATISFACTION_SCOPE } from "./regionalMetrics";
import { formatPhDateTime } from "../../../utils/dateTimeHelpers";
import { SENTIMENT_PULSE_TABS } from "./tabs";

const count = (value) => isCount(value) ? value : "Unavailable";
const column = (key, label, width, align = "left") => ({ key, label, width, align });
const metrics = (row = {}, label) => ({ label,
  eligible: count(row.eligibleAnswers), analyzed: count(row.predictedAnswers), missing: count(row.answersWithoutResults),
  calm: count(row.calm), worried: count(row.worried), worriedShare: formatShare(row.worriedShare),
  scored: count(row.satisfactionAnswers), satisfied: count(row.satisfiedAnswers),
  neutral: count(row.neutralSatisfactionAnswers), dissatisfied: count(row.dissatisfiedAnswers),
  satisfactionShare: formatShare(row.satisfactionShare),
});
const metricSections = (title, rows, itemLabel = "Item") => [
  { title: `${title} — Sentiment`, columns: [column("label", itemLabel, 28), column("eligible", "Eligible Answers", 12, "right"),
    column("analyzed", "Analyzed", 12, "right"), column("missing", "Without Results", 12, "right"),
    column("calm", "Calm", 12, "right"), column("worried", "Worried", 12, "right"), column("worriedShare", "Worried Share", 12, "right")], rows },
  { title: `${title} — Satisfaction`, columns: [column("label", itemLabel, 30), column("scored", "Scored Answers", 14, "right"),
    column("satisfied", "Satisfied", 14, "right"), column("neutral", "Neutral", 14, "right"),
    column("dissatisfied", "Dissatisfied", 14, "right"), column("satisfactionShare", "Satisfied Share", 14, "right")], rows },
];

export function buildSentimentPulsePrintReport({ activeTab, timeRange, customStartDate, customEndDate,
  selectedRegions = [], regionalAnalysis, showEmptyRegions = false, surveys = [], trends,
  surveyFeedback = {}, user, generatedAt = new Date().toISOString() }) {
  const mobile = activeTab === "mobile-surveys";
  const data = activeTab === "regional-analysis" ? regionalAnalysis : trends;
  const report = {
    title: `Sentiment Pulse — ${SENTIMENT_PULSE_TABS.find((tab) => tab.id === activeTab)?.label || "Unavailable"}`,
    subtitle: "Mobile survey responses and stored sentiment results",
    generatedAt,
    generatedBy: [user?.first_name, user?.last_name].filter(Boolean).join(" ") || "Unavailable",
    totalLabel: mobile ? "Surveys" : "Eligible mobile feedback answers",
    totalReports: mobile ? surveys.length : count(data?.totals?.eligibleAnswers),
    filters: [
      { label: "Time range", value: mobile ? "Whole survey; all dates" : ({ "last-7-days": "Last 7 days", "last-30-days": "Last 30 days", "last-90-days": "Last 90 days", custom: "Custom range" })[timeRange] || timeRange },
      ...(!mobile ? [{ label: "Dates", value: `${data?.filters?.startDate || customStartDate} to ${data?.filters?.endDate || customEndDate}` }] : []),
      { label: "Regions", value: mobile || !selectedRegions.length ? "All regions (including unknown)" : selectedRegions.map(getDashboardRegionLabel).join(", ") },
      { label: "Source", value: "Mobile survey responses" },
    ],
    notes: ["Answer counts are not unique respondents. Sentiment percentages use analyzed Calm and Worried answers; satisfaction percentages use valid scored answers. Unavailable values remain unavailable."],
    sections: [],
  };
  if (activeTab === "sentiment-trends") {
    if (!trends) throw new Error("Load sentiment results before printing.");
    const selected = data.filters?.surveyId;
    report.filters.push({ label: "Survey", value: selected ? `${surveys.find((survey) => survey.id === selected)?.title || selected} (${selected})` : "All surveys" });
    report.notes.push(reportingScope(trends));
    if (trends.excludedInvalidSubmissionDates) report.notes.push(`${trends.excludedInvalidSubmissionDates} answers excluded because their submission dates are missing or invalid.`);
    if (trends.mixedModelVersions) report.notes.push("Results include multiple model versions.");
    report.sections = [
      ...metricSections("Overview", [metrics(trends.totals, "All matching answers")]),
      ...metricSections("Daily Results", (trends.daily || []).map((row) => metrics(row, row.date)), "Date"),
      ...metricSections("Regional Results", (trends.regions || []).map((row) => metrics(row, row.region ? getDashboardRegionLabel(row.region) : "Unknown region")), "Region"),
      ...metricSections("Survey Results", (trends.surveys || []).map((row) => metrics(row, `${surveys.find((survey) => survey.id === row.surveyId)?.title || row.surveyId} (${row.surveyId})`)), "Survey"),
    ];
  } else if (activeTab === "regional-analysis") {
    if (!regionalAnalysis) throw new Error("Load regional results before printing.");
    report.filters.push({ label: "Survey scope", value: "All surveys; the Sentiment Trends survey selection does not apply" });
    report.notes.push(REGIONAL_SUBMISSION_SCOPE, REGIONAL_ANSWER_SCOPE, REGIONAL_SATISFACTION_SCOPE);
    const answers = regionalAnswerRows(data);
    const visible = getVisibleRegionalRows(selectedRegions, answers, answers.unknown).map((row) => ({ ...row, data: regionalRow(data, row.value) }));
    const selected = regionalCardRows(visible, selectedRegions.length > 0 || showEmptyRegions);
    const rows = [{ label: "Overall (filtered)", data: data.totals }, ...selected];
    const regionalMetrics = rows.map((row) => {
      const assessment = regionalAssessment(data, row.data);
      const values = row.data && { ...row.data, ...(data.satisfactionStatus !== "configured" ? {
        satisfactionAnswers: null, satisfiedAnswers: null, neutralSatisfactionAnswers: null, dissatisfiedAnswers: null,
      } : {}) };
      return { ...metrics(values, row.label), submissions: count(row.data?.analyzedSubmissions),
        linked: count(row.data?.linkedAnalyzedSubmissions), sentiment: regionalDisplayLabel(assessment.sentiment.label),
        satisfaction: regionalDisplayLabel(assessment.satisfaction.label),
        satisfactionShare: formatShare(assessment.satisfaction.share) };
    });
    report.sections = [
      { title: "Regional Overview", columns: [column("label", "Region", 28), column("submissions", "Submissions Analyzed", 18, "right"),
        column("linked", "Linked Submissions", 18, "right"), column("sentiment", "Sentiment", 18), column("satisfaction", "Satisfaction", 18)], rows: regionalMetrics },
      ...metricSections("Regional Answer Results", regionalMetrics, "Region"),
    ];
  } else if (mobile) {
    report.notes.push("Survey cards cover whole-survey mobile results across all dates and regions. Only stored results are printed; printing does not run a model.");
    report.sections.push({ title: "Mobile Surveys", columns: [column("id", "Survey ID", 14), column("title", "Title", 27), column("status", "Status", 12),
      column("scheduled", "Publication Date", 23), column("responses", "Mobile Responses", 12, "right"), column("target", "Target", 12, "right")],
      rows: surveys.map((survey) => ({ ...survey, responses: count(survey.responses), target: count(survey.target), scheduled: formatPhDateTime(survey.scheduledAt) })) });
    const results = surveys.filter((survey) => survey.status === "Ended").map((survey) => {
      const snapshot = surveyFeedback[survey.id];
      const data = snapshot?.isError ? undefined : snapshot?.data?.summary;
      if (!data) throw new Error("Wait for the ended surveys' feedback results to load before printing.");
      return { ...metrics(data.totals, `${survey.title} (${survey.id})`), assessment: surveyCardSentiment(data).label };
    });
    if (results.length) report.sections.push(
      { title: "Whole-Survey Assessment", columns: [column("label", "Survey", 60), column("assessment", "Sentiment", 40)], rows: results },
      ...metricSections("Whole-Survey Results", results, "Survey"),
    );
  } else throw new Error("Select a valid Sentiment Pulse tab before printing.");
  return report;
}
