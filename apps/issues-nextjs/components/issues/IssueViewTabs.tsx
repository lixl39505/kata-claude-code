'use client';

/**
 * Issue view toolbar: preset view tabs, personal saved-view chips, and the
 * save-current-filters form. Mode changes are applied by the parent through
 * query rewriting. Deleting a saved view goes through the shared
 * ConfirmDialog; failures are surfaced, never silent.
 */

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  createSavedView,
  deleteSavedView,
} from '@/lib/api/issues';
import type { PresetViewKey, SavedViewFilters, SavedViewWithFilters } from '@/lib/api/issues';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useFeedback } from '@/components/ui/feedback';
import { FormError, FormField } from '@/components/ui/form';
import { friendlyApiError } from '@/lib/ui/errors';

const PRESET_TABS: Array<{ value: '' | PresetViewKey; label: string }> = [
  { value: '', label: 'All issues' },
  { value: 'MY_ISSUES', label: 'My Issues' },
  { value: 'OPEN_ISSUES', label: 'Open Issues' },
  { value: 'CLOSED_ISSUES', label: 'Closed Issues' },
];

const SAVE_ERROR = 'Failed to save the view. Please try again.';
const DELETE_ERROR = 'Failed to delete the view. Please try again.';

export function IssueViewTabs({
  presetKey,
  savedViewId,
  savedViews,
  savedViewsLoaded,
  canSave,
  currentFilters,
  onReloadSavedViews,
  onSelectPreset,
  onSelectSavedView,
}: {
  presetKey: PresetViewKey | null;
  savedViewId: string | null;
  savedViews: SavedViewWithFilters[];
  /** Distinguishes "not fetched yet" from "fetched and empty" for the empty hint */
  savedViewsLoaded: boolean;
  /** Saving only makes sense in filter mode with at least one filter set */
  canSave: boolean;
  currentFilters: SavedViewFilters;
  onReloadSavedViews: () => Promise<void> | void;
  onSelectPreset: (key: PresetViewKey | null) => void;
  onSelectSavedView: (id: string | null) => void;
}) {
  const { showToast } = useFeedback();
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SavedViewWithFilters | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    // Collapse the form when leaving filter mode
    if (presetKey || savedViewId) {
      setShowSaveForm(false);
      setSaveError(null);
    }
  }, [presetKey, savedViewId]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const trimmed = name.trim();
    if (!trimmed) {
      setSaveError('Please enter a view name.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      await createSavedView({ name: trimmed, filters: currentFilters });
      setName('');
      setShowSaveForm(false);
      showToast('View saved.');
      await onReloadSavedViews();
    } catch (error) {
      setSaveError(
        friendlyApiError(error, SAVE_ERROR, {
          VALIDATION_ERROR: 'A view with this name already exists.',
        })
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirmed() {
    const view = pendingDelete;
    if (!view || deletingId) return;

    setDeletingId(view.id);
    setDeleteError(null);
    try {
      await deleteSavedView(view.id);
      if (savedViewId === view.id) {
        onSelectSavedView(null);
      }
      setPendingDelete(null);
      showToast('View deleted.');
      await onReloadSavedViews();
    } catch (error) {
      // Keep the dialog open with the failure — never imply success.
      setDeleteError(friendlyApiError(error, DELETE_ERROR));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="mb-4 space-y-3" data-testid="issue-view-tabs">
      <div className="flex flex-wrap items-center gap-2">
        {PRESET_TABS.map((tab) => {
          const active = tab.value === '' ? !presetKey && !savedViewId : presetKey === tab.value;
          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => onSelectPreset(tab.value || null)}
              aria-current={active ? 'page' : undefined}
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                active
                  ? 'bg-gray-900 text-white'
                  : 'border border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
              data-testid={`preset-tab-${tab.value || 'ALL'}`}
            >
              {tab.label}
            </button>
          );
        })}

        {savedViews.length > 0 && <span className="mx-1 text-gray-300">|</span>}

        {savedViewsLoaded && savedViews.length === 0 && (
          <span className="text-xs text-gray-400" data-testid="no-saved-views">
            No saved views
          </span>
        )}

        {savedViews.map((view) => {
          const active = savedViewId === view.id;
          return (
            <span
              key={view.id}
              className={`flex items-center gap-1 rounded-md pl-3 text-sm ${
                active ? 'bg-blue-50 ring-1 ring-blue-300' : 'bg-gray-100'
              }`}
              data-testid={`saved-view-chip-${view.id}`}
            >
              <button
                type="button"
                onClick={() => onSelectSavedView(view.id)}
                className={`max-w-48 truncate py-1.5 pr-1 font-medium ${
                  active ? 'text-blue-700' : 'text-gray-700 hover:text-gray-900'
                }`}
              >
                {view.name}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setPendingDelete(view);
                }}
                disabled={deletingId === view.id}
                aria-label={`Delete saved view ${view.name}`}
                className="px-2 py-1.5 text-gray-400 hover:text-red-600 disabled:opacity-50"
                data-testid={`delete-saved-view-${view.id}`}
              >
                ×
              </button>
            </span>
          );
        })}

        {canSave && !showSaveForm && (
          <button
            type="button"
            onClick={() => setShowSaveForm(true)}
            className="ml-auto text-sm font-medium text-gray-600 underline-offset-2 hover:text-gray-900 hover:underline"
            data-testid="save-view-toggle"
          >
            Save current view
          </button>
        )}
      </div>

      {canSave && showSaveForm && (
        <form
          onSubmit={handleSave}
          className="flex flex-wrap items-center gap-2 rounded-md border border-gray-200 bg-white p-3"
          data-testid="save-view-form"
        >
          <FormField
            id="saved-view-name"
            label="View name"
            required
            hideLabel
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="View name"
            disabled={saving}
            className="w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:border-gray-500 focus:outline-none aria-[invalid=true]:border-red-500 sm:w-56"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
            data-testid="submit-save-view"
          >
            {saving ? 'Saving…' : 'Save view'}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowSaveForm(false);
              setSaveError(null);
            }}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <div className="w-full">
            <FormError error={saveError} testId="save-view-error" />
          </div>
        </form>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this saved view?"
        description={
          pendingDelete ? (
            <>
              <span className="font-medium">{pendingDelete.name}</span> will be removed
              from your personal views.
            </>
          ) : undefined
        }
        confirmLabel="Delete"
        danger
        busy={deletingId !== null}
        error={deleteError}
        onConfirm={() => {
          void handleDeleteConfirmed();
        }}
        onCancel={() => {
          if (deletingId !== null) return;
          setPendingDelete(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}
