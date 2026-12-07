import { extractText } from "unpdf";
import { LIMITS } from "@/config/limits";

export interface ExtractedPage {
  page: number;
  content: string;
}

// Kiểm tra số trang và lượng chữ trích xuất được để phát hiện PDF quá dài hoặc PDF scan không có chữ
export function validateExtractedPages(
  totalPages: number,
  pages: ExtractedPage[]
): void {
  if (totalPages > LIMITS.maxPages) {
    throw new Error(
      `Tài liệu có ${totalPages} trang, vượt quá giới hạn tối đa ${LIMITS.maxPages} trang.`
    );
  }

  const nonWhitespaceChars = pages
    .map((p) => p.content.replace(/\s+/g, ""))
    .join("").length;

  if (nonWhitespaceChars < LIMITS.minExtractedChars) {
    throw new Error(
      "Không tìm thấy văn bản trong PDF. Có thể đây là file PDF bản scan (dạng ảnh) chưa hỗ trợ ở phiên bản hiện tại."
    );
  }
}

// Trích xuất nội dung chữ theo từng trang, giữ nguyên số trang và chuẩn hóa Unicode tiếng Việt (NFC)
export async function extractPdfPages(data: Uint8Array): Promise<{
  totalPages: number;
  pages: ExtractedPage[];
}> {
  const { totalPages, text } = await extractText(data, { mergePages: false });
  const rawPages = Array.isArray(text) ? text : [String(text ?? "")];

  const pages: ExtractedPage[] = rawPages.map((raw, idx) => ({
    page: idx + 1,
    content: String(raw ?? "").normalize("NFC").trim(),
  }));

  validateExtractedPages(totalPages, pages);

  return { totalPages, pages };
}
