export const DEFAULT_USER_FILTERS = Object.freeze({
  activeFilter: null,
  statusFilter: "all",
  search: "",
  sortBy: "newest",
});

export const USER_ACCOUNT_TYPE_OPTIONS = Object.freeze([null, "admin", "user"]);
export const USER_STATUS_FILTER_OPTIONS = Object.freeze(["all", "active", "on-hold"]);
export const USER_SORT_OPTIONS = Object.freeze([
  { value: "newest", label: "Newest First" },
  { value: "oldest", label: "Oldest First" },
  { value: "name_asc", label: "Name (A–Z)" },
  { value: "name_desc", label: "Name (Z–A)" },
]);

const SUPPORTED_FILTER_KEYS = new Set(["activeFilter", "statusFilter", "search", "sortBy"]);
const SUPPORTED_ACCOUNT_TYPES = new Set(USER_ACCOUNT_TYPE_OPTIONS);
const SUPPORTED_STATUS_FILTERS = new Set(USER_STATUS_FILTER_OPTIONS);
const SUPPORTED_SORT_VALUES = new Set(USER_SORT_OPTIONS.map((option) => option.value));
const STORAGE_KEY_PREFIX = "admin_users_saved_views";
const MAX_VIEW_NAME_LENGTH = 50;
const MAX_SEARCH_LENGTH = 200;

/**
 * Safely parse the signed-in admin object from localStorage and derive a stable scope key.
 */
export function getCurrentAdminScope(storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage) return "anonymous";

  try {
    const rawUser = storage.getItem("user");
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed && typeof parsed === "object") {
        if (parsed.id !== undefined && parsed.id !== null && String(parsed.id).trim() !== "") {
          return `id:${String(parsed.id).trim()}`;
        }
        if (typeof parsed.email === "string" && parsed.email.trim() !== "") {
          return `email:${parsed.email.trim().toLowerCase()}`;
        }
        if (typeof parsed.name === "string" && parsed.name.trim() !== "") {
          return `name:${parsed.name.trim().toLowerCase()}`;
        }
      }
    }
  } catch {
    // Ignore malformed user JSON and fall back to token/anonymous scope
  }

  try {
    const token = storage.getItem("token");
    if (typeof token === "string" && token.split(".").length === 3) {
      const payloadBase64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
      const decoded = JSON.parse(atob(payloadBase64));
      if (decoded && typeof decoded === "object") {
        if (decoded.id !== undefined && decoded.id !== null && String(decoded.id).trim() !== "") {
          return `id:${String(decoded.id).trim()}`;
        }
        if (typeof decoded.email === "string" && decoded.email.trim() !== "") {
          return `email:${decoded.email.trim().toLowerCase()}`;
        }
      }
    }
  } catch {
    // Ignore malformed token
  }

  return "anonymous";
}

export function getSavedViewsStorageKey(scope) {
  const safeScope = typeof scope === "string" && scope.trim() ? scope.trim() : "anonymous";
  return `${STORAGE_KEY_PREFIX}:${safeScope}`;
}

/**
 * Validate and normalize saved filter/sort settings, falling back safely for stale or unsupported values.
 */
export function sanitizeUserFilters(rawFilters) {
  if (!rawFilters || typeof rawFilters !== "object" || Array.isArray(rawFilters)) {
    return {
      filters: { ...DEFAULT_USER_FILTERS },
      hadInvalidFields: rawFilters !== undefined && rawFilters !== null,
    };
  }

  let hadInvalidFields = false;

  for (const key of Object.keys(rawFilters)) {
    if (!SUPPORTED_FILTER_KEYS.has(key)) {
      hadInvalidFields = true;
    }
  }

  let activeFilter = DEFAULT_USER_FILTERS.activeFilter;
  if (rawFilters.activeFilter === undefined || rawFilters.activeFilter === null || rawFilters.activeFilter === "") {
    activeFilter = null;
  } else if (SUPPORTED_ACCOUNT_TYPES.has(rawFilters.activeFilter)) {
    activeFilter = rawFilters.activeFilter;
  } else {
    hadInvalidFields = true;
  }

  let statusFilter = DEFAULT_USER_FILTERS.statusFilter;
  if (rawFilters.statusFilter === undefined) {
    statusFilter = DEFAULT_USER_FILTERS.statusFilter;
  } else if (SUPPORTED_STATUS_FILTERS.has(rawFilters.statusFilter)) {
    statusFilter = rawFilters.statusFilter;
  } else {
    hadInvalidFields = true;
  }

  let search = DEFAULT_USER_FILTERS.search;
  if (rawFilters.search === undefined || rawFilters.search === null) {
    search = "";
  } else if (typeof rawFilters.search === "string") {
    search = rawFilters.search.slice(0, MAX_SEARCH_LENGTH);
  } else {
    hadInvalidFields = true;
  }

  let sortBy = DEFAULT_USER_FILTERS.sortBy;
  if (rawFilters.sortBy === undefined) {
    sortBy = DEFAULT_USER_FILTERS.sortBy;
  } else if (SUPPORTED_SORT_VALUES.has(rawFilters.sortBy)) {
    sortBy = rawFilters.sortBy;
  } else {
    hadInvalidFields = true;
  }

  return {
    filters: {
      activeFilter,
      statusFilter,
      search,
      sortBy,
    },
    hadInvalidFields,
  };
}

export function normalizeViewName(name) {
  if (typeof name !== "string") return "";
  return name.trim().replace(/\s+/g, " ").slice(0, MAX_VIEW_NAME_LENGTH);
}

export function areFiltersEqual(a, b) {
  const normA = sanitizeUserFilters(a).filters;
  const normB = sanitizeUserFilters(b).filters;

  return (
    normA.activeFilter === normB.activeFilter &&
    normA.statusFilter === normB.statusFilter &&
    normA.search === normB.search &&
    normA.sortBy === normB.sortBy
  );
}

export function hasCustomUserFilters(filters) {
  return !areFiltersEqual(filters, DEFAULT_USER_FILTERS);
}

function generateViewId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `view-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Load and sanitize saved views for the given admin scope.
 */
export function loadSavedViews(
  scope,
  storage = typeof window !== "undefined" ? window.localStorage : null,
) {
  if (!storage) return [];

  const key = getSavedViewsStorageKey(scope);
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seenIds = new Set();
    const sanitizedViews = [];

    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;

      const id = typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : null;
      const name = normalizeViewName(entry.name);
      if (!id || !name || seenIds.has(id)) continue;

      seenIds.add(id);
      const { filters, hadInvalidFields } = sanitizeUserFilters(entry.filters);

      sanitizedViews.push({
        id,
        name,
        filters,
        hadInvalidFields,
        createdAt: typeof entry.createdAt === "string" ? entry.createdAt : new Date(0).toISOString(),
        updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : new Date(0).toISOString(),
      });
    }

    return sanitizedViews;
  } catch {
    return [];
  }
}

/**
 * Persist sanitized saved views to browser storage for the given admin scope.
 */
export function persistSavedViews(
  scope,
  views,
  storage = typeof window !== "undefined" ? window.localStorage : null,
) {
  if (!storage) return false;

  const key = getSavedViewsStorageKey(scope);
  const payload = (Array.isArray(views) ? views : []).map((view) => ({
    id: view.id,
    name: normalizeViewName(view.name),
    filters: sanitizeUserFilters(view.filters).filters,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
  }));

  try {
    storage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function createSavedView(existingViews, { name, filters }) {
  const normalizedName = normalizeViewName(name);
  if (!normalizedName) {
    return { error: "Please enter a view name." };
  }

  const duplicate = existingViews.some(
    (view) => view.name.toLowerCase() === normalizedName.toLowerCase(),
  );
  if (duplicate) {
    return { error: "A saved view with this name already exists." };
  }

  const now = new Date().toISOString();
  const newView = {
    id: generateViewId(),
    name: normalizedName,
    filters: sanitizeUserFilters(filters).filters,
    hadInvalidFields: false,
    createdAt: now,
    updatedAt: now,
  };

  return {
    view: newView,
    views: [newView, ...existingViews],
    error: null,
  };
}

export function renameSavedView(existingViews, viewId, newName) {
  const normalizedName = normalizeViewName(newName);
  if (!normalizedName) {
    return { error: "Please enter a view name." };
  }

  const target = existingViews.find((view) => view.id === viewId);
  if (!target) {
    return { error: "Saved view not found." };
  }

  const duplicate = existingViews.some(
    (view) => view.id !== viewId && view.name.toLowerCase() === normalizedName.toLowerCase(),
  );
  if (duplicate) {
    return { error: "A saved view with this name already exists." };
  }

  const now = new Date().toISOString();
  const views = existingViews.map((view) =>
    view.id === viewId
      ? {
          ...view,
          name: normalizedName,
          updatedAt: now,
        }
      : view,
  );

  return {
    view: views.find((view) => view.id === viewId),
    views,
    error: null,
  };
}

export function removeSavedView(existingViews, viewId) {
  return existingViews.filter((view) => view.id !== viewId);
}

/**
 * Sort merged user/admin accounts on the client using supported sort keys.
 */
export function sortAccountsList(accounts, sortBy = DEFAULT_USER_FILTERS.sortBy) {
  const list = Array.isArray(accounts) ? [...accounts] : [];
  const safeSort = SUPPORTED_SORT_VALUES.has(sortBy) ? sortBy : DEFAULT_USER_FILTERS.sortBy;

  list.sort((a, b) => {
    if (safeSort === "oldest") {
      return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
    }
    if (safeSort === "name_asc") {
      return String(a.name || "").localeCompare(String(b.name || ""), undefined, {
        sensitivity: "base",
      });
    }
    if (safeSort === "name_desc") {
      return String(b.name || "").localeCompare(String(a.name || ""), undefined, {
        sensitivity: "base",
      });
    }
    return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
  });

  return list;
}

/**
 * Build a concise, human-readable summary of a saved view's filter settings.
 */
export function formatSavedViewSummary(rawFilters) {
  const { filters } = sanitizeUserFilters(rawFilters);
  const parts = [];

  if (filters.activeFilter === "admin") parts.push("Admins");
  else if (filters.activeFilter === "user") parts.push("Users");
  else parts.push("All types");

  if (filters.statusFilter === "active") parts.push("Active");
  else if (filters.statusFilter === "on-hold") parts.push("Dismissed");

  if (filters.search.trim()) parts.push(`"${filters.search.trim()}"`);

  if (filters.sortBy !== DEFAULT_USER_FILTERS.sortBy) {
    const sortOption = USER_SORT_OPTIONS.find((opt) => opt.value === filters.sortBy);
    if (sortOption) parts.push(sortOption.label);
  }

  return parts.join(" · ");
}
