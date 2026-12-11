import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import UsersPage from "../pages/UsersPage.jsx";
import { ToastProvider } from "../context/ToastContext.jsx";
import Toast from "../components/Toast.jsx";

const MOCK_USERS = [
  {
    id: 1,
    name: "Zara Learner",
    email: "zara@example.com",
    role: "user",
    status: "active",
    isBlocked: false,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: 2,
    name: "Amy Learner",
    email: "amy@example.com",
    role: "user",
    status: "on-hold",
    isBlocked: false,
    createdAt: "2026-01-03T00:00:00.000Z",
  },
];

const MOCK_ADMINS = [
  {
    id: 10,
    name: "Root Admin",
    email: "root@example.com",
    role: "superadmin",
    status: "active",
    createdAt: "2026-01-02T00:00:00.000Z",
  },
];

function mockApiFetch() {
  return vi.fn(async (url) => {
    if (String(url).startsWith("/api/admin/users")) {
      const parsed = new URL(url, "http://localhost");
      const status = parsed.searchParams.get("status") || "all";
      const search = (parsed.searchParams.get("search") || "").toLowerCase();

      const filtered = MOCK_USERS.filter((u) => {
        if (status !== "all" && u.status !== status) return false;
        if (
          search &&
          !u.name.toLowerCase().includes(search) &&
          !u.email.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      });

      return {
        ok: true,
        json: async () => ({
          data: filtered,
          totalPages: 1,
        }),
      };
    }

    if (String(url) === "/api/admin/admins") {
      return {
        ok: true,
        json: async () => ({
          data: MOCK_ADMINS,
        }),
      };
    }

    return {
      ok: false,
      status: 404,
      json: async () => ({ message: "Not found" }),
    };
  });
}

function renderUsersPage() {
  return render(
    <ToastProvider>
      <UsersPage />
      <Toast />
    </ToastProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    "user",
    JSON.stringify({ id: 99, name: "Test SuperAdmin", role: "superadmin" }),
  );
  localStorage.setItem("token", "test-token");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("UsersPage saved filter views", () => {
  it("allows saving, applying, renaming, and deleting a filter view with persistence", async () => {
    const fetchMock = mockApiFetch();
    globalThis.fetch = fetchMock;

    renderUsersPage();

    await waitFor(() => {
      expect(screen.getByText("Zara Learner")).toBeTruthy();
    });

    // Configure filters and sorting
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "on-hold" },
    });
    fireEvent.change(screen.getByLabelText("Sort accounts"), {
      target: { value: "name_asc" },
    });

    await waitFor(() => {
      expect(screen.getByText("Amy Learner")).toBeTruthy();
      expect(screen.queryByText("Zara Learner")).toBeNull();
    });

    // Save the view
    fireEvent.click(screen.getByRole("button", { name: /Save View/i }));
    const nameInput = screen.getByLabelText("New saved view name");
    fireEvent.change(nameInput, { target: { value: "Dismissed Users A-Z" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Dismissed Users A-Z" })).toBeTruthy();
    });

    // Verify scoped persistence in localStorage
    const stored = JSON.parse(localStorage.getItem("admin_users_saved_views:id:99"));
    expect(stored).toHaveLength(1);
    expect(stored[0].filters).toEqual({
      activeFilter: "user",
      statusFilter: "on-hold",
      search: "",
      sortBy: "name_asc",
    });

    // Reset filters manually
    fireEvent.click(screen.getByRole("button", { name: "Users" }));
    fireEvent.change(screen.getByLabelText("Filter by status"), {
      target: { value: "all" },
    });
    fireEvent.change(screen.getByLabelText("Sort accounts"), {
      target: { value: "newest" },
    });

    await waitFor(() => {
      expect(screen.getByText("Zara Learner")).toBeTruthy();
      expect(screen.getByText("Root Admin")).toBeTruthy();
    });

    // Reapply the saved view
    fireEvent.click(screen.getByRole("button", { name: "Dismissed Users A-Z" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Filter by status").value).toBe("on-hold");
      expect(screen.getByLabelText("Sort accounts").value).toBe("name_asc");
      expect(screen.getByText("Amy Learner")).toBeTruthy();
      expect(screen.queryByText("Root Admin")).toBeNull();
    });

    // Rename the saved view
    fireEvent.click(screen.getByRole("button", { name: "Rename view Dismissed Users A-Z" }));
    const renameInput = screen.getByLabelText("Rename saved view Dismissed Users A-Z");
    fireEvent.change(renameInput, { target: { value: "On-Hold Learners" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm rename for Dismissed Users A-Z" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "On-Hold Learners" })).toBeTruthy();
    });

    // Delete the saved view
    fireEvent.click(screen.getByRole("button", { name: "Delete view On-Hold Learners" }));

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "On-Hold Learners" })).toBeNull();
      expect(screen.getByText("No saved views yet.")).toBeTruthy();
    });

    const storedAfterDelete = JSON.parse(localStorage.getItem("admin_users_saved_views:id:99"));
    expect(storedAfterDelete).toEqual([]);
  });

  it("falls back safely on stale or unsupported saved view filters and never sends unsupported API params", async () => {
    localStorage.setItem(
      "admin_users_saved_views:id:99",
      JSON.stringify([
        {
          id: "stale-view",
          name: "Legacy View",
          filters: {
            activeFilter: "legacy_role",
            statusFilter: "archived",
            search: "zara",
            sortBy: "unknown_sort",
            unsupportedFlag: "1",
          },
        },
      ]),
    );

    const fetchMock = mockApiFetch();
    globalThis.fetch = fetchMock;

    renderUsersPage();

    const viewButton = await screen.findByRole("button", { name: "Legacy View" });
    fireEvent.click(viewButton);

    await waitFor(() => {
      expect(screen.getByLabelText("Search by name or email").value).toBe("zara");
      expect(screen.getByLabelText("Filter by status").value).toBe("all");
      expect(screen.getByLabelText("Sort accounts").value).toBe("newest");
      expect(screen.getByText("Zara Learner")).toBeTruthy();
    });

    const userApiCalls = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith("/api/admin/users"));

    for (const url of userApiCalls) {
      const params = new URL(url, "http://localhost").searchParams;
      expect(Array.from(params.keys()).sort()).toEqual(["limit", "page", "search", "status"]);
      expect(params.get("status")).toBe("all");
      expect(params.has("unsupportedFlag")).toBe(false);
    }
  });

  it("isolates saved views per signed-in admin", async () => {
    localStorage.setItem(
      "admin_users_saved_views:id:1",
      JSON.stringify([
        {
          id: "admin1-view",
          name: "Admin 1 Secret View",
          filters: { activeFilter: "admin", statusFilter: "all", search: "", sortBy: "newest" },
        },
      ]),
    );

    globalThis.fetch = mockApiFetch();
    renderUsersPage();

    await waitFor(() => {
      expect(screen.getByText("No saved views yet.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Admin 1 Secret View" })).toBeNull();
    });
  });
});
