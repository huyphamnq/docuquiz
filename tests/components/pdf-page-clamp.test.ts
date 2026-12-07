import { describe, it, expect } from "vitest";
import {
  clampPageNumber,
  clampSplitPercent,
  shouldRenderPdfPage,
} from "@/lib/pdf/page";

describe("clampPageNumber", () => {
  it("giữ số trang trong khoảng [1, totalPages]", () => {
    expect(clampPageNumber(0, 10)).toBe(1);
    expect(clampPageNumber(-5, 10)).toBe(1);
    expect(clampPageNumber(15, 10)).toBe(10);
    expect(clampPageNumber(4, 10)).toBe(4);
    expect(clampPageNumber(Number.NaN, 10)).toBe(1);
  });
});

describe("clampSplitPercent", () => {
  it("giữ tỷ lệ chia đôi trong khoảng [32, 68]", () => {
    expect(clampSplitPercent(15)).toBe(32);
    expect(clampSplitPercent(85)).toBe(68);
    expect(clampSplitPercent(54.26)).toBe(54.3);
    expect(clampSplitPercent(Number.NaN)).toBe(50);
  });
});

describe("shouldRenderPdfPage", () => {
  it("render toàn bộ trang khi tài liệu <= 10 trang", () => {
    expect(shouldRenderPdfPage(1, 10, 10)).toBe(true);
    expect(shouldRenderPdfPage(10, 1, 10)).toBe(true);
  });

  it("chỉ render vùng lân cận ±3 trang khi tài liệu dài", () => {
    expect(shouldRenderPdfPage(47, 50, 120)).toBe(true);
    expect(shouldRenderPdfPage(53, 50, 120)).toBe(true);
    expect(shouldRenderPdfPage(46, 50, 120)).toBe(false);
    expect(shouldRenderPdfPage(54, 50, 120)).toBe(false);
  });
});
