import { describe, it, expect } from "vitest";
import {
  questionJaccardSimilarity,
  verifySourceQuote,
  verifyQuizBatch,
} from "@/lib/quiz/verify";

describe("Quiz evidence verification helpers", () => {
  it("verifySourceQuote khớp nguyên văn, khớp qua ngắt dòng/dấu câu và từ chối trích dẫn bịa", () => {
    const pageTexts = [
      "Giao thức TCP hoạt động ở tầng vận chuyển,\nđảm bảo truyền dữ liệu tin cậy theo thứ tự.",
    ];

    expect(
      verifySourceQuote(
        "Giao thức TCP hoạt động ở tầng vận chuyển, đảm bảo truyền dữ liệu tin cậy",
        pageTexts
      )
    ).toBe(true);

    expect(
      verifySourceQuote(
        "Giao thức UDP không đảm bảo truyền dữ liệu tin cậy hay thứ tự gói tin",
        pageTexts
      )
    ).toBe(false);
  });

  it("verifyQuizBatch lọc câu sai trang, trùng đáp án, trùng lặp Jaccard và câu thiếu bằng chứng", () => {
    const chunks = [
      {
        page: 2,
        page_end: 3,
        content:
          "Giao thức HTTP sử dụng cổng mặc định 80, còn HTTPS sử dụng cổng 443 để mã hóa kết nối.",
      },
    ];

    const candidates = [
      {
        question: "HTTPS sử dụng cổng mặc định nào để mã hóa kết nối?",
        options: ["443", "80", "21", "22"],
        correct_index: 0,
        explanation: "Theo trang 2, HTTPS dùng cổng 443.",
        page: 2,
        source_quote: "còn HTTPS sử dụng cổng 443 để mã hóa kết nối.",
      },
      {
        question: "Câu sai trang không có trong context?",
        options: ["A", "B", "C", "D"],
        correct_index: 0,
        explanation: "Trang 9",
        page: 9,
        source_quote: "còn HTTPS sử dụng cổng 443 để mã hóa kết nối.",
      },
      {
        question: "Câu có hai đáp án trùng nhau?",
        options: ["Cổng 80", "cổng 80 ", "Cổng 21", "Cổng 22"],
        correct_index: 0,
        explanation: "Theo trang 2",
        page: 2,
        source_quote: "Giao thức HTTP sử dụng cổng mặc định 80",
      },
      {
        question: "HTTPS dùng cổng mặc định nào để mã hóa kết nối?",
        options: ["443", "80", "25", "53"],
        correct_index: 0,
        explanation: "Trùng ý câu 1",
        page: 3,
        source_quote: "còn HTTPS sử dụng cổng 443 để mã hóa kết nối.",
      },
    ];

    const { accepted, rejected } = verifyQuizBatch(candidates, {
      chunks,
      startPage: 1,
      endPage: 10,
      existingQuestions: [],
    });

    expect(accepted).toHaveLength(1);
    expect(accepted[0].page).toBe(2);
    expect(rejected).toHaveLength(3);
    expect(questionJaccardSimilarity(candidates[0].question, candidates[3].question)).toBeGreaterThanOrEqual(
      0.75
    );
  });

  it("verifyQuizBatch không loại nhầm câu hỏi STEM có đáp án khác nhau ở ký hiệu toán học/lập trình", () => {
    const chunks = [
      {
        page: 1,
        page_end: null,
        content: "Bất đẳng thức x > 0 đúng khi x là số dương.",
      },
    ];
    const stemQuestion = {
      question: "Điều kiện để x là số dương là gì?",
      options: ["x > 0", "x < 0", "x = 0", "x != 0"],
      correct_index: 0,
      explanation: "Theo trang 1, x > 0.",
      page: 1,
      source_quote: "Bất đẳng thức x > 0 đúng khi x là số dương.",
    };

    const { accepted, rejected } = verifyQuizBatch([stemQuestion], {
      chunks,
      startPage: 1,
      endPage: 1,
      existingQuestions: [],
    });
    expect(accepted).toHaveLength(1);
    expect(rejected).toHaveLength(0);
  });
});
