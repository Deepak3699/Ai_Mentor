import { afterEach, describe, expect, it } from "vitest";
import {
  areFiltersEqual,
  createSavedView,
  DEFAULT_USER_FILTERS,
  getCurrentAdminScope,
  loadSavedViews,
  persistSavedViews,
  removeSavedView,
  renameSavedView,
  sanitizeUserFilters,
  sortAccountsList,
} from "../utils/userSavedViews.js";

afterEach(() => {
  localStorage.clear();
});

describe("userSavedViews utility", () => {
  it("scopes saved views to the signed-in admin", () => {
    localStorage.setItem("user", JSON.stringify({ id: 42, email: "admin@example.com" }));
    expect(getCurrentAdminScope()).toBe("id:42");

    localStorage.setItem("user", JSON.stringify({ email: "Ops@Example.com" }));
    expect(getCurrentAdminScope()).toBe("email:ops@example.com");

    localStorage.setItem("user", "{bad-json");
    expect(getCurrentAdminScope()).toBe("anonymous");

    const viewsForAdminA = [
      {
        id: "v1",
        name: "Active Users",
        filters: { activeFilter: "user", statusFilter: "active", search: "", sortBy: "newest" },
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ];

    persistSavedViews("id:1", viewsForAdminA);
    expect(loadSavedViews("id:1")).toHaveLength(1);
    expect(loadSavedViews("id:2")).toEqual([]);
  });

  it("sanitizes stale or unsupported filter and sort fields safely", () => {
    const { filters, hadInvalidFields } = sanitizeUserFilters({
      activeFilter: "super-vip",
      statusFilter: "banned",
      search: 12345,
      sortBy: "random_col",
      unsupportedApiParam: "drop-me",
    });

    expect(hadInvalidFields).toBe(true);
    expect(filters).toEqual(DEFAULT_USER_FILTERS);

    const validResult = sanitizeUserFilters({
      activeFilter: "admin",
      statusFilter: "on-hold",
      search: "alice",
      sortBy: "name_asc",
    });

    expect(validResult.hadInvalidFields).toBe(false);
    expect(validResult.filters).toEqual({
      activeFilter: "admin",
      statusFilter: "on-hold",
      search: "alice",
      sortBy: "name_asc",
    });
  });

  it("strips unsupported fields and malformed entries when loading from storage", () => {
    localStorage.setItem(
      "admin_users_saved_views:id:7",
      JSON.stringify([
        null,
        { id: "missing-name", filters: {} },
        {
          id: "valid-1",
          name: "  Dismissed   Users ",
          filters: {
            activeFilter: "user",
            statusFilter: "on-hold",
            search: "bob",
            sortBy: "invalid-sort",
            extraParam: true,
          },
        },
        {
          id: "valid-1",
          name: "Duplicate ID should be skipped",
          filters: {},
        },
      ]),
    );

    const loaded = loadSavedViews("id:7");
    expect(loaded).toHaveLength(1);
    expect(loaded[0].name).toBe("Dismissed Users");
    expect(loaded[0].hadInvalidFields).toBe(true);
    expect(loaded[0].filters).toEqual({
      activeFilter: "user",
      statusFilter: "on-hold",
      search: "bob",
      sortBy: "newest",
    });
  });

  it("supports creating, renaming, deleting, and comparing views", () => {
    const created = createSavedView([], {
      name: "Active Admins",
      filters: { activeFilter: "admin", statusFilter: "active", search: "", sortBy: "name_asc" },
    });
    expect(created.error).toBeNull();
    expect(created.views).toHaveLength(1);

    const duplicateCreate = createSavedView(created.views, {
      name: "active admins",
      filters: DEFAULT_USER_FILTERS,
    });
    expect(duplicateCreate.error).toBeTruthy();

    const renamed = renameSavedView(created.views, created.view.id, "All Admins A-Z");
    expect(renamed.error).toBeNull();
    expect(renamed.view.name).toBe("All Admins A-Z");

    expect(
      areFiltersEqual(renamed.view.filters, {
        activeFilter: "admin",
        statusFilter: "active",
        search: "",
        sortBy: "name_asc",
      }),
    ).toBe(true);

    const afterDelete = removeSavedView(renamed.views, created.view.id);
    expect(afterDelete).toEqual([]);
  });

  it("sorts accounts accurately by supported sort keys", () => {
    const sample = [
      { id: "1", name: "Charlie", createdAt: "2026-01-02T00:00:00Z" },
      { id: "2", name: "Alice", createdAt: "2026-01-03T00:00:00Z" },
      { id: "3", name: "Bob", createdAt: "2026-01-01T00:00:00Z" },
    ];

    expect(sortAccountsList(sample, "newest").map((a) => a.name)).toEqual([
      "Alice",
      "Charlie",
      "Bob",
    ]);
    expect(sortAccountsList(sample, "oldest").map((a) => a.name)).toEqual([
      "Bob",
      "Charlie",
      "Alice",
    ]);
    expect(sortAccountsList(sample, "name_asc").map((a) => a.name)).toEqual([
      "Alice",
      "Bob",
      "Charlie",
    ]);
    expect(sortAccountsList(sample, "name_desc").map((a) => a.name)).toEqual([
      "Charlie",
      "Bob",
      "Alice",
    ]);
  });
});
