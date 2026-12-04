import { useEffect, useState } from "react";
import PropTypes from "prop-types";

import { formatPhDateTime } from "../../../utils/dateTimeHelpers";
import { getRequestErrorMessage } from "../../../utils/apiErrorHelpers";
import ModalWithBody from "../../../components/admin/ModalWithBody";
import {
  ALERT_AUTOMATION_INTERVALS,
  alertIntervalLabel,
  hasSavedAlertSettings,
} from "./alertAutomation";

const displayDate = (value) =>
  formatPhDateTime(value, {
    fallback: "No check planned yet",
  });

export default function AlertSettingsModal({ onClose, onSave, isSaving, settings, isLoading }) {
  const [form, setForm] = useState(() => ({ enabled: settings?.enabled ?? false, threshold: settings?.threshold == null ? "" : String(settings.threshold), intervalMinutes: settings?.intervalMinutes == null ? "" : String(settings.intervalMinutes) }));
  const [error, setError] = useState("");
  const hasSavedSettings = hasSavedAlertSettings(settings);

  useEffect(() => {
    if (hasSavedAlertSettings(settings)) setForm({
      enabled: settings.enabled,
      threshold: String(settings.threshold),
      intervalMinutes: String(settings.intervalMinutes),
    });
  }, [settings]);

  const submit = async () => {
    if (isLoading || !hasSavedSettings) return;
    const threshold = Number(form.threshold);
    if (!Number.isInteger(threshold) || threshold < 1) { setError("Enter a whole number greater than 0."); return; }
    try {
      await onSave({ enabled: form.enabled, threshold, intervalMinutes: Number(form.intervalMinutes) });
    } catch (requestError) {
      setError(getRequestErrorMessage(
        requestError,
        "Could not save alert settings. Please try again.",
      ));
    }
  };

  const inputClass = "h-[44px] w-full rounded-[8px] border border-[#E5E5E5] bg-white px-[12px] py-[10px] text-[14px] text-gray-800 focus:border-[#6A8EB5] focus:outline-none disabled:bg-[#F8F9FA]";

  return (
    <ModalWithBody onConfirm={submit} onConfirmDisabled={!hasSavedSettings} onConfirmLabel="Save settings" onCancel={onClose} onLoading={isSaving || isLoading} onLoadingLabel="Saving..." heading="Alert Settings" color="brand" additionalClasses="health-literacy-content-modal admin-brand-modal !top-[68px] !h-[calc(100vh-68px)] !pt-[20px]">
      <div className="flex max-h-[60vh] flex-col gap-[16px] overflow-y-auto p-[20px]">
        <div className="rounded-[8px] border border-[#E5E5E5] bg-[#F8F9FA] px-[12px] py-[10px] text-sm text-gray-600">
          <p><span className="font-medium text-gray-800">How alerts work: </span>Create an alert when a region has more processed reports than the limit below. These are not confirmed diagnoses.</p>
        </div>
        {error && <p role="alert" className="rounded-[8px] bg-[#FFF6F6] p-[10px] text-[13px] text-[#B42318]">{error}</p>}

        <fieldset aria-label="Alert settings" disabled={isLoading || isSaving || !hasSavedSettings} className="grid grid-cols-2 items-start gap-[16px]">
          <div className="col-span-2">
            <div className="flex items-center justify-between gap-[12px] rounded-[8px] border border-[#E5E5E5] p-[12px]">
              <span id="automatic-alerts-label" className="text-[14px] font-medium text-gray-800">Automatic alerts</span>
              <div className="ml-auto flex shrink-0 items-center gap-[8px]">
                <span aria-hidden="true" className="text-sm text-gray-600">{form.enabled ? "On" : "Off"}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.enabled}
                  aria-labelledby="automatic-alerts-label"
                  aria-describedby="automatic-alerts-help"
                  onClick={() => setForm((current) => ({ ...current, enabled: !current.enabled }))}
                  className="inline-flex h-[24px] w-[44px] items-center rounded-full p-[3px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#32418C] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ backgroundColor: form.enabled ? "#32418C" : "#98A2B3" }}
                >
                  <span aria-hidden="true" className="h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform" style={{ transform: form.enabled ? "translateX(20px)" : "translateX(0)" }} />
                </button>
              </div>
            </div>
            <p id="automatic-alerts-help" className="mt-[6px] text-xs text-gray-500">Turning alerts off stops new checks. Alerts already being prepared may still become available.</p>
          </div>

          <div className="min-w-0">
            <label htmlFor="alert-report-limit" className="mb-[8px] block text-[14px] font-medium text-gray-800">Report limit</label>
            <input id="alert-report-limit" aria-describedby="alert-report-limit-help" className={inputClass} type="number" min="1" step="1" value={form.threshold} onChange={(event) => setForm((current) => ({ ...current, threshold: event.target.value }))} />
            <p id="alert-report-limit-help" className="mt-[6px] text-[12px] text-gray-500">Enter 5 to allow an alert at 6 or more reports in a region.</p>
          </div>
          <div className="min-w-0">
            <label htmlFor="alert-time-period" className="mb-[8px] block text-[14px] font-medium text-gray-800">Time period</label>
            <select id="alert-time-period" aria-describedby="alert-time-period-help" className={inputClass} value={form.intervalMinutes} onChange={(event) => setForm((current) => ({ ...current, intervalMinutes: event.target.value }))}>
              <option value="" disabled>Unavailable</option>
              {ALERT_AUTOMATION_INTERVALS.map(({ minutes, label }) => <option key={minutes} value={minutes}>{label}</option>)}
            </select>
            <p id="alert-time-period-help" className="mt-[6px] text-[12px] leading-5 text-gray-500">
              {form.intervalMinutes ? `Count reports from the past ${alertIntervalLabel(form.intervalMinutes)}. This period also sets check intervals and repeat-alert waits.` : "Load saved settings to see the time period."}
            </p>
          </div>
        </fieldset>

        <div className="grid grid-cols-1 items-stretch gap-[16px] sm:grid-cols-2">
          <aside aria-labelledby="report-checks-heading" className="rounded-[8px] border border-[#047857] bg-[#ECFDF5] p-[12px] text-xs leading-5 text-[#047857]">
            <h3 id="report-checks-heading" className="mb-[6px] text-sm font-semibold">Report checks</h3>
            <ul className="list-disc space-y-[6px] pl-[16px]">
              <li>Only recent reports not already used in an alert count.</li>
              <li>Reports are checked after processing and at the selected interval.</li>
              <li>Repeat symptoms must wait before another alert. Changing the period updates existing waits.</li>
              <li>Save changes before using Check reports now.</li>
            </ul>
          </aside>
          <aside aria-labelledby="saved-alert-settings-heading" className="rounded-[8px] border border-[#E5E5E5] bg-[#F8F9FA] p-[12px] text-xs leading-5 text-gray-600">
            <h3 id="saved-alert-settings-heading" className="mb-[6px] text-sm font-semibold text-gray-800">Saved settings</h3>
            {hasSavedSettings ? <>
              <p>Automatic alerts: {settings.enabled ? "On" : "Off"}</p>
              <p>Report limit: {settings.threshold}</p>
              <p>Time period: {alertIntervalLabel(settings.intervalMinutes)}</p>
              <p>Last checked: {settings.lastSuccessfulEvaluation ? displayDate(settings.lastSuccessfulEvaluation) : "Not checked yet"}</p>
              <p>Next automatic check: {displayDate(settings.nextScheduledReconciliation)}</p>
              {settings.lastEvaluationError && <div className="mt-[6px] text-[#B42318]">Last check could not finish. <details><summary className="w-fit cursor-pointer">View technical details</summary><p>{settings.lastEvaluationError}</p></details></div>}
            </> : <p role="alert">Saved settings are unavailable. Close this window and retry loading settings.</p>}
          </aside>
        </div>
      </div>
    </ModalWithBody>
  );
}

AlertSettingsModal.propTypes = { onClose: PropTypes.func.isRequired, onSave: PropTypes.func.isRequired, isSaving: PropTypes.bool, settings: PropTypes.object, isLoading: PropTypes.bool };
AlertSettingsModal.defaultProps = { isSaving: false, settings: null, isLoading: false };
