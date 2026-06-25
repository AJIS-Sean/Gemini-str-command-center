import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckSquare, Info, Loader2, Save, X } from 'lucide-react';
import { DerivedTurnover, TurnoverChecklistKey, TurnoverChecklistPatch } from '../types';
import { calculateTurnoverStatus, TURNOVER_CHECKLIST_ITEMS } from '../turnoverUtils';

interface TurnoverReadinessModalProps {
  turnover: DerivedTurnover;
  canWriteTurnovers: boolean;
  writeScopeKnown: boolean;
  onSave: (payload: TurnoverChecklistPatch) => Promise<void>;
  onClose: () => void;
}

type ChecklistDraft = Record<TurnoverChecklistKey, boolean>;

function buildChecklistDraft(turnover: DerivedTurnover): ChecklistDraft {
  const matched = turnover.matchedTurnover;
  return TURNOVER_CHECKLIST_ITEMS.reduce((draft, item) => {
    draft[item.key] = matched?.[item.key] === true;
    return draft;
  }, {} as ChecklistDraft);
}

export default function TurnoverReadinessModal({
  turnover,
  canWriteTurnovers,
  writeScopeKnown,
  onSave,
  onClose
}: TurnoverReadinessModalProps) {
  const matched = turnover.matchedTurnover;
  const [checklistDraft, setChecklistDraft] = useState<ChecklistDraft>(() => buildChecklistDraft(turnover));
  const [issueFlagDraft, setIssueFlagDraft] = useState(matched?.issueFlag === true);
  const [notesDraft, setNotesDraft] = useState(matched?.notes || '');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setChecklistDraft(buildChecklistDraft(turnover));
    setIssueFlagDraft(matched?.issueFlag === true);
    setNotesDraft(matched?.notes || '');
    setSaveError(null);
    setIsSaving(false);
  }, [turnover, matched]);

  const completedChecklistItems = useMemo(
    () => TURNOVER_CHECKLIST_ITEMS.filter(item => checklistDraft[item.key] === true).length,
    [checklistDraft]
  );
  const totalChecklistItems = TURNOVER_CHECKLIST_ITEMS.length;
  const readinessPercent = Math.round((completedChecklistItems / totalChecklistItems) * 100);
  const remainingTasks = totalChecklistItems - completedChecklistItems;
  const statusLabel = calculateTurnoverStatus(completedChecklistItems, totalChecklistItems, issueFlagDraft);
  const isLinked = Boolean(matched?.turnoverId && matched.rowIndex);
  const canEdit = isLinked && canWriteTurnovers;

  const hasChecklistChanges = TURNOVER_CHECKLIST_ITEMS.some(item => checklistDraft[item.key] !== (matched?.[item.key] === true));
  const hasIssueFlagChange = issueFlagDraft !== (matched?.issueFlag === true);
  const hasNotesChange = notesDraft !== (matched?.notes || '');
  const isDirty = hasChecklistChanges || hasIssueFlagChange || hasNotesChange;

  const resetDraft = () => {
    setChecklistDraft(buildChecklistDraft(turnover));
    setIssueFlagDraft(matched?.issueFlag === true);
    setNotesDraft(matched?.notes || '');
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!matched?.turnoverId || !matched.rowIndex || !isDirty) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const checklist: TurnoverChecklistPatch['checklist'] = {};
      TURNOVER_CHECKLIST_ITEMS.forEach(item => {
        const originalValue = matched[item.key] === true;
        const nextValue = checklistDraft[item.key];
        if (originalValue !== nextValue) {
          checklist[item.key] = nextValue;
        }
      });

      await onSave({
        expectedTurnoverId: matched.turnoverId,
        expectedRowIndex: matched.rowIndex,
        expectedBookingId: matched.bookingId || turnover.booking.id,
        checklist,
        ...(hasIssueFlagChange ? { issueFlag: issueFlagDraft } : {}),
        ...(hasNotesChange ? { notes: notesDraft } : {})
      });
    } catch (error: any) {
      setSaveError(error.message || 'Could not save the turnover checklist.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div
        className="bg-white rounded-xl shadow-2xl border border-[#e8e4da] w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#1a1d2e] px-6 py-4 flex justify-between items-center text-white flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono bg-[#c8cbd4] text-[#333] font-extrabold px-2 py-0.5 rounded">
              {isLinked ? `${readinessPercent}%` : '—'}
            </span>
            <span className="text-sm font-bold tracking-tight uppercase truncate">Turnover / Readiness</span>
          </div>
          <button onClick={onClose} className="text-[#8a90a6] hover:text-white cursor-pointer p-1 transition-colors" title="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 flex-1 bg-[#fafaf8]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs md:col-span-2">
              <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block mb-2">Derived Block</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2">
                  <span className="text-[9px] text-[#8a90a6] font-bold uppercase block">Derived From</span>
                  <span className="font-bold text-[#1a1a2e] block mt-1">Checkout of {turnover.booking.guest}</span>
                </div>
                <div className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2">
                  <span className="text-[9px] text-[#8a90a6] font-bold uppercase block">Checkout Date</span>
                  <span className="font-mono font-bold text-[#1a1a2e] block mt-1">{turnover.turnoverStart}</span>
                </div>
                <div className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2">
                  <span className="text-[9px] text-[#8a90a6] font-bold uppercase block">Related Booking ID</span>
                  <span className="font-mono font-bold text-[#1a1a2e] block mt-1">{turnover.booking.id}</span>
                </div>
                <div className="bg-[#fafaf8] border border-[#f0eee6] rounded p-2">
                  <span className="text-[9px] text-[#8a90a6] font-bold uppercase block">Checklist Link</span>
                  <span className={`font-bold block mt-1 ${isLinked ? 'text-[#2d7e5c]' : 'text-[#b0b4c8] italic'}`}>
                    {isLinked ? matched?.turnoverId : 'No checklist linked'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
              <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block mb-2">Readiness Status</span>
              <div className="flex items-center justify-between bg-[#fafaf8] border border-[#f0eee6] rounded p-3">
                <div>
                  <div className="text-sm font-black text-[#1a1a2e]">
                    {isLinked ? statusLabel : 'No checklist linked'}
                  </div>
                  <div className="text-[10px] text-[#8a90a6] font-semibold mt-0.5">
                    {isLinked ? `${completedChecklistItems}/${totalChecklistItems} complete · ${remainingTasks} remaining` : '0/10 checklist items complete'}
                  </div>
                </div>
                <CheckSquare className="w-6 h-6 text-[#8a90a6]" />
              </div>
              {issueFlagDraft && (
                <div className="mt-3 flex items-start gap-2 bg-[#fff5f5] border border-[#ffc9c9] text-[#ff6b6b] rounded p-2 text-xs font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Issue Flag is present on the matched Turnovers row.</span>
                </div>
              )}
            </div>

            <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs">
              <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block mb-2">Turnover Notes</span>
              {canEdit ? (
                <textarea
                  value={notesDraft}
                  onChange={(event) => setNotesDraft(event.target.value)}
                  className="bg-[#fafaf8] border border-[#f0eee6] rounded p-3 text-xs text-[#1a1a2e] min-h-[80px] w-full resize-none outline-none focus:border-[#4263eb]"
                  placeholder="Not listed"
                />
              ) : (
                <div className="bg-[#fafaf8] border border-[#f0eee6] rounded p-3 text-xs text-[#1a1a2e] min-h-[80px]">
                  {matched?.notes || <span className="text-[#b0b4c8] italic">Not listed</span>}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#e8e4da] p-4 rounded-lg shadow-2xs md:col-span-2">
              <div className="flex items-center justify-between gap-3 mb-2">
                <span className="text-[10px] font-bold text-[#c47a3a] uppercase tracking-wider block">Checklist</span>
                {isLinked && canEdit && (
                  <label className="flex items-center gap-2 text-[10px] font-bold text-[#6f6f76] uppercase tracking-wider bg-[#fafaf8] border border-[#f0eee6] rounded px-2 py-1">
                    <input
                      type="checkbox"
                      checked={issueFlagDraft}
                      onChange={(event) => setIssueFlagDraft(event.target.checked)}
                      disabled={isSaving}
                      className="rounded w-3.5 h-3.5 border-gray-300"
                    />
                    Issue Flag
                  </label>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TURNOVER_CHECKLIST_ITEMS.map(item => {
                  const checked = checklistDraft[item.key] === true;
                  return (
                    <label key={String(item.key)} className={`flex items-center gap-2 text-xs text-[#1a1a2e] font-semibold py-1.5 px-2 bg-[#fafaf8] border border-[#f0eee6] rounded ${canEdit ? 'cursor-pointer' : ''}`}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) => {
                          const nextChecked = event.target.checked;
                          setChecklistDraft(current => {
                            if (item.key === 'finalReadyConfirmed' && nextChecked) {
                              return TURNOVER_CHECKLIST_ITEMS.reduce((nextDraft, checklistItem) => {
                                nextDraft[checklistItem.key] = true;
                                return nextDraft;
                              }, {} as ChecklistDraft);
                            }

                            return {
                              ...current,
                              [item.key]: nextChecked,
                              ...(item.key !== 'finalReadyConfirmed' && !nextChecked ? { finalReadyConfirmed: false } : {})
                            };
                          });
                        }}
                        readOnly={!canEdit}
                        disabled={!canEdit || isSaving}
                        className={`rounded w-3.5 h-3.5 border-gray-300 ${canEdit ? '' : 'cursor-not-allowed'}`}
                      />
                      <span className={checked ? 'line-through text-[#8a90a6] font-normal' : ''}>{item.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {!isLinked && (
              <div className="bg-[#f8f9ff] border border-[#e4e8f5] p-3 rounded-lg md:col-span-2 flex items-start gap-2 text-xs text-[#6070b0] font-semibold">
                <Info className="w-4 h-4 text-[#4263eb] shrink-0 mt-0.5" />
                <span>No linked turnover checklist exists in the Turnovers tab yet.</span>
              </div>
            )}

            {isLinked && !canWriteTurnovers && (
              <div className="bg-[#fff8e6] border border-[#f0d48a] p-3 rounded-lg md:col-span-2 flex items-start gap-2 text-xs text-[#7a5600] font-semibold">
                <Info className="w-4 h-4 text-[#c47a3a] shrink-0 mt-0.5" />
                <span>{writeScopeKnown ? 'Reconnect Google Sheets to enable turnover checklist updates.' : 'Checking Google Sheets write access...'}</span>
              </div>
            )}

            {saveError && (
              <div className="bg-[#fff5f5] border border-[#ffc9c9] p-3 rounded-lg md:col-span-2 flex items-start gap-2 text-xs text-[#ff6b6b] font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{saveError}</span>
              </div>
            )}

            <div className="bg-[#f8f9ff] border border-[#e4e8f5] p-3 rounded-lg md:col-span-2 flex items-start gap-2 text-xs text-[#6070b0] font-semibold">
              <Info className="w-4 h-4 text-[#4263eb] shrink-0 mt-0.5" />
              <span>{canEdit ? 'Checklist updates are written only to the linked Turnovers row.' : 'Derived turnover blocks remain visual-only.'}</span>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#f1efe8] border-t border-[#e8e4da] flex justify-end gap-2 flex-shrink-0">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={resetDraft}
                disabled={!isDirty || isSaving}
                className="px-4 py-2 border border-gray-300 text-xs text-[#555] font-bold bg-white hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!isDirty || isSaving}
                className="px-5 py-2 bg-[#4263eb] hover:bg-[#3b5bdb] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg cursor-pointer flex items-center gap-1.5"
              >
                {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 border border-gray-300 text-xs text-[#555] font-bold bg-white hover:bg-gray-100 rounded-lg cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
