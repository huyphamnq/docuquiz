import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  stratifiedSample,
  fuseHybridRrf,
  expandNeighborChunks,
  analyzeChatQuery,
  type RetrievedChunk,
} from "@/lib/rag/retriever";

function makeChunk(
  id: number,
  page: number,
  chunk_index: number,
  content = `Nội dung đoạn ${id}`
): RetrievedChunk {
  return {
    id,
    page,
    page_end: null,
    chunk_index,
    section_title: null,
    content,
  };
}

describe("RAG retriever helpers", () => {
  it("fuseHybridRrf ưu tiên đoạn xuất hiện ở cả vector và FTS", () => {
    const a = makeChunk(1, 1, 0);
    const b = makeChunk(2, 2, 1);
    const c = makeChunk(3, 3, 2);

    const fused = fuseHybridRrf([a, b], [b, c], { limit: 3 });
    expect(fused[0].id).toBe(2);
    expect(fused).toHaveLength(3);
  });

  it("stratifiedSample trải đều trên khoảng trang dài hoặc thưa mà không trùng lặp", () => {
    const items = [2, 10, 18, 25, 33, 45, 52, 59].map((page, i) =>
      makeChunk(i + 1, page, i)
    );
    const picked = stratifiedSample(items, 4);
    expect(picked).toHaveLength(4);
    expect(new Set(picked.map((x) => x.id)).size).toBe(4);
    expect(picked[0].page).toBe(2);
    expect(picked[picked.length - 1].page).toBe(59);
  });

  it("expandNeighborChunks lấy chunk_index ± 1 cho top seed và bỏ qua mở rộng khi dữ liệu legacy đều có chunk_index = 0", async () => {
    const seed = [makeChunk(10, 4, 5, "Seed chính")];
    const fetchByIndices = vi.fn().mockResolvedValue([
      makeChunk(9, 4, 4, "Trước"),
      makeChunk(11, 5, 6, "Sau"),
    ]);

    const expanded = await expandNeighborChunks(seed, fetchByIndices, {
      topK: 1,
      maxChunks: 5,
      maxChars: 5000,
    });
    expect(fetchByIndices).toHaveBeenCalledWith([4, 6]);
    expect(expanded.map((c) => c.id)).toEqual([9, 10, 11]);

    // Trường hợp dữ liệu legacy: tất cả seed đều có chunk_index = 0
    const legacySeeds = [makeChunk(1, 1, 0), makeChunk(2, 3, 0)];
    const legacyFetch = vi.fn();
    const legacyResult = await expandNeighborChunks(legacySeeds, legacyFetch);
    expect(legacyFetch).not.toHaveBeenCalled();
    expect(legacyResult.map((c) => c.id)).toEqual([1, 2]);
  });

  it("analyzeChatQuery không gọi LLM ở lượt đầu, gọi khi có lịch sử và fallback an toàn khi lỗi", async () => {
    const callRewrite = vi.fn();

    const firstTurn = await analyzeChatQuery(
      "Tóm tắt các ý chính của tài liệu",
      [],
      callRewrite
    );
    expect(callRewrite).not.toHaveBeenCalled();
    expect(firstTurn).toEqual({
      standaloneQuery: "Tóm tắt các ý chính của tài liệu",
      intent: "overview",
    });

    callRewrite.mockResolvedValueOnce(
      JSON.stringify({
        standaloneQuery: "Ưu điểm của giao thức TCP là gì?",
        intent: "detail",
      })
    );
    const secondTurn = await analyzeChatQuery(
      "Ưu điểm của nó là gì?",
      [{ role: "user", content: "Giao thức TCP hoạt động thế nào?" }],
      callRewrite
    );
    expect(callRewrite).toHaveBeenCalledTimes(1);
    expect(secondTurn.standaloneQuery).toBe("Ưu điểm của giao thức TCP là gì?");
    expect(secondTurn.intent).toBe("detail");

    callRewrite.mockRejectedValueOnce(new Error("timeout"));
    const fallbackTurn = await analyzeChatQuery(
      "Giải thích thêm?",
      [{ role: "user", content: "Chương 1 nói gì?" }],
      callRewrite
    );
    expect(fallbackTurn).toEqual({
      standaloneQuery: "Giải thích thêm?",
      intent: "detail",
    });
  });
});
