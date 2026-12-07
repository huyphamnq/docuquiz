import { describe, it, expect, vi } from "vitest";
import { generateQuizWithRetry } from "@/lib/quiz/generator";

const sampleChunks = [
  {
    page: 2,
    page_end: null,
    content:
      "Giao thức TCP hoạt động ở tầng vận chuyển và đảm bảo truyền dữ liệu tin cậy. Cổng HTTPS mặc định là 443. Chuẩn IPv4 sử dụng địa chỉ 32 bit để định danh thiết bị mạng.",
  },
];

describe("generateQuizWithRetry", () => {
  it("thử lại tối đa 2 lần khi model trả JSON sai rồi thành công ở lần 3", async () => {
    const valid = JSON.stringify([
      {
        question: "Giao thức TCP hoạt động ở tầng nào?",
        options: ["Tầng vận chuyển", "Tầng mạng", "Tầng vật lý", "Tầng ứng dụng"],
        correct_index: 0,
        explanation: "Theo trang 2, TCP hoạt động ở tầng vận chuyển.",
        page: 2,
        source_quote:
          "Giao thức TCP hoạt động ở tầng vận chuyển và đảm bảo truyền dữ liệu tin cậy.",
      },
    ]);
    const callModel = vi
      .fn()
      .mockResolvedValueOnce("không phải json")
      .mockResolvedValueOnce("{}")
      .mockResolvedValueOnce(valid);

    const questions = await generateQuizWithRetry(
      {
        chunks: sampleChunks,
        settings: { startPage: 1, endPage: 5, count: 1, difficulty: "de" },
        existingQuestions: [],
      },
      callModel
    );
    expect(callModel).toHaveBeenCalledTimes(3);
    expect(questions).toHaveLength(1);
  });

  it("sửa lỗi chọn lọc: giữ câu đạt ở lần 1 và chỉ gọi tạo bù đúng số câu lỗi", async () => {
    const firstBatch = JSON.stringify([
      {
        question: "Giao thức TCP hoạt động ở tầng nào?",
        options: ["Tầng vận chuyển", "Tầng mạng", "Tầng vật lý", "Tầng ứng dụng"],
        correct_index: 0,
        explanation: "Theo trang 2.",
        page: 2,
        source_quote:
          "Giao thức TCP hoạt động ở tầng vận chuyển và đảm bảo truyền dữ liệu tin cậy.",
      },
      {
        question: "Cổng HTTPS mặc định là bao nhiêu?",
        options: ["443", "80", "21", "22"],
        correct_index: 0,
        explanation: "Theo trang 2.",
        page: 2,
        source_quote: "Cổng HTTPS mặc định là 443.",
      },
      {
        question: "Câu này bịa nguồn trích dẫn?",
        options: ["A", "B", "C", "D"],
        correct_index: 0,
        explanation: "Bịa",
        page: 2,
        source_quote: "Nội dung hoàn toàn không có trong trang hai của giáo trình.",
      },
    ]);

    const repairBatch = JSON.stringify([
      {
        question: "Chuẩn IPv4 sử dụng địa chỉ bao nhiêu bit?",
        options: ["32 bit", "64 bit", "128 bit", "16 bit"],
        correct_index: 0,
        explanation: "Theo trang 2.",
        page: 2,
        source_quote: "Chuẩn IPv4 sử dụng địa chỉ 32 bit để định danh thiết bị mạng.",
      },
    ]);

    const callModel = vi
      .fn()
      .mockResolvedValueOnce(firstBatch)
      .mockResolvedValueOnce(repairBatch);

    const questions = await generateQuizWithRetry(
      {
        chunks: sampleChunks,
        settings: { startPage: 1, endPage: 5, count: 3, difficulty: "de" },
        existingQuestions: [],
      },
      callModel
    );

    expect(callModel).toHaveBeenCalledTimes(2);
    expect(callModel.mock.calls[1][0].prompt).toContain("đúng 1 câu");
    expect(questions).toHaveLength(3);
    expect(questions.map((q) => q.question)).toContain(
      "Chuẩn IPv4 sử dụng địa chỉ bao nhiêu bit?"
    );
  });

  it("ném lỗi sau khi thất bại đủ 3 lần (1 lần đầu + 2 lần retry)", async () => {
    const callModel = vi.fn().mockResolvedValue("invalid");
    await expect(
      generateQuizWithRetry(
        {
          chunks: sampleChunks,
          settings: { startPage: 1, endPage: 5, count: 1, difficulty: "de" },
          existingQuestions: [],
        },
        callModel
      )
    ).rejects.toThrow();
    expect(callModel).toHaveBeenCalledTimes(3);
  });
});
