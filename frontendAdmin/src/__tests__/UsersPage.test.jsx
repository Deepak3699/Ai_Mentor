import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import UsersPage from "../pages/UsersPage.jsx";

const mocks = vi.hoisted(() => ({
  callApi: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock("../utils/api", () => ({
  callApi: mocks.callApi,
}));

vi.mock("../context/ToastContext", () => ({
  useToast: () => ({ showToast: mocks.showToast }),
}));

vi.mock("../components/AddAdminModal", () => ({
  default: () => null,
}));

const user = {
  id: 1,
  name: "Test User",
  email: "test@example.com",
  role: "user",
  status: "active",
};

const getUsers = () => ({ data: [user], totalPages: 1 });
const getAdmins = () => ({ data: [] });

beforeEach(() => {
  localStorage.setItem("user", JSON.stringify({ id: 99, role: "superadmin" }));

  mocks.callApi.mockImplementation((url) => {
    if (url.startsWith("/admin/users?")) return Promise.resolve(getUsers());
    if (url === "/admin/admins") return Promise.resolve(getAdmins());
    return Promise.resolve({});
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

async function openDismissAction() {
  await screen.findByText("Test User");
  fireEvent.click(screen.getByRole("button", { name: "Actions for Test User" }));
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
}

describe("UsersPage reversible status actions", () => {
  it("updates status and provides an Undo action", async () => {
    render(<UsersPage />);
    await openDismissAction();

    await waitFor(() => {
      expect(mocks.callApi).toHaveBeenCalledWith(
        "/admin/users/1/status",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ status: "on-hold" }),
        }),
      );
    });

    await waitFor(() => {
      expect(mocks.showToast).toHaveBeenCalledWith(
        "Account status updated to on-hold",
        "success",
        expect.objectContaining({
          action: expect.objectContaining({ label: "Undo" }),
        }),
      );
    });

    const options = mocks.showToast.mock.calls.find((call) => call[2]?.action?.label === "Undo")[2];

    await options.action.onClick();

    expect(mocks.callApi).toHaveBeenCalledWith(
      "/admin/users/1/status",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ status: "active" }),
      }),
    );
  });

  it("shows an error when the status update fails", async () => {
    mocks.callApi.mockImplementation((url, options = {}) => {
      if (url.startsWith("/admin/users?")) return Promise.resolve(getUsers());
      if (url === "/admin/admins") return Promise.resolve(getAdmins());
      if (options.method === "PATCH") {
        return Promise.reject(new Error("Request failed"));
      }
      return Promise.resolve({});
    });

    render(<UsersPage />);
    await openDismissAction();

    await waitFor(() => {
      expect(mocks.showToast).toHaveBeenCalledWith(
        "Failed to update status: Request failed",
        "error",
      );
    });
  });

  it("prevents duplicate status requests while one is pending", async () => {
    let resolveRequest;

    mocks.callApi.mockImplementation((url, options = {}) => {
      if (url.startsWith("/admin/users?")) return Promise.resolve(getUsers());
      if (url === "/admin/admins") return Promise.resolve(getAdmins());

      if (options.method === "PATCH") {
        return new Promise((resolve) => {
          resolveRequest = resolve;
        });
      }

      return Promise.resolve({});
    });

    render(<UsersPage />);
    await openDismissAction();

    await waitFor(() => {
      expect(resolveRequest).toBeDefined();
    });

    fireEvent.click(screen.getByRole("button", { name: "Actions for Test User" }));
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(
      mocks.callApi.mock.calls.filter(([, options]) => options?.method === "PATCH"),
    ).toHaveLength(1);

    resolveRequest({});
  });
});
