import { describe, it, expect } from "vitest";
import { DEFAULT_PREFERENCES, parsePreferences } from "@/lib/preferences";

describe("parsePreferences", () => {
  it("trả về mặc định khi null hoặc JSON lỗi", () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("{bad-json")).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences("[]")).toEqual(DEFAULT_PREFERENCES);
  });

  it("giữ nguyên giá trị hợp lệ và fallback từng trường sai kiểu", () => {
    expect(
      parsePreferences(
        JSON.stringify({
          defaultPdfViewMode: "single",
          defaultExamTimer: false,
        })
      )
    ).toEqual({
      defaultPdfViewMode: "single",
      defaultExamTimer: false,
    });

    expect(
      parsePreferences(
        JSON.stringify({
          defaultPdfViewMode: "invalid",
          defaultExamTimer: false,
        })
      )
    ).toEqual({
      defaultPdfViewMode: "scroll",
      defaultExamTimer: false,
    });

    expect(
      parsePreferences(
        JSON.stringify({
          defaultPdfViewMode: "single",
          defaultExamTimer: "yes",
        })
      )
    ).toEqual({
      defaultPdfViewMode: "single",
      defaultExamTimer: true,
    });
  });
});
