import { afterEach, describe, expect, it, vi } from "vitest";
import { callApi } from "../utils/api.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("admin API client", () => {
  it("adds the stored bearer token and caller headers", async () => {
    localStorage.setItem("token", "admin-token");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: vi.fn().mockResolvedValue({ success: true }),
      }),
    );

    await expect(
      callApi("/courses", { headers: { "X-Trace": "trace" } }),
    ).resolves.toEqual({ success: true });

    expect(fetch).toHaveBeenCalledWith(
      "/api/courses",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer admin-token",
          "X-Trace": "trace",
        }),
      }),
    );
  });

  it("dispatches session-expired event for 401 responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: vi.fn().mockResolvedValue({
          message: "Not authorized",
        }),
      }),
    );

    const dispatchSpy = vi.spyOn(window, "dispatchEvent");

    await expect(callApi("/private")).rejects.toThrow(
      "Your session has expired. Please log in again.",
    );

    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "admin-session-expired",
      }),
    );
  });

  it("does not dispatch session-expired event for 403 responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        json: vi.fn().mockResolvedValue({
          message: "Forbidden",
        }),
      }),
    );

    const dispatchSpy = vi.spyOn(window, "dispatchEvent");

    await expect(callApi("/private")).rejects.toThrow("Forbidden");

    expect(dispatchSpy).not.toHaveBeenCalled();
  });

  it("uses status fallback for server errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: vi.fn().mockRejectedValue(new Error("not json")),
      }),
    );

    await expect(callApi("/broken")).rejects.toThrow(
      "Request failed with status 500",
    );
  });
});
