import { describe, it, expect } from "vitest";
import { buildExamDraftKey, parseExamDraft } from "@/lib/quiz/draft";

describe("buildExamDraftKey", () => {
  it("tạo khóa riêng cho chế độ thường và chế độ chia sẻ", () => {
    expect(buildExamDraftKey("exam-123")).toBe("docuquiz:exam-draft:exam-123");
    expect(buildExamDraftKey("exam-123", "tok-abc")).toBe(
      "docuquiz:exam-draft:share:tok-abc"
    );
  });
});

describe("parseExamDraft", () => {
  it("khôi phục nháp hợp lệ và giữ nguyên các trường", () => {
    const raw = JSON.stringify({
      answers: [0, null, 2, 3],
      currentIndex: 2,
      elapsedSeconds: 95,
    });
    expect(parseExamDraft(raw, 4)).toEqual({
      answers: [0, null, 2, 3],
      currentIndex: 2,
      elapsedSeconds: 95,
    });
  });

  it("trả về null khi chuỗi rỗng, JSON hỏng hoặc không phải object", () => {
    expect(parseExamDraft(null, 4)).toBeNull();
    expect(parseExamDraft("{invalid", 4)).toBeNull();
    expect(parseExamDraft("[1,2]", 4)).toBeNull();
  });

  it("trả về null khi số lượng câu hỏi không khớp", () => {
    const raw = JSON.stringify({
      answers: [0, 1],
      currentIndex: 0,
      elapsedSeconds: 10,
    });
    expect(parseExamDraft(raw, 4)).toBeNull();
  });

  it("trả về null khi đáp án sai kiểu hoặc ngoài khoảng [0, 3]", () => {
    expect(
      parseExamDraft(JSON.stringify({ answers: [0, 4, null] }), 3)
    ).toBeNull();
    expect(
      parseExamDraft(JSON.stringify({ answers: [0, -1, null] }), 3)
    ).toBeNull();
    expect(
      parseExamDraft(JSON.stringify({ answers: [0, "1", null] }), 3)
    ).toBeNull();
  });

  it("trả về null khi mọi đáp án đều là null", () => {
    const raw = JSON.stringify({
      answers: [null, null, null],
      currentIndex: 1,
      elapsedSeconds: 30,
    });
    expect(parseExamDraft(raw, 3)).toBeNull();
  });

  it("kẹp currentIndex trong biên và chuẩn hóa elapsedSeconds âm/lỗi về 0", () => {
    const raw = JSON.stringify({
      answers: [1, null, null],
      currentIndex: 99,
      elapsedSeconds: -12,
    });
    expect(parseExamDraft(raw, 3)).toEqual({
      answers: [1, null, null],
      currentIndex: 2,
      elapsedSeconds: 0,
    });

    const rawNegIndex = JSON.stringify({
      answers: [1, null, null],
      currentIndex: -3,
      elapsedSeconds: "abc",
    });
    expect(parseExamDraft(rawNegIndex, 3)).toEqual({
      answers: [1, null, null],
      currentIndex: 0,
      elapsedSeconds: 0,
    });
  });
});
