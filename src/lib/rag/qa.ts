import { RAG_CONFIG } from "@/config/rag";
import type { ChatHistoryItem, RetrievedChunk } from "@/lib/rag/retriever";

export const ABSTENTION_TEXT = "Tài liệu không đề cập đến thông tin này.";

// Xây dựng prompt hỏi đáp RAG chống bịa, kèm lịch sử hội thoại gần nhất và nhãn [Trang X] / mục
export function buildQaPrompt(
  question: string,
  chunks: RetrievedChunk[],
  history: ChatHistoryItem[] = []
): { systemInstruction: string; prompt: string } {
  const systemInstruction = [
    "Bạn là trợ lý học tập chỉ trả lời bằng tiếng Việt có dấu.",
    "QUY TẮC BẮT BUỘC:",
    "1. CHỈ sử dụng thông tin có trong các đoạn trích tài liệu được cung cấp.",
    "2. KHÔNG tự suy diễn, KHÔNG dùng kiến thức bên ngoài, KHÔNG bịa thông tin.",
    `3. Nếu các đoạn trích không có thông tin để trả lời câu hỏi, hãy trả lời chính xác: "${ABSTENTION_TEXT}"`,
    "4. Khi trả lời có thông tin từ tài liệu, luôn ghi trích dẫn số trang dạng [Trang X] ngay sau ý tương ứng (chỉ dùng số trang có trong các đoạn trích được cung cấp).",
  ].join("\n");

  const contextText = chunks
    .map((c) => {
      const pageLabel =
        c.page_end && c.page_end > c.page
          ? `[Trang ${c.page}-${c.page_end}]`
          : `[Trang ${c.page}]`;
      const sectionLine = c.section_title ? ` (Mục: ${c.section_title})` : "";
      return `${pageLabel}${sectionLine}\n${c.content}`;
    })
    .join("\n\n---\n\n");

  const recentHistory = history
    .slice(-RAG_CONFIG.chatPromptHistoryLimit)
    .map((m) => `${m.role === "user" ? "Người dùng" : "Trợ lý"}: ${m.content}`)
    .join("\n");

  const historyBlock = recentHistory
    ? `Lịch sử trò chuyện gần đây:\n${recentHistory}\n\n`
    : "";

  const prompt = `${historyBlock}Các đoạn trích từ tài liệu:\n\n${contextText}\n\nCâu hỏi của người dùng: ${question}`;

  return { systemInstruction, prompt };
}

// Trích xuất danh sách số trang duy nhất, sắp xếp tăng dần từ các thẻ [Trang X] trong câu trả lời
export function parseCitations(answer: string): number[] {
  const matches = answer.matchAll(/\[Trang\s+(\d+)\]/gi);
  const pages = new Set<number>();

  for (const match of matches) {
    const num = Number.parseInt(match[1], 10);
    if (Number.isFinite(num) && num >= 1) {
      pages.add(num);
    }
  }

  return Array.from(pages).sort((a, b) => a - b);
}

// Hậu kiểm: xóa mọi thẻ [Trang X] không nằm trong các đoạn trích đã gửi vào prompt và ép rỗng khi từ chối
export function verifyCitations(
  answer: string,
  chunks: Pick<RetrievedChunk, "page" | "page_end">[]
): { answer: string; citations: number[] } {
  const trimmed = answer.trim();
  const normalizedRefusal = trimmed.normalize("NFC");
  if (!trimmed || /tài liệu không đề cập đến thông tin này/i.test(normalizedRefusal)) {
    return {
      answer: trimmed ? ABSTENTION_TEXT : "",
      citations: [],
    };
  }

  const allowedPages = new Set<number>();
  for (const c of chunks) {
    const end = c.page_end && c.page_end >= c.page ? c.page_end : c.page;
    for (let p = c.page; p <= end; p++) {
      allowedPages.add(p);
    }
  }

  const cleanedAnswer = trimmed
    .replace(/\[Trang\s+(\d+)\]/gi, (full, pageStr: string) => {
      const num = Number.parseInt(pageStr, 10);
      return allowedPages.has(num) ? full : "";
    })
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([.,;!?])/g, "$1")
    .trim();

  return {
    answer: cleanedAnswer,
    citations: parseCitations(cleanedAnswer),
  };
}
