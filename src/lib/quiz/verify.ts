import { RAG_CONFIG } from "@/config/rag";
import { normalizeForMatch } from "@/lib/rag/text";
import type { RetrievedChunk } from "@/lib/rag/retriever";
import {
  GeneratedQuizQuestionSchema,
  type GeneratedQuizQuestion,
} from "@/lib/quiz/schema";

// Tính độ tương đồng Jaccard theo tập từ giữa hai câu hỏi để chống trùng ý
export function questionJaccardSimilarity(a: string, b: string): number {
  const setA = new Set(normalizeForMatch(a).split(" ").filter(Boolean));
  const setB = new Set(normalizeForMatch(b).split(" ").filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// Kiểm tra source_quote có thực sự xuất hiện trong nội dung trang tương ứng (cho phép khác ngắt dòng/dấu câu nhẹ)
export function verifySourceQuote(
  quote: string,
  pageTexts: string[],
  threshold: number = RAG_CONFIG.quizQuoteMatchThreshold
): boolean {
  const normQuote = normalizeForMatch(quote);
  if (!normQuote) return false;
  const quoteWords = normQuote.split(" ").filter(Boolean);
  if (quoteWords.length === 0) return false;

  for (const rawPageText of pageTexts) {
    const normPage = normalizeForMatch(rawPageText);
    if (!normPage) continue;

    if (normPage.includes(normQuote)) {
      return true;
    }

    const pageWords = normPage.split(" ").filter(Boolean);
    if (pageWords.length === 0) continue;

    // So khớp theo cửa sổ trượt gọn bảo toàn thứ tự từ
    const windowSize = Math.min(
      pageWords.length,
      Math.max(quoteWords.length + 8, Math.ceil(quoteWords.length * 1.5))
    );

    for (let start = 0; start <= pageWords.length - Math.min(pageWords.length, quoteWords.length); start++) {
      const end = Math.min(pageWords.length, start + windowSize);
      let qIdx = 0;
      for (let pIdx = start; pIdx < end && qIdx < quoteWords.length; pIdx++) {
        if (pageWords[pIdx] === quoteWords[qIdx]) {
          qIdx++;
        }
      }
      if (qIdx / quoteWords.length >= threshold) {
        return true;
      }
    }
  }

  return false;
}

// Kiểm chứng từng câu hỏi trong lô theo 4 lớp: schema & trang hợp lệ, 4 đáp án khác nhau, chống trùng Jaccard, source_quote khớp gốc
export function verifyQuizBatch(
  candidates: unknown[],
  opts: {
    chunks: Pick<RetrievedChunk, "page" | "page_end" | "content">[];
    startPage: number;
    endPage: number;
    existingQuestions: string[];
  }
): {
  accepted: GeneratedQuizQuestion[];
  rejected: { index: number; reason: string }[];
} {
  const pageTextMap = new Map<number, string[]>();
  for (const chunk of opts.chunks) {
    const end = chunk.page_end && chunk.page_end >= chunk.page ? chunk.page_end : chunk.page;
    for (let p = chunk.page; p <= end; p++) {
      const list = pageTextMap.get(p) ?? [];
      list.push(chunk.content);
      pageTextMap.set(p, list);
    }
  }

  const accepted: GeneratedQuizQuestion[] = [];
  const rejected: { index: number; reason: string }[] = [];
  const seenQuestions = [...opts.existingQuestions];

  candidates.forEach((item, index) => {
    const parsed = GeneratedQuizQuestionSchema.safeParse(item);
    if (!parsed.success) {
      rejected.push({
        index,
        reason: parsed.error.issues[0]?.message ?? "Sai cấu trúc câu hỏi",
      });
      return;
    }

    const q = parsed.data;
    if (q.page < opts.startPage || q.page > opts.endPage) {
      rejected.push({
        index,
        reason: `Trang ${q.page} nằm ngoài khoảng trang [${opts.startPage}, ${opts.endPage}]`,
      });
      return;
    }

    const pageTexts = pageTextMap.get(q.page);
    if (!pageTexts || pageTexts.length === 0) {
      rejected.push({
        index,
        reason: `Trang ${q.page} không có trong các đoạn tài liệu được cung cấp`,
      });
      return;
    }

    const normalizedOptions = q.options.map((opt) =>
      opt.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim()
    );
    if (new Set(normalizedOptions).size < 4) {
      rejected.push({
        index,
        reason: "Có phương án trả lời bị trùng nhau",
      });
      return;
    }

    const isDuplicate = seenQuestions.some(
      (prev) =>
        questionJaccardSimilarity(prev, q.question) >=
        RAG_CONFIG.quizJaccardThreshold
    );
    if (isDuplicate) {
      rejected.push({
        index,
        reason: "Câu hỏi bị trùng hoặc gần trùng với câu đã có",
      });
      return;
    }

    if (!verifySourceQuote(q.source_quote, pageTexts)) {
      rejected.push({
        index,
        reason: `Trích dẫn source_quote không khớp với nội dung trên trang ${q.page}`,
      });
      return;
    }

    accepted.push(q);
    seenQuestions.push(q.question);
  });

  return { accepted, rejected };
}
