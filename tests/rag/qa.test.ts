import { describe, it, expect } from "vitest";
import {
  ABSTENTION_TEXT,
  buildQaPrompt,
  parseCitations,
  verifyCitations,
} from "@/lib/rag/qa";

describe("RAG QA helpers", () => {
  it("yêu cầu trả lời tiếng Việt, chỉ dùng tài liệu và báo không đề cập khi thiếu thông tin", () => {
    const { systemInstruction, prompt } = buildQaPrompt(
      "Tác giả là ai?",
      [
        {
          id: 1,
          page: 4,
          page_end: null,
          chunk_index: 0,
          section_title: "Chương 1",
          content: "Chương 1 giới thiệu lịch sử.",
        },
      ],
      [{ role: "user", content: "Tài liệu nói về gì?" }]
    );
    expect(systemInstruction).toMatch(/tiếng Việt/i);
    expect(systemInstruction).toMatch(/không đề cập/i);
    expect(prompt).toContain("[Trang 4]");
    expect(prompt).toContain("Chương 1");
    expect(prompt).toContain("Tài liệu nói về gì?");
  });

  it("trích xuất số trang trích dẫn duy nhất và sắp xếp tăng dần", () => {
    expect(
      parseCitations("Xem định nghĩa [Trang 12] và ví dụ [Trang 3], [Trang 12].")
    ).toEqual([3, 12]);
    expect(parseCitations(ABSTENTION_TEXT)).toEqual([]);
  });

  it("verifyCitations giữ trang hợp lệ (kể cả page_end), xóa [Trang X] bịa và ép rỗng khi từ chối", () => {
    const chunks = [
      { page: 4, page_end: 5 },
      { page: 10, page_end: null },
    ];

    const verified = verifyCitations(
      "Ý một [Trang 4], ý nối [Trang 5], ý bịa [Trang 99] và [Trang 10].",
      chunks
    );
    expect(verified.citations).toEqual([4, 5, 10]);
    expect(verified.answer).not.toContain("[Trang 99]");
    expect(verified.answer).toContain("[Trang 4]");
    expect(verified.answer).toContain("[Trang 5]");

    const abstained = verifyCitations(
      `${ABSTENTION_TEXT} [Trang 4]`,
      chunks
    );
    expect(abstained.citations).toEqual([]);
    expect(abstained.answer).toBe(ABSTENTION_TEXT);

    const variedAbstained = verifyCitations(
      "Xin lỗi, tài liệu không đề cập đến thông tin này [Trang 4].",
      chunks
    );
    expect(variedAbstained.citations).toEqual([]);
    expect(variedAbstained.answer).toBe(ABSTENTION_TEXT);
  });
});
