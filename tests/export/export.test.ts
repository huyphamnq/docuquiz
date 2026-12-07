import { describe, it, expect } from "vitest";
import { exportExamToDocx } from "@/lib/export/docx";
import { exportExamToPdf } from "@/lib/export/pdf";

const sampleExam = {
  title: "Đề kiểm tra Tiếng Việt: Ăn quả nhớ kẻ trồng cây",
  questions: [
    {
      question: "Chữ 'đ', 'ơ', 'ư', 'ế', 'ộ' có hiển thị đúng không?",
      options: [
        "Có, đầy đủ dấu",
        "Không",
        "Một phần",
        "Tùy font",
      ] as [string, string, string, string],
      correct_index: 0,
      explanation: "Font NotoSans hỗ trợ đầy đủ Unicode tiếng Việt.",
      page: 7,
    },
  ],
};

describe("export exam PDF & DOCX", () => {
  it(
    "xuất file PDF tiếng Việt hợp lệ (bản đề thi và bản kèm đáp án)",
    async () => {
      const noAns = await exportExamToPdf(sampleExam, false);
      const withAns = await exportExamToPdf(sampleExam, true);
      expect(Buffer.from(noAns.slice(0, 4)).toString()).toBe("%PDF");
      expect(withAns.byteLength).toBeGreaterThan(noAns.byteLength);
    },
    20000
  );

  it("xuất file Word (.docx) tiếng Việt hợp lệ (chữ ký ZIP PK)", async () => {
    const docBuf = await exportExamToDocx(sampleExam, true);
    expect(Buffer.from(docBuf.slice(0, 2)).toString()).toBe("PK");
  });
});
