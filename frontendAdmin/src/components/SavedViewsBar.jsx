import { useEffect, useRef, useState } from "react";
import { Bookmark, BookmarkPlus, Check, Pencil, Trash2, X } from "lucide-react";
import { formatSavedViewSummary } from "../utils/userSavedViews";

function SavedViewsBar({
  savedViews,
  activeViewId,
  onApplyView,
  onCreateView,
  onRenameView,
  onDeleteView,
}) {
  const [isCreating, setIsCreating] = useState(false);
  const [newViewName, setNewViewName] = useState("");
  const [createError, setCreateError] = useState(null);

  const [editingViewId, setEditingViewId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [renameError, setRenameError] = useState(null);

  const createInputRef = useRef(null);
  const renameInputRef = useRef(null);

  useEffect(() => {
    if (isCreating && createInputRef.current) {
      createInputRef.current.focus();
    }
  }, [isCreating]);

  useEffect(() => {
    if (editingViewId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingViewId]);

  const openCreateForm = () => {
    setEditingViewId(null);
    setRenameError(null);
    setNewViewName("");
    setCreateError(null);
    setIsCreating(true);
  };

  const closeCreateForm = () => {
    setIsCreating(false);
    setNewViewName("");
    setCreateError(null);
  };

  const handleCreateSubmit = (event) => {
    event.preventDefault();
    const result = onCreateView(newViewName);
    if (result?.error) {
      setCreateError(result.error);
      return;
    }
    closeCreateForm();
  };

  const startRenaming = (view) => {
    closeCreateForm();
    setEditingViewId(view.id);
    setEditingName(view.name);
    setRenameError(null);
  };

  const cancelRenaming = () => {
    setEditingViewId(null);
    setEditingName("");
    setRenameError(null);
  };

  const handleRenameSubmit = (event, viewId) => {
    event.preventDefault();
    const result = onRenameView(viewId, editingName);
    if (result?.error) {
      setRenameError(result.error);
      return;
    }
    cancelRenaming();
  };

  return (
    <section
      aria-label="Saved filter views"
      className="px-4 sm:px-8 py-3 border-b border-border bg-canvas-alt/20 flex flex-wrap items-center gap-2.5"
    >
      <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-muted mr-1">
        <Bookmark className="w-3.5 h-3.5 text-teal-500" aria-hidden="true" />
        <span>Saved Views</span>
      </div>

      {savedViews.length === 0 && !isCreating && (
        <span className="text-xs text-muted italic">No saved views yet.</span>
      )}

      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
        {savedViews.map((view) => {
          const isActive = view.id === activeViewId;
          const isEditing = view.id === editingViewId;
          const summary = formatSavedViewSummary(view.filters);

          if (isEditing) {
            return (
              <form
                key={view.id}
                onSubmit={(e) => handleRenameSubmit(e, view.id)}
                className="flex flex-wrap items-center gap-1.5 bg-card border border-teal-500 rounded-xl px-2 py-1 shadow-sm"
              >
                <label htmlFor={`rename-view-${view.id}`} className="sr-only">
                  Rename saved view {view.name}
                </label>
                <input
                  id={`rename-view-${view.id}`}
                  ref={renameInputRef}
                  type="text"
                  value={editingName}
                  maxLength={50}
                  onChange={(e) => {
                    setEditingName(e.target.value);
                    if (renameError) setRenameError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.preventDefault();
                      cancelRenaming();
                    }
                  }}
                  placeholder="View name..."
                  aria-invalid={Boolean(renameError)}
                  className="h-7 w-36 sm:w-44 px-2 rounded-lg bg-canvas border border-border text-xs font-medium text-main focus:border-teal-500 outline-none"
                />
                <button
                  type="submit"
                  aria-label={`Confirm rename for ${view.name}`}
                  className="h-7 px-2 rounded-lg bg-teal-500 text-white text-xs font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">Save</span>
                </button>
                <button
                  type="button"
                  onClick={cancelRenaming}
                  aria-label="Cancel rename"
                  className="h-7 w-7 rounded-lg border border-border text-muted hover:text-main hover:bg-canvas-alt transition-colors inline-flex items-center justify-center"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {renameError && (
                  <span role="alert" className="text-[11px] font-semibold text-red-500 px-1">
                    {renameError}
                  </span>
                )}
              </form>
            );
          }

          return (
            <div
              key={view.id}
              className={`inline-flex items-center rounded-xl border transition-all ${
                isActive
                  ? "border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400 shadow-xs"
                  : "border-border bg-card text-main hover:border-teal-500/40"
              }`}
            >
              <button
                type="button"
                onClick={() => onApplyView(view)}
                aria-pressed={isActive}
                title={summary}
                className="h-8 pl-3 pr-2 text-xs font-semibold rounded-l-xl hover:bg-canvas-alt/60 transition-colors flex items-center gap-1.5 max-w-[200px] truncate"
              >
                <span className="truncate">{view.name}</span>
              </button>

              <div className="flex items-center pr-1 border-l border-border/60">
                <button
                  type="button"
                  onClick={() => startRenaming(view)}
                  aria-label={`Rename view ${view.name}`}
                  title={`Rename ${view.name}`}
                  className="w-7 h-7 rounded-lg text-muted hover:text-main hover:bg-canvas-alt transition-colors inline-flex items-center justify-center"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteView(view.id)}
                  aria-label={`Delete view ${view.name}`}
                  title={`Delete ${view.name}`}
                  className="w-7 h-7 rounded-lg text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors inline-flex items-center justify-center"
                >
                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {isCreating ? (
        <form
          onSubmit={handleCreateSubmit}
          className="flex flex-wrap items-center gap-1.5 bg-card border border-teal-500 rounded-xl px-2 py-1 shadow-sm w-full sm:w-auto"
        >
          <label htmlFor="new-saved-view-name" className="sr-only">
            New saved view name
          </label>
          <input
            id="new-saved-view-name"
            ref={createInputRef}
            type="text"
            value={newViewName}
            maxLength={50}
            onChange={(e) => {
              setNewViewName(e.target.value);
              if (createError) setCreateError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                closeCreateForm();
              }
            }}
            placeholder="Name this view..."
            aria-invalid={Boolean(createError)}
            className="h-7 flex-1 sm:w-44 px-2 rounded-lg bg-canvas border border-border text-xs font-medium text-main focus:border-teal-500 outline-none"
          />
          <button
            type="submit"
            className="h-7 px-2.5 rounded-lg bg-teal-500 text-white text-xs font-bold hover:opacity-90 transition-opacity inline-flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={closeCreateForm}
            aria-label="Cancel saving view"
            className="h-7 w-7 rounded-lg border border-border text-muted hover:text-main hover:bg-canvas-alt transition-colors inline-flex items-center justify-center"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          {createError && (
            <span role="alert" className="text-[11px] font-semibold text-red-500 w-full sm:w-auto px-1">
              {createError}
            </span>
          )}
        </form>
      ) : (
        <button
          type="button"
          onClick={openCreateForm}
          className="h-8 px-3 rounded-xl border border-dashed border-teal-500/50 bg-teal-500/5 text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Save View</span>
        </button>
      )}
    </section>
  );
}

export default SavedViewsBar;
