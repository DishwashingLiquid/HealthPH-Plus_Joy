import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  useCreateSentimentPulseSurveyMutation,
  useDeleteSentimentPulseSurveyMutation,
  useFetchSentimentPulseRegionalAnalyticsQuery,
  useFetchSentimentPulseSurveysQuery,
  useFetchSentimentPulseSummaryQuery,
  useFetchSentimentPulseTrendsQuery,
  useScheduleSentimentPulseSurveyMutation,
  useUpdateSentimentPulseSurveyMutation,
} from "../../../features/api/sentimentPulseSlice";
import { ToolbarButton } from "../../../components/ToolbarControls";
import ModalWithBody from "../../../components/admin/ModalWithBody";
import MobileSurveys, {
  MobileSurveyCreateModal,
  MobileSurveyReviewModal,
  MobileSurveyScheduleModal,
  buildSurveyJson,
  createDraftFromSurvey,
  createQuestion,
  emptyDraft,
  getDefaultScheduleDateTime,
  validateDraft,
} from "./MobileSurveys";

import { getRequestErrorMessage } from "../../../utils/apiErrorHelpers";
import useUrlTab from "../../../hooks/useUrlTab";

import RegionalAnalysis from "./RegionalAnalysis";
import { DASHBOARD_REGIONS as REGIONS } from "../dashboardRegions";
import SentimentPulseFilters from "./SentimentPulseFilters";
import SentimentTrends from "./SentimentTrends";
import SentimentTrendsToolbar from "./SentimentTrendsToolbar";
import SurveySummaryCards from "./SurveySummaryCards";
import {
  exportSentimentPulseCsv,
  showSentimentPulsePdfExportNotice,
} from "./exportUtils";
import { SENTIMENT_PULSE_TABS } from "./tabs";
import { dateRangeError } from "./sentimentContract";
import { getPhilippineDateInput } from "../../../utils/dateTimeHelpers";

const freezeSnapshot = (value) => {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) {
    return value;
  }

  Object.values(value).forEach(freezeSnapshot);
  return Object.freeze(value);
};

const createSurveySubmissionSnapshot = (draft, editingSurvey) => {
  const payload = {
    title: draft.title.trim(),
    subtitle: draft.subtitle.trim() || "Draft mobile sentiment survey",
    target: Number(draft.target),
    questions: draft.questions,
    surveyJson: buildSurveyJson(draft),
  };
  const snapshot = {
    mode: editingSurvey ? "update" : "create",
    surveyId: editingSurvey?.id || "",
    payload: JSON.parse(JSON.stringify(payload)),
    requiresUpdateAcknowledgement: Boolean(
      editingSurvey &&
        (Number(editingSurvey.responses ?? editingSurvey.responseCount ?? 0) >
          0 ||
          editingSurvey.scheduledAt)
    ),
  };

  return freezeSnapshot(snapshot);
};

const SURVEY_REFRESH_OPTIONS = {
  pollingInterval: 60000,
  refetchOnMountOrArgChange: true,
  refetchOnFocus: true,
};

export default function SentimentPulseTool() {
  const [activeTab, setActiveTab] = useUrlTab(
    "tab",
    SENTIMENT_PULSE_TABS.map(({ id }) => id),
    "sentiment-trends",
  );
  const [selectedRegions, setSelectedRegions] = useState([]);
  const [showEmptyRegions, setShowEmptyRegions] = useState(false);
  const [timeRange, setTimeRange] = useState("last-30-days");
  const [selectedSurveyId, setSelectedSurveyId] = useState("");
  const [customStartDate, setCustomStartDate] = useState(() =>
    getPhilippineDateInput(-29)
  );
  const [customEndDate, setCustomEndDate] = useState(() =>
    getPhilippineDateInput()
  );
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [draftError, setDraftError] = useState("");
  const [pendingSurveySubmission, setPendingSurveySubmission] = useState(null);
  const [reviewError, setReviewError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [editingSurvey, setEditingSurvey] = useState(null);
  const [scheduleItems, setScheduleItems] = useState([]);
  const [scheduleError, setScheduleError] = useState("");
  const isConfirmingSurveyRef = useRef(false);
  const trendFilters = { timeRange, regions: selectedRegions, startDate: customStartDate, endDate: customEndDate, surveyId: selectedSurveyId };
  const filterError = dateRangeError(trendFilters);
  const { currentData: trends, isFetching: isTrendsFetching, isError: isTrendsError, isUninitialized: isTrendsUninitialized, refetch: refetchTrends } =
    useFetchSentimentPulseTrendsQuery(trendFilters, { ...SURVEY_REFRESH_OPTIONS, skip: Boolean(filterError) });
  // Regional reporting covers all surveys, independently of the Trends selector.
  const regionalFilters = { timeRange, regions: selectedRegions, startDate: customStartDate, endDate: customEndDate };
  const {
    currentData: regionalAnalysisData,
    isLoading: isRegionalAnalysisLoading,
    isError: isRegionalAnalysisError,
    isFetching: isRegionalAnalysisFetching,
    refetch: refetchRegionalAnalysis,
    isUninitialized: isRegionalAnalysisUninitialized,
  } = useFetchSentimentPulseRegionalAnalyticsQuery(regionalFilters,
    { ...SURVEY_REFRESH_OPTIONS, skip: Boolean(filterError) || activeTab !== "regional-analysis" });
  const {
    data: surveysData = [],
    isLoading: isSurveysLoading,
    isError: isSurveysError,
    refetch: refetchSurveys,
  } = useFetchSentimentPulseSurveysQuery(undefined, SURVEY_REFRESH_OPTIONS);
  const {
    data: summary,
    isLoading: isSummaryLoading,
    isError: isSummaryError,
    refetch: refetchSummary,
  } = useFetchSentimentPulseSummaryQuery(undefined, SURVEY_REFRESH_OPTIONS);

  useEffect(() => {
    // Polling also catches publication/deletion when the response cutoff stays
    // the same. Focus refresh catches up after a background tab was throttled.
    const refresh = () => {
      refetchSummary();
      refetchSurveys();
      if (!isRegionalAnalysisUninitialized) refetchRegionalAnalysis();
    };
    const boundary = Date.parse(summary?.nextReportingPeriod);
    let timer;
    const scheduleBoundary = () => {
      if (!Number.isFinite(boundary)) return;
      const remaining = boundary - Date.now();
      if (remaining <= 0) {
        refresh();
      } else {
        // Browser timers cannot hold an entire 31-day month in one timeout.
        timer = window.setTimeout(scheduleBoundary, Math.min(remaining, 2147483647));
      }
    };
    scheduleBoundary();
    window.addEventListener("focus", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [
    summary?.nextReportingPeriod,
    refetchRegionalAnalysis,
    refetchSummary,
    refetchSurveys,
    isRegionalAnalysisUninitialized,
  ]);
  const [createSentimentPulseSurvey, { isLoading: isCreatingSurvey }] =
    useCreateSentimentPulseSurveyMutation();
  const [updateSentimentPulseSurvey, { isLoading: isUpdatingSurvey }] =
    useUpdateSentimentPulseSurveyMutation();
  const [deleteSentimentPulseSurvey, { isLoading: isDeletingSurvey }] =
    useDeleteSentimentPulseSurveyMutation();
  const [scheduleSentimentPulseSurvey, { isLoading: isSchedulingSurvey }] =
    useScheduleSentimentPulseSurveyMutation();
  const surveys = useMemo(
    () => (Array.isArray(surveysData) ? surveysData : surveysData?.surveys ?? []),
    [surveysData]
  );
  useEffect(() => {
    if (selectedSurveyId && !isSurveysLoading && !isSurveysError && !surveys.some((survey) => survey.id === selectedSurveyId)) {
      setSelectedSurveyId("");
    }
  }, [selectedSurveyId, isSurveysLoading, isSurveysError, surveys]);
  const [surveyFeedback, setSurveyFeedback] = useState({});
  const handleFeedbackSnapshot = useCallback((surveyId, snapshot) => {
    setSurveyFeedback((current) => ({ ...current, [surveyId]: snapshot }));
  }, []);
  const mobileExportUnavailable = isSurveysLoading || isSurveysError || surveys.some((survey) => {
    const snapshot = surveyFeedback[survey.id];
    return (survey.status === "Ended" || snapshot) && (!snapshot?.data || snapshot.isError || snapshot.isFetching);
  });
  const draftSurveys = useMemo(
    () => surveys.filter((survey) => survey.status === "Draft"),
    [surveys]
  );
  const hasDraftSurveys = draftSurveys.length > 0;
  const scheduleButtonLabel = "Publish Survey";
  const scheduleButtonHelper = isSurveysLoading
    ? "Loading surveys..."
    : isSurveysError
      ? "Unable to load surveys. Try again before scheduling."
      : hasDraftSurveys
        ? ""
        : "Create a draft survey before scheduling publication.";

  const resetDraft = () => {
    setDraft(emptyDraft);
    setDraftError("");
  };

  const handleNewSurvey = () => {
    setEditingSurvey(null);
    setIsDeleteModalOpen(false);
    setDeleteError("");
    setPendingSurveySubmission(null);
    setReviewError("");
    resetDraft();
    setIsCreateModalOpen(true);
  };

  const handleCloseModal = () => {
    setEditingSurvey(null);
    setIsDeleteModalOpen(false);
    setDeleteError("");
    setPendingSurveySubmission(null);
    setReviewError("");
    setIsCreateModalOpen(false);
    resetDraft();
  };

  const handleEditSurvey = (survey) => {
    setEditingSurvey(survey);
    setIsDeleteModalOpen(false);
    setDeleteError("");
    setPendingSurveySubmission(null);
    setReviewError("");
    setDraft(createDraftFromSurvey(survey));
    setDraftError("");
    setIsCreateModalOpen(true);
  };

  const resetScheduleForm = () => {
    setScheduleItems([]);
    setScheduleError("");
  };

  const handleOpenScheduleModal = () => {
    const defaultScheduledAt = getDefaultScheduleDateTime();

    setScheduleItems(
      draftSurveys.map((survey, index) => ({
        surveyId: survey.id,
        title: survey.title || "Untitled survey",
        target: survey.target,
        scheduledAt: defaultScheduledAt,
        selected: index === 0,
        status: "idle",
        error: "",
      }))
    );
    setScheduleError("");
    setIsScheduleModalOpen(true);
  };

  const handleScheduleButtonClick = () => {
    handleOpenScheduleModal();
  };

  const handleCloseScheduleModal = () => {
    setIsScheduleModalOpen(false);
    resetScheduleForm();
  };

  const handleScheduleItemSelectedChange = (surveyId, selected) => {
    setScheduleItems((currentItems) =>
      currentItems.map((item) =>
        item.surveyId === surveyId
          ? {
              ...item,
              selected,
              status: item.status === "success" ? "success" : "idle",
              error: "",
            }
          : item
      )
    );
    setScheduleError("");
  };

  const handleScheduleItemDateChange = (surveyId, scheduledAtValue) => {
    setScheduleItems((currentItems) =>
      currentItems.map((item) =>
        item.surveyId === surveyId
          ? {
              ...item,
              scheduledAt: scheduledAtValue,
              status: item.status === "success" ? "success" : "idle",
              error: "",
            }
          : item
      )
    );
    setScheduleError("");
  };

  const handleDraftFieldChange = (field, value) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
    setDraftError("");
  };

  const handleAddQuestion = (type) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      questions: [...currentDraft.questions, createQuestion(type)],
    }));
    setDraftError("");
  };

  const handleQuestionChange = (questionId, field, value) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      questions: currentDraft.questions.map((question) =>
        question.id === questionId ? { ...question, [field]: value } : question
      ),
    }));
    setDraftError("");
  };

  const handleChoiceChange = (questionId, choiceIndex, value) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      questions: currentDraft.questions.map((question) => {
        if (question.id !== questionId) {
          return question;
        }

        return {
          ...question,
          choices: question.choices.map((choice, index) =>
            index === choiceIndex ? value : choice
          ),
        };
      }),
    }));
    setDraftError("");
  };

  const handleAddChoice = (questionId) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      questions: currentDraft.questions.map((question) =>
        question.id === questionId
          ? {
              ...question,
              choices: [
                ...question.choices,
                `Option ${question.choices.length + 1}`,
              ],
            }
          : question
      ),
    }));
  };

  const handleRemoveChoice = (questionId, choiceIndex) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      questions: currentDraft.questions.map((question) => {
        if (question.id !== questionId) {
          return question;
        }

        return {
          ...question,
          choices: question.choices.filter((_, index) => index !== choiceIndex),
        };
      }),
    }));
  };

  const handleRemoveQuestion = (questionId) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      questions: currentDraft.questions.filter(
        (question) => question.id !== questionId
      ),
    }));
    setDraftError("");
  };

  const handleMoveQuestion = (questionId, direction) => {
    setDraft((currentDraft) => {
      const questionIndex = currentDraft.questions.findIndex(
        (question) => question.id === questionId
      );
      const destinationIndex = questionIndex + direction;

      if (
        questionIndex < 0 ||
        destinationIndex < 0 ||
        destinationIndex >= currentDraft.questions.length
      ) {
        return currentDraft;
      }

      const questions = [...currentDraft.questions];
      [questions[questionIndex], questions[destinationIndex]] = [
        questions[destinationIndex],
        questions[questionIndex],
      ];
      return { ...currentDraft, questions };
    });
    setDraftError("");
  };

  const handleCreateSurvey = () => {
    const validationMessage = validateDraft(draft);

    if (validationMessage) {
      setDraftError(validationMessage);
      return;
    }

    setReviewError("");
    setPendingSurveySubmission(createSurveySubmissionSnapshot(draft, null));
  };

  const handleUpdateSurvey = () => {
    if (!editingSurvey) {
      return;
    }

    const validationMessage = validateDraft(draft);

    if (validationMessage) {
      setDraftError(validationMessage);
      return;
    }

    setReviewError("");
    setPendingSurveySubmission(
      createSurveySubmissionSnapshot(draft, editingSurvey)
    );
  };

  const handleConfirmSurvey = async () => {
    if (!pendingSurveySubmission || isConfirmingSurveyRef.current) {
      return;
    }

    isConfirmingSurveyRef.current = true;
    setReviewError("");

    try {
      if (pendingSurveySubmission.mode === "update") {
        await updateSentimentPulseSurvey({
          surveyId: pendingSurveySubmission.surveyId,
          data: pendingSurveySubmission.payload,
        }).unwrap();
      } else {
        await createSentimentPulseSurvey(
          pendingSurveySubmission.payload
        ).unwrap();
      }

      setActiveTab("mobile-surveys");
      handleCloseModal();
    } catch (error) {
      setReviewError(getRequestErrorMessage(
        error,
        pendingSurveySubmission.mode === "update"
          ? "Unable to update the survey. Please try again."
          : "Unable to create the survey draft. Please try again.",
      ));
    } finally {
      isConfirmingSurveyRef.current = false;
    }
  };

  const handleBackToEdit = () => {
    if (isCreatingSurvey || isUpdatingSurvey) {
      return;
    }

    setReviewError("");
    setPendingSurveySubmission(null);
  };

  const handleDeleteSurvey = async () => {
    if (!editingSurvey) {
      return;
    }

    try {
      await deleteSentimentPulseSurvey(editingSurvey.id).unwrap();
      setActiveTab("mobile-surveys");
      handleCloseModal();
    } catch (error) {
      setDeleteError(getRequestErrorMessage(
        error,
        "Unable to delete the survey. Please try again.",
      ));
    }
  };

  const handleScheduleSurvey = async () => {
    if (scheduleItems.length === 0) {
      setScheduleError("Create a draft survey before scheduling publication.");
      return;
    }

    const selectedItems = scheduleItems.filter((item) => item.selected);

    if (selectedItems.length === 0) {
      setScheduleError("Select at least one draft survey to schedule.");
      return;
    }

    const hasMissingDate = selectedItems.some((item) => !item.scheduledAt);

    if (hasMissingDate) {
      setScheduleItems((currentItems) =>
        currentItems.map((item) =>
          item.selected && !item.scheduledAt
            ? {
                ...item,
                status: "error",
                error: "Set a publish date and time.",
              }
            : item
        )
      );
      setScheduleError("Set the publish date and time for each selected survey.");
      return;
    }

    setScheduleError("");
    setScheduleItems((currentItems) =>
      currentItems.map((item) =>
        item.selected ? { ...item, status: "idle", error: "" } : item
      )
    );

    const scheduleResults = await Promise.allSettled(
      selectedItems.map((item) =>
        scheduleSentimentPulseSurvey({
          surveyId: item.surveyId,
          scheduledAt: item.scheduledAt,
        }).unwrap()
      )
    );
    const resultsBySurveyId = selectedItems.reduce((results, item, index) => {
      results[item.surveyId] = scheduleResults[index];
      return results;
    }, {});
    const failedResults = scheduleResults.filter(
      (result) => result.status === "rejected"
    );

    if (failedResults.length === 0) {
      handleCloseScheduleModal();
      return;
    }

    setScheduleItems((currentItems) =>
      currentItems.map((item) => {
        const result = resultsBySurveyId[item.surveyId];

        if (!result) {
          return item;
        }

        if (result.status === "fulfilled") {
          return {
            ...item,
            selected: false,
            status: "success",
            error: "",
          };
        }

        return {
          ...item,
          selected: true,
          status: "error",
          error: getRequestErrorMessage(
            result.reason,
            "Unable to schedule this survey. Please try again.",
          ),
        };
      })
    );
    setScheduleError(
      failedResults.length === selectedItems.length
        ? "Unable to schedule the selected surveys. Please try again."
        : "Some surveys were scheduled. Review the failed rows and try again."
    );
  };

  const handleRegionChange = (regionValue) => {
    if (selectedRegions.includes(regionValue)) {
      setSelectedRegions(selectedRegions.filter((region) => region !== regionValue));
    } else {
      setSelectedRegions([...selectedRegions, regionValue]);
    }
  };

  const handleSelectAllRegions = () => {
    if (selectedRegions.length === REGIONS.length) {
      setSelectedRegions([]);
    } else {
      setSelectedRegions(REGIONS.map((region) => region.value));
    }
  };

  return (
    <div className="flex flex-col gap-[10px]">
      <div>
        <div className="flex flex-col gap-[12px] sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-[24px] font-semibold text-gray-800">
              Sentiment Pulse Tool
            </h1>
            <p className="text-[14px] text-gray-500">
              Monitor public sentiment trends, regional analysis, and mobile
              survey responses.
            </p>
          </div>
          <div className="flex flex-wrap gap-[8px]">
            <ToolbarButton
              type="button"
              onClick={() =>
                exportSentimentPulseCsv({
                  activeTab,
                  timeRange,
                  customStartDate,
                  customEndDate,
                  selectedRegions,
                  regionalAnalysis: isRegionalAnalysisError ? undefined : regionalAnalysisData,
                  regionalRequestState: isRegionalAnalysisError ? "Request failed" : undefined,
                  showEmptyRegions,
                  surveys,
                  trends,
                  surveyFeedback,
                })
              }
              variant="brand"
              className="sm:w-auto"
              disabled={
                (activeTab === "regional-analysis" && (isRegionalAnalysisFetching || isRegionalAnalysisError || Boolean(filterError) || !regionalAnalysisData)) ||
                (activeTab === "sentiment-trends" && (!trends || isTrendsFetching || isTrendsError || Boolean(filterError))) ||
                (activeTab === "mobile-surveys" && mobileExportUnavailable)
              }
            >
              Export as CSV
            </ToolbarButton>
            <ToolbarButton
              type="button"
              onClick={showSentimentPulsePdfExportNotice}
              variant="brand"
              className="sm:w-auto"
            >
              Export as PDF
            </ToolbarButton>
          </div>
        </div>
      </div>

      {activeTab !== "regional-analysis" && <SurveySummaryCards
        summary={summary}
        isLoading={isSummaryLoading}
        isError={isSummaryError}
        sentimentReport={filterError ? undefined : trends}
        isSentimentLoading={!filterError && !trends && isTrendsFetching}
        isSentimentError={Boolean(filterError) || isTrendsError}
      />}

      <div className="bg-white rounded-[12px] border border-[#E5E5E5] p-[12px]">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-[8px] bg-[#F5F5F5] rounded-[10px] p-[6px]">
          {SENTIMENT_PULSE_TABS.map((tab) => (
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

      {activeTab === "sentiment-trends" && (
        <>
          <SentimentTrendsToolbar
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
            selectedRegions={selectedRegions}
            onRegionChange={handleRegionChange}
            onSelectAllRegions={handleSelectAllRegions}
            customStartDate={customStartDate}
            customEndDate={customEndDate}
            onCustomStartDateChange={setCustomStartDate}
            onCustomEndDateChange={setCustomEndDate}
            maxDate={getPhilippineDateInput()}
            surveys={surveys}
            surveyId={selectedSurveyId}
            onSurveyChange={setSelectedSurveyId}
            onRefresh={refetchTrends}
            isFetching={isTrendsFetching}
            isUninitialized={isTrendsUninitialized}
            filterError={filterError}
          />
          <SentimentTrends report={trends} surveys={surveys} isLoading={!trends && isTrendsFetching} isFetching={isTrendsFetching} isError={isTrendsError} filterError={filterError} onRefresh={refetchTrends} />
        </>
      )}

      {activeTab === "regional-analysis" && (
        <>
          <SentimentPulseFilters
            timeRange={timeRange}
            onTimeRangeChange={setTimeRange}
            selectedRegions={selectedRegions}
            onRegionChange={handleRegionChange}
            onSelectAllRegions={handleSelectAllRegions}
            customStartDate={customStartDate}
            customEndDate={customEndDate}
            onCustomStartDateChange={setCustomStartDate}
            onCustomEndDateChange={setCustomEndDate}
            maxDate={getPhilippineDateInput()}
            trailingAction={
              <ToolbarButton type="button" className="w-full justify-center sm:w-auto" onClick={() => refetchRegionalAnalysis()}
                disabled={Boolean(filterError) || isRegionalAnalysisUninitialized || isRegionalAnalysisFetching}>
                {isRegionalAnalysisFetching ? "Refreshing..." : "Refresh Results"}
              </ToolbarButton>
            }
          />
          <RegionalAnalysis
            selectedRegions={selectedRegions}
            regionalAnalysis={isRegionalAnalysisError ? undefined : regionalAnalysisData}
            isLoading={isRegionalAnalysisLoading || (!regionalAnalysisData && isRegionalAnalysisFetching)}
            isError={isRegionalAnalysisError}
            isFetching={isRegionalAnalysisFetching}
            filterError={filterError}
            showEmptyRegions={showEmptyRegions}
            onShowEmptyRegionsChange={setShowEmptyRegions}
          />
        </>
      )}

      {activeTab === "mobile-surveys" && (
        <div className="rounded-[12px] border border-[#E5E5E5] bg-white p-[20px]">
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-[18px] font-semibold text-gray-800">
                  Mobile Surveys
                </h2>
              </div>
              <div className="flex flex-wrap gap-[8px]">
                <ToolbarButton
                  type="button"
                  onClick={handleNewSurvey}
                  iconName="Plus"
                  variant="brand"
                  className="sm:w-auto"
                >
                  New Survey
                </ToolbarButton>
                <ToolbarButton
                  type="button"
                  onClick={handleScheduleButtonClick}
                  disabled={isSurveysLoading || isSurveysError}
                  iconName="Megaphone"
                  variant="brand"
                  className="sm:w-auto"
                >
                  {scheduleButtonLabel}
                </ToolbarButton>
              </div>
            </div>
            {scheduleButtonHelper && (
              <p
                className={`text-sm font-medium ${
                  isSurveysError ? "text-red-700" : "text-gray-500"
                }`}
              >
                {scheduleButtonHelper}
              </p>
            )}
            <MobileSurveys
              surveys={surveys}
              isLoading={isSurveysLoading}
              isError={isSurveysError}
              onEdit={handleEditSurvey}
              onFeedbackSnapshot={handleFeedbackSnapshot}
            />
          </div>
        </div>
      )}

      {isCreateModalOpen && (
        <MobileSurveyCreateModal
          draft={draft}
          draftError={draftError}
          onFieldChange={handleDraftFieldChange}
          onAddQuestion={handleAddQuestion}
          onQuestionChange={handleQuestionChange}
          onChoiceChange={handleChoiceChange}
          onAddChoice={handleAddChoice}
          onRemoveChoice={handleRemoveChoice}
          onRemoveQuestion={handleRemoveQuestion}
          onMoveQuestion={handleMoveQuestion}
          surveyId={editingSurvey?.id}
          onSubmitSurvey={editingSurvey ? handleUpdateSurvey : handleCreateSurvey}
          submitLabel={editingSurvey ? "Update Survey" : "Create Draft"}
          submitLoadingLabel={editingSurvey ? "Updating..." : "Creating..."}
          heading={
            editingSurvey ? "Edit Mobile Survey" : "Create New Mobile Survey"
          }
          mode={editingSurvey ? "edit" : "create"}
          onDelete={() => {
            setDeleteError("");
            setIsDeleteModalOpen(true);
          }}
          onDeleteDisabled={isUpdatingSurvey || isDeletingSurvey}
          isSubmitting={editingSurvey ? isUpdatingSurvey : isCreatingSurvey}
          onClose={handleCloseModal}
        />
      )}
      {pendingSurveySubmission && (
        <MobileSurveyReviewModal
          snapshot={pendingSurveySubmission}
          reviewError={reviewError}
          isSubmitting={
            pendingSurveySubmission.mode === "update"
              ? isUpdatingSurvey
              : isCreatingSurvey
          }
          onConfirm={handleConfirmSurvey}
          onBackToEdit={handleBackToEdit}
        />
      )}
      {isDeleteModalOpen && editingSurvey && (
        <ModalWithBody
          onConfirm={handleDeleteSurvey}
          onConfirmLabel="Delete"
          onCancel={() => {
            if (isDeletingSurvey) {
              return;
            }

            setDeleteError("");
            setIsDeleteModalOpen(false);
          }}
          onLoading={isDeletingSurvey}
          onLoadingLabel="Deleting..."
          heading="Delete Survey"
          color="destructive"
          additionalClasses="!z-[70]"
        >
          <div className="p-[20px]">
            <p className="text-[14px] text-gray-700">
              Are you sure you want to permanently delete{" "}
              <span className="font-semibold text-gray-900">
                {editingSurvey.title || "this survey"}
              </span>
              ? This action cannot be undone.
            </p>
            {deleteError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                {deleteError}
              </div>
            )}
          </div>
        </ModalWithBody>
      )}
      {isScheduleModalOpen && (
        <MobileSurveyScheduleModal
          scheduleItems={scheduleItems}
          scheduleError={scheduleError}
          isScheduling={isSchedulingSurvey}
          onSelectionChange={handleScheduleItemSelectedChange}
          onScheduledAtChange={handleScheduleItemDateChange}
          onConfirm={handleScheduleSurvey}
          onClose={handleCloseScheduleModal}
        />
      )}
    </div>
  );
}
