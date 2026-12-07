import { describe, it, expect } from "vitest";
import {
  stripRepeatedEdgeLines,
  detectSectionTitle,
  normalizeForMatch,
  extractSearchKeywords,
  detectOverviewIntent,
} from "@/lib/rag/text";

describe("RAG Vietnamese text helpers", () => {
  it("loại bỏ header/footer lặp lại trên >= 60% số trang khi tài liệu >= 5 trang", () => {
    const pages = Array.from({ length: 6 }, (_, i) => ({
      page: i + 1,
      content: [
        "Giáo trình Mạng máy tính",
        `Nội dung chính của trang ${i + 1}.`,
        `Trang ${i + 1} / 6`,
      ].join("\n"),
    }));

    const cleaned = stripRepeatedEdgeLines(pages);
    expect(cleaned).toHaveLength(6);
    for (const p of cleaned) {
      expect(p.content).not.toContain("Giáo trình Mạng máy tính");
      expect(p.content).not.toContain("/ 6");
      expect(p.content).toContain(`Nội dung chính của trang ${p.page}.`);
    }
  });

  it("không xóa dòng đầu/cuối nếu tài liệu có ít hơn 5 trang", () => {
    const pages = [1, 2, 3].map((page) => ({
      page,
      content: ["Tiêu đề lặp", `Nội dung trang ${page}`].join("\n"),
    }));
    const cleaned = stripRepeatedEdgeLines(pages);
    expect(cleaned[0].content).toContain("Tiêu đề lặp");
  });

  it("nhận diện tiêu đề mục học thuật tiếng Việt và bỏ qua câu văn thường", () => {
    expect(detectSectionTitle("Chương 2: Giao thức TCP")).toBe(
      "Chương 2: Giao thức TCP"
    );
    expect(detectSectionTitle("1.1 Tổng quan về tầng vận chuyển")).toBe(
      "1.1 Tổng quan về tầng vận chuyển"
    );
    expect(detectSectionTitle("Điều 5. Quy định chung")).toBe(
      "Điều 5. Quy định chung"
    );
    expect(
      detectSectionTitle(
        "Đây là một câu văn giải thích bình thường kết thúc bằng dấu chấm."
      )
    ).toBeNull();
  });

  it("trích xuất từ khóa sạch, bỏ hư từ tiếng Việt và trả [] cho câu chỉ có stopword/ký tự đặc biệt", () => {
    const keywords = extractSearchKeywords(
      "Giao thức TCP sử dụng cổng 443 và 80 như thế nào?"
    );
    expect(keywords).toContain("tcp");
    expect(keywords).toContain("443");
    expect(keywords).not.toContain("như");
    expect(keywords).not.toContain("nào");

    expect(extractSearchKeywords("???")).toEqual([]);
    expect(extractSearchKeywords("là gì vậy?")).toEqual([]);
  });

  it("chuẩn hóa tiếng Việt và phân loại ý định tổng quan vs chi tiết", () => {
    expect(normalizeForMatch("  Định lý   Pytago, lớp 8! ")).toBe(
      "định lý pytago lớp 8"
    );
    expect(detectOverviewIntent("Tóm tắt các ý chính của tài liệu này")).toBe(
      true
    );
    expect(detectOverviewIntent("Mục lục tài liệu gồm những phần nào?")).toBe(
      true
    );
    expect(detectOverviewIntent("Định nghĩa biến trở là gì?")).toBe(false);
  });
});
