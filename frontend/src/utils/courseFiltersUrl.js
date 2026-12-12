const VALID_TABS = new Set(["explore", "my-courses"]);
const VALID_PRICES = new Set(["free", "paid"]);

function parseListParam(rawValue, allowedSet = null, { lowercase = false } = {}) {
  if (!rawValue || typeof rawValue !== "string") return [];
  const seen = new Set();
  const result = [];

  for (const part of rawValue.split(",")) {
    const trimmed = lowercase ? part.trim().toLowerCase() : part.trim();
    if (!trimmed) continue;
    if (allowedSet && !allowedSet.has(trimmed)) continue;
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }

  return result;
}

/**
 * Parses and validates course discovery state from URLSearchParams.
 * Unknown or malformed values are dropped and fall back to safe defaults.
 */
export function parseCourseFilters(
  searchParams,
  { validCategories = null, validLevels = null } = {},
) {
  const params =
    searchParams instanceof URLSearchParams
      ? searchParams
      : new URLSearchParams(searchParams || "");

  const rawTab = (params.get("tab") || "").trim().toLowerCase();
  const activeTab = VALID_TABS.has(rawTab) ? rawTab : "explore";

  const searchQuery = (params.get("q") || "").trim();

  const categorySet = validCategories ? new Set(validCategories) : null;
  const levelSet = validLevels ? new Set(validLevels) : null;

  const filters = {
    category: parseListParam(params.get("category"), categorySet),
    level: parseListParam(params.get("level"), levelSet),
    price: parseListParam(params.get("price"), VALID_PRICES, { lowercase: true }),
  };

  return { activeTab, searchQuery, filters };
}

/**
 * Serializes course discovery state into URLSearchParams,
 * omitting empty or default values to keep URLs clean.
 */
export function serializeCourseFilters({
  activeTab = "explore",
  searchQuery = "",
  filters = {},
} = {}) {
  const params = new URLSearchParams();

  if (VALID_TABS.has(activeTab) && activeTab !== "explore") {
    params.set("tab", activeTab);
  }

  const trimmedQuery = String(searchQuery || "").trim();
  if (trimmedQuery) {
    params.set("q", trimmedQuery);
  }

  const category = parseListParam((filters.category || []).join(","));
  if (category.length > 0) {
    params.set("category", category.join(","));
  }

  const level = parseListParam((filters.level || []).join(","));
  if (level.length > 0) {
    params.set("level", level.join(","));
  }

  const price = parseListParam((filters.price || []).join(","), VALID_PRICES, { lowercase: true });
  if (price.length > 0) {
    params.set("price", price.join(","));
  }

  return params;
}
