/* eslint-disable react/prop-types */
import SentimentPulseFilters from "./SentimentPulseFilters";
import { ToolbarButton, ToolbarSelect } from "../../../components/ToolbarControls";

export default function SentimentTrendsToolbar({ surveys = [], surveyId, onSurveyChange,
  onRefresh, isFetching, isUninitialized, filterError, ...filters }) {
  return <section aria-label="Sentiment Trends filters" aria-busy={isFetching}>
    <SentimentPulseFilters {...filters} trailingAction={
      <ToolbarButton type="button" onClick={onRefresh} disabled={Boolean(filterError) || isFetching || isUninitialized}
        className="w-full justify-center whitespace-nowrap sm:w-auto">
        {isFetching ? "Refreshing..." : "Refresh Results"}
      </ToolbarButton>
    }>
      <label className="w-full min-w-0 sm:min-w-[180px] sm:flex-[0.5]">
        <span className="sr-only">Survey</span>
        <ToolbarSelect value={surveyId} onChange={(event) => onSurveyChange(event.target.value)}
          className="w-full min-w-0 text-gray-800">
          <option value="">All surveys</option>
          {surveys.map((survey) => <option key={survey.id} value={survey.id}>{survey.title} ({survey.id})</option>)}
        </ToolbarSelect>
      </label>
    </SentimentPulseFilters>
  </section>;
}
