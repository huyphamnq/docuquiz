import { describe, it, expect } from "vitest";
import { validatePdfUpload } from "@/lib/pdf/validate";
import { LIMITS } from "@/config/limits";

describe("validatePdfUpload", () => {
  it("chấp nhận file PDF hợp lệ", () => {
    const res = validatePdfUpload({
      name: "giao-trinh.pdf",
      type: "application/pdf",
      size: 1024 * 500,
    });
    expect(res).toEqual({ ok: true });
  });

  it("từ chối file không phải PDF", () => {
    const res = validatePdfUpload({
      name: "anh.png",
      type: "image/png",
      size: 1024,
    });
    expect(res.ok).toBe(false);
  });

  it("từ chối file rỗng 0 byte", () => {
    const res = validatePdfUpload({
      name: "rong.pdf",
      type: "application/pdf",
      size: 0,
    });
    expect(res.ok).toBe(false);
  });

  it("từ chối file vượt quá LIMITS.maxFileSizeMB với thông báo tiếng Việt", () => {
    const overSize = (LIMITS.maxFileSizeMB + 1) * 1024 * 1024;
    const res = validatePdfUpload({
      name: "to.pdf",
      type: "application/pdf",
      size: overSize,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain(`${LIMITS.maxFileSizeMB}`);
  });
});
