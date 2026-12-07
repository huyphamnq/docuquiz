import { describe, it, expect } from "vitest";
import { mapErrorToVietnamese } from "@/lib/errors";

describe("mapErrorToVietnamese", () => {
  it("chuyển lỗi quota / AI tạm thời sang thông báo tiếng Việt thân thiện", () => {
    const res = mapErrorToVietnamese(new Error("429 RESOURCE_EXHAUSTED"));
    expect(res.status).toBe(503);
    expect(res.message).toMatch(/AI|tạm thời/i);
  });

  it("chuyển lỗi chưa cấu hình GEMINI_API_KEY sang 500 rõ ràng", () => {
    const res = mapErrorToVietnamese(
      new Error("Chưa cấu hình GEMINI_API_KEY")
    );
    expect(res.status).toBe(500);
    expect(res.message).toContain("GEMINI_API_KEY");
  });
});
