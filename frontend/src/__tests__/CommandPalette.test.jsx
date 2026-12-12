import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import CommandPalette from "../components/command/CommandPalette";
import { apiFetch } from "../lib/api";

const { mockNavigate } = vi.hoisted(() => ({
  mockNavigate: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key) =>
      ({
        "nav.dashboard": "Dashboard",
        "nav.courses": "Courses",
      })[key] || key,
  }),
}));

vi.mock("../lib/api", () => ({
  apiFetch: vi.fn(),
  default: "",
}));

const navigationItems = [
  { id: "dashboard", path: "/dashboard" },
  { id: "courses", path: "/courses" },
];

const renderPalette = (onClose = vi.fn()) => {
  render(<CommandPalette open onClose={onClose} />);
  return onClose;
};

beforeEach(() => {
  localStorage.setItem("token", "test-token");
  apiFetch.mockResolvedValue({
    ok: true,
    json: async () => navigationItems,
  });
  mockNavigate.mockClear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

describe("CommandPalette", () => {
  it("filters navigation items by search text", async () => {
    renderPalette();

    await screen.findByRole("option", { name: "Dashboard" });

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "course" },
    });

    expect(screen.getByRole("option", { name: "Courses" })).toBeDefined();
    expect(screen.queryByRole("option", { name: "Dashboard" })).toBeNull();
  });

  it("navigates to the selected item using keyboard", async () => {
    const onClose = renderPalette();

    await screen.findByRole("option", { name: "Dashboard" });

    const input = screen.getByRole("combobox");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(mockNavigate).toHaveBeenCalledWith("/courses");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes the palette when Escape is pressed", async () => {
    const onClose = renderPalette();

    await screen.findByRole("option", { name: "Dashboard" });

    fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "Escape",
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
