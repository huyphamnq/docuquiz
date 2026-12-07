import { describe, it, expect } from "vitest";
import { getCurrentMonthKey, evaluateLimit } from "@/lib/usage";
import { LIMITS } from "@/config/limits";

describe("usage limits", () => {
  it("định dạng kỳ tính theo YYYY-MM", () => {
    expect(getCurrentMonthKey(new Date("2026-05-15T10:00:00Z"))).toBe(
      "2026-05"
    );
  });

  it("chặn gói free khi đạt ngưỡng và trả thông báo tiếng Việt", () => {
    const blocked = evaluateLimit(
      "free",
      "questions",
      LIMITS.freeMonthlyQuestions
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.error).toMatch(/giới hạn|lượt/i);
  });

  it("cho phép gói paid không bị giới hạn free", () => {
    const ok = evaluateLimit("paid", "questions", 9999);
    expect(ok.allowed).toBe(true);
    expect(ok.limit).toBeNull();
  });
});
