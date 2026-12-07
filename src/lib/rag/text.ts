import { RAG_CONFIG } from "@/config/rag";
import type { ExtractedPage } from "@/lib/pdf/extract";

const VIETNAMESE_STOPWORDS = new Set([
  "là",
  "và",
  "của",
  "cho",
  "trong",
  "với",
  "các",
  "những",
  "một",
  "hai",
  "ba",
  "được",
  "tại",
  "từ",
  "đến",
  "về",
  "như",
  "thế",
  "nào",
  "gì",
  "ai",
  "đâu",
  "khi",
  "này",
  "đó",
  "kia",
  "đây",
  "nếu",
  "thì",
  "mà",
  "vì",
  "nên",
  "do",
  "bởi",
  "hay",
  "hoặc",
  "nhưng",
  "còn",
  "đã",
  "đang",
  "sẽ",
  "có",
  "không",
  "chưa",
  "rồi",
  "cũng",
  "rất",
  "lại",
  "vào",
  "ra",
  "lên",
  "xuống",
  "theo",
  "trên",
  "dưới",
  "sau",
  "trước",
  "giữa",
  "bằng",
  "qua",
  "để",
  "làm",
  "vậy",
  "sao",
  "bao",
  "nhiêu",
  "nêu",
  "hãy",
  "biết",
  "giải",
  "thích",
  "trình",
  "bày",
  "tài",
  "liệu",
  "trang",
  "đoạn",
  "phần",
  "câu",
  "hỏi",
]);

const OVERVIEW_PATTERNS = [
  /tóm\s+tắt/i,
  /tổng\s+quan/i,
  /ý\s+chính/i,
  /nội\s+dung\s+chính/i,
  /mục\s+lục/i,
  /bố\s+cục/i,
  /toàn\s+bộ\s+tài\s+liệu/i,
  /tài\s+liệu\s+(này\s+)?(nói|viết|trình\s+bày)\s+về\s+gì/i,
  /những\s+chương\s+nào/i,
  /khái\s+quát/i,
];

function normalizeEdgeSignature(line: string): string {
  return line
    .normalize("NFC")
    .trim()
    .replace(/\d+/g, "#")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

// Loại bỏ dòng header/footer lặp lại trên >= 60% số trang với tài liệu đủ dài
export function stripRepeatedEdgeLines(
  pages: ExtractedPage[]
): ExtractedPage[] {
  if (pages.length < RAG_CONFIG.edgeStripMinPages) {
    return pages;
  }

  const splitPages = pages.map((p) => ({
    page: p.page,
    lines: p.content.replace(/\r\n/g, "\n").split("\n"),
  }));

  const signaturePageCount = new Map<string, number>();

  for (const p of splitPages) {
    const nonEmpty = p.lines
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (nonEmpty.length === 0) continue;

    const topCount = nonEmpty.length > 4 ? 2 : 1;
    const bottomCount = nonEmpty.length > 4 ? 2 : nonEmpty.length > 1 ? 1 : 0;
    const candidates = [
      ...nonEmpty.slice(0, topCount),
      ...nonEmpty.slice(nonEmpty.length - bottomCount),
    ];
    const seenOnPage = new Set<string>();

    for (const line of candidates) {
      if (line.length >= RAG_CONFIG.edgeLineMaxChars) continue;
      const sig = normalizeEdgeSignature(line);
      if (sig && !seenOnPage.has(sig)) {
        seenOnPage.add(sig);
        signaturePageCount.set(sig, (signaturePageCount.get(sig) ?? 0) + 1);
      }
    }
  }

  const minPages = Math.ceil(pages.length * RAG_CONFIG.edgeStripRatio);
  const repeated = new Set<string>();
  for (const [sig, count] of signaturePageCount.entries()) {
    if (count >= minPages) {
      repeated.add(sig);
    }
  }

  if (repeated.size === 0) return pages;

  return splitPages.map((p) => {
    const lines = [...p.lines];
    const nonEmptyCount = lines.filter((l) => l.trim().length > 0).length;
    const topLimit = nonEmptyCount > 4 ? 2 : 1;
    const bottomLimit = nonEmptyCount > 4 ? 2 : nonEmptyCount > 1 ? 1 : 0;

    // Xóa ở đầu trang và cuối trang theo đúng số dòng rìa đã xét
    let topChecked = 0;
    for (let i = 0; i < lines.length && topChecked < topLimit; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      topChecked++;
      if (
        trimmed.length < RAG_CONFIG.edgeLineMaxChars &&
        repeated.has(normalizeEdgeSignature(trimmed))
      ) {
        lines[i] = "";
      }
    }

    let bottomChecked = 0;
    for (let i = lines.length - 1; i >= 0 && bottomChecked < bottomLimit; i--) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;
      bottomChecked++;
      if (
        trimmed.length < RAG_CONFIG.edgeLineMaxChars &&
        repeated.has(normalizeEdgeSignature(trimmed))
      ) {
        lines[i] = "";
      }
    }

    return {
      page: p.page,
      content: lines.join("\n").trim(),
    };
  });
}

// Nhận diện tiêu đề mục học thuật tiếng Việt (Chương, Phần, Bài, Mục, Điều, đánh số, chữ in hoa ngắn)
export function detectSectionTitle(line: string): string | null {
  const trimmed = line.normalize("NFC").trim().replace(/\s+/g, " ");
  if (trimmed.length < 3 || trimmed.length > 90) return null;
  if (/[,;.!?…]$/.test(trimmed)) return null;

  if (
    /^(chương|phần|bài|mục|điều)\s+([ivxlcdm]+|\d+)(\b|[:.\s-])/i.test(trimmed)
  ) {
    return trimmed;
  }

  if (/^(\d+(\.\d+){1,3}\.?|\d+\.|[IVXLCDM]+\.)\s+\S+/.test(trimmed)) {
    return trimmed;
  }

  // Dòng chữ in hoa ngắn (ví dụ: "TỔNG QUAN HỆ THỐNG")
  const letters = trimmed.replace(/[^a-zA-ZÀ-ỹ]/g, "");
  if (
    letters.length >= 4 &&
    letters === letters.toUpperCase() &&
    letters !== letters.toLowerCase()
  ) {
    return trimmed;
  }

  return null;
}

// Chuẩn hóa chuỗi tiếng Việt để đối chiếu câu chữ (NFC, chữ thường, bỏ dấu câu, gộp khoảng trắng)
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Tách từ khóa sạch cho FTS tiếng Việt, loại bỏ hư từ và giữ lại thuật ngữ/con số quan trọng
export function extractSearchKeywords(
  text: string,
  maxKeywords: number = RAG_CONFIG.maxSearchKeywords
): string[] {
  const rawTokens = text
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

  const scored = new Map<string, { score: number; order: number }>();

  rawTokens.forEach((raw, idx) => {
    const lower = raw.toLowerCase();
    if (VIETNAMESE_STOPWORDS.has(lower)) return;

    const hasDigit = /\d/.test(raw);
    const hasUpper = raw !== lower;
    if (lower.length < 2 && !hasDigit) return;

    const score = lower.length + (hasDigit ? 5 : 0) + (hasUpper ? 3 : 0);
    const prev = scored.get(lower);
    if (!prev || score > prev.score) {
      scored.set(lower, { score, order: prev?.order ?? idx });
    }
  });

  return Array.from(scored.entries())
    .sort((a, b) => b[1].score - a[1].score || a[1].order - b[1].order)
    .slice(0, maxKeywords)
    .map(([word]) => word);
}

// Phân loại nhanh ý định câu hỏi tổng quan hay hỏi chi tiết
export function detectOverviewIntent(question: string): boolean {
  const normalized = question.normalize("NFC").trim();
  if (!normalized) return false;
  return OVERVIEW_PATTERNS.some((pattern) => pattern.test(normalized));
}
