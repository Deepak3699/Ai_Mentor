import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ThemeProvider, useTheme } from "../context/ThemeContext";

const TestComponent = () => {
  const { accessibilitySettings, setAccessibilitySettings } = useTheme();

  return (
    <div>
      <span data-testid="preferences">{JSON.stringify(accessibilitySettings)}</span>

      <button
        onClick={() =>
          setAccessibilitySettings((prev) => ({
            ...prev,
            reducedMotion: true,
          }))
        }
      >
        Enable reduced motion
      </button>

      <button
        onClick={() =>
          setAccessibilitySettings({
            reducedMotion: false,
            textScale: "normal",
            highContrast: false,
          })
        }
      >
        Reset
      </button>
    </div>
  );
};

describe("Accessibility Preferences", () => {
  window.matchMedia = vi.fn((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));

  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-reduced-motion");
    document.documentElement.removeAttribute("data-text-scale");
    document.documentElement.removeAttribute("data-high-contrast");
  });

  it("applies accessibility preferences immediately", () => {
    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByText("Enable reduced motion"));

    expect(document.documentElement.dataset.reducedMotion).toBe("true");
  });

  it("persists accessibility preferences after provider remount", () => {
    const { unmount } = render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByText("Enable reduced motion"));

    expect(JSON.parse(localStorage.getItem("accessibilityPreferences")).reducedMotion).toBe(true);

    unmount();

    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>,
    );

    expect(JSON.parse(screen.getByTestId("preferences").textContent).reducedMotion).toBe(true);

    expect(document.documentElement.dataset.reducedMotion).toBe("true");
  });

  it("resets accessibility preferences to defaults", () => {
    localStorage.setItem(
      "accessibilityPreferences",
      JSON.stringify({
        reducedMotion: true,
        textScale: "large",
        highContrast: true,
      }),
    );

    render(
      <ThemeProvider>
        <TestComponent />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByText("Reset"));

    expect(screen.getByTestId("preferences").textContent).toBe(
      JSON.stringify({
        reducedMotion: false,
        textScale: "normal",
        highContrast: false,
      }),
    );
  });
});
