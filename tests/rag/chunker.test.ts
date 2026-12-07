import { describe, it, expect } from "vitest";
import { chunkPages } from "@/lib/rag/chunker";

describe("chunkPages", () => {
  it("giữ nguyên số trang, tiếng Việt có dấu và gắn chunkIndex tăng dần liên tục", () => {
    const text = "Định lý Pytago áp dụng cho tam giác vuông. ".repeat(40);
    const chunks = chunkPages([{ page: 3, content: text }], {
      maxChars: 200,
      overlapChars: 40,
    });
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c, idx) => {
      expect(c.page).toBe(3);
      expect(c.chunkIndex).toBe(idx);
      expect(c.content.length).toBeLessThanOrEqual(220);
      expect(c.content).not.toContain("\uFFFD");
    });
  });

  it("nối cầu câu vắt qua ranh giới trang và gắn pageEnd = N + 1", () => {
    const chunks = chunkPages([
      { page: 1, content: "Trong hình học phẳng, định lý Pytago áp dụng cho" },
      { page: 2, content: "tam giác vuông có cạnh huyền lớn nhất. Phần tiếp theo." },
    ]);
    expect(chunks[0].page).toBe(1);
    expect(chunks[0].pageEnd).toBe(2);
    expect(chunks[0].content).toContain("áp dụng cho tam giác vuông có cạnh huyền lớn nhất.");
  });

  it("lan truyền tiêu đề mục (sectionTitle) sang các chunk và trang kế tiếp", () => {
    const chunks = chunkPages([
      {
        page: 1,
        content: "Chương 1: Nhập môn\nKhái niệm cơ bản về hệ thống.",
      },
      {
        page: 2,
        content: "Phân tích chi tiết hơn về hệ thống trong chương đầu.",
      },
      {
        page: 3,
        content: "Chương 2: Thiết kế\nKiến trúc tổng thể.",
      },
    ]);
    expect(chunks[0].sectionTitle).toBe("Chương 1: Nhập môn");
    expect(chunks[1].sectionTitle).toBe("Chương 1: Nhập môn");
    expect(chunks[2].sectionTitle).toBe("Chương 2: Thiết kế");
    expect(chunks.map((c) => c.chunkIndex)).toEqual([0, 1, 2]);
  });

  it("trên trang dài nhiều đoạn, không gán tiêu đề mục phía sau cho đoạn phía trước trên cùng trang", () => {
    const firstPara = "Đoạn mở đầu thuộc phần cũ. ".repeat(10).trim();
    const secondPara = "Chương 9: Mục mới\nNội dung riêng của chương chín.";
    const chunks = chunkPages(
      [
        { page: 1, content: "Chương 8: Mục cũ\nGiới thiệu." },
        { page: 2, content: `${firstPara}\n\n${secondPara}` },
      ],
      { maxChars: 260, overlapChars: 0 }
    );

    const page2Chunks = chunks.filter((c) => c.page === 2);
    expect(page2Chunks.length).toBeGreaterThanOrEqual(2);
    expect(page2Chunks[0].sectionTitle).toBe("Chương 8: Mục cũ");
    expect(page2Chunks[page2Chunks.length - 1].sectionTitle).toBe("Chương 9: Mục mới");
  });

  it("bỏ qua trang trống", () => {
    const chunks = chunkPages([
      { page: 1, content: "   " },
      { page: 2, content: "Nội dung trang hai." },
    ]);
    expect(chunks).toEqual([
      {
        page: 2,
        chunkIndex: 0,
        sectionTitle: null,
        content: "Nội dung trang hai.",
      },
    ]);
  });
});
