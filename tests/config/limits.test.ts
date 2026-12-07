import { describe, it, expect } from "vitest";
import { LIMITS } from "@/config/limits";

describe("LIMITS config", () => {
  it("định nghĩa đầy đủ giới hạn dương cho gói miễn phí và upload", () => {
    expect(LIMITS.maxFileSizeMB).toBeGreaterThan(0);
    expect(LIMITS.maxPages).toBeGreaterThan(0);
    expect(LIMITS.freeMonthlyDocuments).toBeGreaterThan(0);
    expect(LIMITS.freeMonthlyQuestions).toBeGreaterThan(0);
    expect(LIMITS.freeMonthlyExams).toBeGreaterThan(0);
    expect(LIMITS.minExtractedChars).toBeGreaterThan(0);
    expect(LIMITS.chunkOverlapChars).toBeLessThan(LIMITS.chunkMaxChars);
  });
});
