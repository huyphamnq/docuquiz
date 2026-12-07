import { describe, it, expect } from "vitest";
import { validateExtractedPages } from "@/lib/pdf/extract";

describe("validateExtractedPages", () => {
  it("báo lỗi tiếng Việt rõ ràng khi PDF là bản scan không có chữ", () => {
    expect(() =>
      validateExtractedPages(5, [
        { page: 1, content: "" },
        { page: 2, content: "   " },
      ])
    ).toThrow(/scan|không có chữ|văn bản/i);
  });

  it("báo lỗi khi số trang vượt LIMITS.maxPages", () => {
    expect(() =>
      validateExtractedPages(9999, [
        { page: 1, content: "Nội dung hợp lệ dài đủ ký tự tiếng Việt." },
      ])
    ).toThrow(/trang/i);
  });
});
