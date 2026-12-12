import { describe, expect, it } from "vitest";
import { parseCourseFilters, serializeCourseFilters } from "../utils/courseFiltersUrl";

describe("courseFiltersUrl", () => {
  it("parses valid tab, search query, category, level, and price", () => {
    const params = new URLSearchParams(
      "tab=my-courses&q=react&category=Web,Database&level=Beginner&price=free,paid",
    );
    const result = parseCourseFilters(params);

    expect(result).toEqual({
      activeTab: "my-courses",
      searchQuery: "react",
      filters: {
        category: ["Web", "Database"],
        level: ["Beginner"],
        price: ["free", "paid"],
      },
    });
  });

  it("normalizes case for tab and price (Free/Paid)", () => {
    const params = new URLSearchParams("tab=MY-COURSES&price=Free,PAID");
    const result = parseCourseFilters(params);

    expect(result.activeTab).toBe("my-courses");
    expect(result.filters.price).toEqual(["free", "paid"]);
  });

  it("drops unknown or malformed values and falls back safely", () => {
    const params = new URLSearchParams("tab=invalid&price=crypto,free,free&category= ,AI,&level=");
    const result = parseCourseFilters(params, {
      validCategories: ["Web", "AI"],
      validLevels: ["Beginner"],
    });

    expect(result).toEqual({
      activeTab: "explore",
      searchQuery: "",
      filters: {
        category: ["AI"],
        level: [],
        price: ["free"],
      },
    });
  });

  it("serializes state while omitting default and empty values", () => {
    const params = serializeCourseFilters({
      activeTab: "explore",
      searchQuery: "   ",
      filters: { category: ["Web"], level: [], price: ["Free"] },
    });

    expect(params.toString()).toBe("category=Web&price=free");
  });
});
