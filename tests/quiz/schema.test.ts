import { describe, it, expect } from "vitest";
import {
  GeneratedQuizQuestionSchema,
  QuizQuestionSchema,
  QuizSettingsSchema,
  parseRawJsonArray,
} from "@/lib/quiz/schema";

const validItem = {
  question: "Thủ đô của Việt Nam là gì?",
  options: ["Hà Nội", "Đà Nẵng", "Huế", "Cần Thơ"],
  correct_index: 0,
  explanation: "Theo trang 5, Hà Nội là thủ đô.",
  page: 5,
};

describe("quiz schema & JSON parser", () => {
  it("parseRawJsonArray đọc được JSON thuần hoặc bọc trong ```json", () => {
    const wrapped = "```json\n" + JSON.stringify([validItem]) + "\n```";
    expect(parseRawJsonArray(wrapped)).toHaveLength(1);
    expect(() => parseRawJsonArray("not-json")).toThrow(/JSON hợp lệ/);
    expect(() => parseRawJsonArray('{"a":1}')).toThrow(/mảng JSON/);
  });

  it("QuizQuestionSchema kiểm tra chặt số đáp án, correct_index và số trang", () => {
    expect(QuizQuestionSchema.safeParse(validItem).success).toBe(true);
    expect(
      QuizQuestionSchema.safeParse({ ...validItem, page: 0 }).success
    ).toBe(false);
    expect(
      QuizQuestionSchema.safeParse({ ...validItem, options: ["A", "B", "C"] })
        .success
    ).toBe(false);
    expect(
      QuizQuestionSchema.safeParse({ ...validItem, correct_index: 4 }).success
    ).toBe(false);
  });

  it("GeneratedQuizQuestionSchema bắt buộc có source_quote >= 15 ký tự", () => {
    expect(GeneratedQuizQuestionSchema.safeParse(validItem).success).toBe(false);
    expect(
      GeneratedQuizQuestionSchema.safeParse({
        ...validItem,
        source_quote: "Hà Nội là thủ đô của nước Việt Nam.",
      }).success
    ).toBe(true);
  });

  it("QuizSettingsSchema kiểm tra khoảng trang và số câu hợp lệ", () => {
    expect(
      QuizSettingsSchema.safeParse({
        startPage: 1,
        endPage: 5,
        count: 10,
        difficulty: "trung_binh",
      }).success
    ).toBe(true);
    expect(
      QuizSettingsSchema.safeParse({
        startPage: 6,
        endPage: 3,
        count: 10,
        difficulty: "de",
      }).success
    ).toBe(false);
  });
});
