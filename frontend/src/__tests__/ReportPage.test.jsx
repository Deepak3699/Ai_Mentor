import {
    describe,
    it,
    expect,
    vi,
    beforeEach,
    afterEach,
} from "vitest";
import {
    render,
    screen,
    fireEvent,
    cleanup,
    waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ReportPage from "../pages/ReportPage";

const { mockUser } = vi.hoisted(() => ({
    mockUser: { current: { id: 1, name: "Alex" } },
}));

vi.mock("../lib/api", () => ({
    apiFetch: (...args) => globalThis.fetch(...args),
    default: "http://localhost:5000",
}));

vi.mock("../components/common/FloatingAssistant", () => ({
    default: () => <div data-testid="floating-assistant" />,
}));

vi.mock("../components/common/LoadingSpinner", () => ({
    default: () => <div>Loading...</div>,
}));

vi.mock("../context/AuthContext", () => ({
    useAuth: () => ({ user: mockUser.current }),
}));

const draftKey = "report-draft-1";

const renderPage = () =>
    render(
        <MemoryRouter>
            <ReportPage />
        </MemoryRouter>,
    );

describe("ReportPage draft recovery", () => {
    beforeEach(() => {
        mockUser.current = { id: 1, name: "Alex" };
        localStorage.clear();
        localStorage.setItem("token", "test-token");
    });

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        localStorage.clear();
    });

    it("saves only the report description as a draft", async () => {
        renderPage();

        fireEvent.change(
            screen.getByPlaceholderText(
                "Please describe your certificate issue in detail...",
            ),
            {
                target: {
                    value: "My certificate has an incorrect name.",
                },
            },
        );

        await waitFor(() => {
            expect(JSON.parse(localStorage.getItem(draftKey))).toEqual({
                description: "My certificate has an incorrect name.",
            });
        });

        expect(localStorage.getItem(draftKey)).not.toContain("email");
        expect(localStorage.getItem(draftKey)).not.toContain("phone");
    });

    it("allows the user to recover a saved draft", async () => {
        localStorage.setItem(
            draftKey,
            JSON.stringify({
                description: "My previous certificate complaint.",
            }),
        );

        renderPage();

        fireEvent.click(
            await screen.findByRole("button", { name: "Recover Draft" }),
        );

        expect(
            screen.getByPlaceholderText(
                "Please describe your certificate issue in detail...",
            ).value,
        ).toBe("My previous certificate complaint.");
    });

    it("allows the user to discard a saved draft", async () => {
        localStorage.setItem(
            draftKey,
            JSON.stringify({
                description: "My previous certificate complaint.",
            }),
        );

        renderPage();

        fireEvent.click(
            await screen.findByRole("button", { name: "Discard Draft" }),
        );

        expect(localStorage.getItem(draftKey)).toBeNull();
        expect(screen.queryByText("Unsaved Draft Found")).toBeNull();
    });

    it("clears the draft after successful report submission", async () => {
        localStorage.setItem(
            draftKey,
            JSON.stringify({
                description: "My previous certificate complaint.",
            }),
        );

        vi.stubGlobal(
            "fetch",
            vi.fn().mockResolvedValue({
                ok: true,
            }),
        );

        renderPage();

        fireEvent.click(
            await screen.findByRole("button", { name: "Recover Draft" }),
        );

        fireEvent.change(screen.getByPlaceholderText("your@email.com"), {
            target: { value: "alex@example.com" },
        });

        fireEvent.change(
            screen.getByPlaceholderText("+91 98765 43210"),
            {
                target: { value: "9876543210" },
            },
        );

        fireEvent.click(
            screen.getByRole("button", { name: "Submit Report" }),
        );

        expect(await screen.findByText("Report Submitted")).toBeDefined();
        expect(localStorage.getItem(draftKey)).toBeNull();
    });

    it("does not transfer a draft when the account changes", async () => {
        const { rerender } = renderPage();

        const descriptionInput = screen.getByPlaceholderText(
            "Please describe your certificate issue in detail...",
        );

        fireEvent.change(descriptionInput, {
            target: {
                value: "This is Alex's private report description.",
            },
        });

        await waitFor(() => {
            expect(localStorage.getItem("report-draft-1")).not.toBeNull();
        });

        mockUser.current = { id: 2, name: "Sam" };

        rerender(
            <MemoryRouter>
                <ReportPage />
            </MemoryRouter>,
        );

        await waitFor(() => {
            expect(
                screen.getByPlaceholderText(
                    "Please describe your certificate issue in detail...",
                ).value,
            ).toBe("");

            expect(localStorage.getItem("report-draft-2")).toBeNull();
        });
    });
});
