import { describe, it, expect } from "vitest";
import { gradeAttempt } from "@/lib/quiz/scoring";

const questions = [
  {
    question: "Q1",
    options: ["A", "B", "C", "D"] as [string, string, string, string],
    correct_index: 0,
    explanation: "E1",
    page: 1,
  },
  {
    question: "Q2",
    options: ["A", "B", "C", "D"] as [string, string, string, string],
    correct_index: 2,
    explanation: "E2",
    page: 2,
  },
  {
    question: "Q3",
    options: ["A", "B", "C", "D"] as [string, string, string, string],
    correct_index: 1,
    explanation: "E3",
    page: 3,
  },
];

describe("gradeAttempt", () => {
  it("chấm đúng điểm hệ 10 làm tròn 2 chữ số và xử lý câu bỏ trống", () => {
    const res = gradeAttempt(questions, [0, null, 0]);
    expect(res.correctCount).toBe(1);
    expect(res.total).toBe(3);
    expect(res.score).toBe(3.33);
    expect(res.details[0].isCorrect).toBe(true);
    expect(res.details[1].isCorrect).toBe(false);
    expect(res.details[2].isCorrect).toBe(false);
  });
});
