import { LIMITS } from "@/config/limits";
import { RAG_CONFIG } from "@/config/rag";
import type { ExtractedPage } from "@/lib/pdf/extract";
import { detectSectionTitle, stripRepeatedEdgeLines } from "@/lib/rag/text";

export interface TextChunk {
  page: number;
  pageEnd?: number;
  chunkIndex: number;
  sectionTitle: string | null;
  content: string;
}

function splitLongPiece(
  text: string,
  maxChars: number,
  overlapChars: number
): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const parts: string[] = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + maxChars, clean.length);
    if (end < clean.length) {
      const lastSpace = clean.lastIndexOf(" ", end);
      const lastNewline = clean.lastIndexOf("\n", end);
      const breakAt = Math.max(lastSpace, lastNewline);
      if (breakAt > start + Math.floor(maxChars * 0.5)) {
        end = breakAt;
      }
    }

    const slice = clean.slice(start, end).trim();
    if (slice) parts.push(slice);
    if (end >= clean.length) break;

    const nextStart = Math.max(0, end - overlapChars);
    start = nextStart > start ? nextStart : end;
  }

  return parts;
}

// Tách văn bản theo cấu trúc: đoạn văn -> dòng -> ranh giới câu -> khoảng trắng
function splitStructuredUnits(
  text: string,
  maxChars: number,
  overlapChars: number
): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];

  const paragraphs = clean
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const units: string[] = [];
  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      units.push(para);
      continue;
    }

    const lines = para
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    for (const line of lines) {
      if (line.length <= maxChars) {
        units.push(line);
        continue;
      }

      const sentences = line
        .split(/(?<=[.!?…])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);

      for (const sentence of sentences) {
        if (sentence.length <= maxChars) {
          units.push(sentence);
        } else {
          units.push(...splitLongPiece(sentence, maxChars, overlapChars));
        }
      }
    }
  }

  const chunks: string[] = [];
  let current = "";

  for (const unit of units) {
    if (!current) {
      current = unit;
      continue;
    }

    const separator = current.includes("\n") || unit.includes("\n") ? "\n\n" : " ";
    if (current.length + separator.length + unit.length <= maxChars) {
      current = `${current}${separator}${unit}`;
    } else {
      chunks.push(current);
      if (overlapChars > 0 && current.length > overlapChars) {
        const tail = current.slice(-overlapChars);
        const spaceIdx = tail.indexOf(" ");
        const cleanTail = spaceIdx >= 0 ? tail.slice(spaceIdx + 1).trim() : tail.trim();
        current =
          cleanTail && cleanTail.length + 1 + unit.length <= maxChars
            ? `${cleanTail} ${unit}`
            : unit;
      } else {
        current = unit;
      }
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

function extractLeadingContinuation(nextContent: string, budget: number): string {
  const clean = nextContent.replace(/\r\n/g, "\n").trim();
  if (!clean || budget <= 0) return "";

  const sentenceMatch = clean.match(/^[\s\S]{1,350}?[.!?…](?=\s|$)/);
  if (sentenceMatch && sentenceMatch[0].length <= budget) {
    return sentenceMatch[0].trim();
  }

  const firstPara = clean.split(/\n{2,}/)[0]?.trim() ?? "";
  if (firstPara && firstPara.length <= budget) {
    return firstPara;
  }

  if (clean.length <= budget) return clean;
  const cut = clean.slice(0, budget);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trim();
}

// Chia văn bản từng trang thành các đoạn có cấu trúc, giữ tiêu đề mục và nối cầu qua ranh giới trang
export function chunkPages(
  pages: ExtractedPage[],
  opts?: { maxChars?: number; overlapChars?: number }
): TextChunk[] {
  const maxChars = opts?.maxChars ?? LIMITS.chunkMaxChars;
  const overlapChars = opts?.overlapChars ?? LIMITS.chunkOverlapChars;
  const strippedPages = stripRepeatedEdgeLines(pages);
  const chunks: TextChunk[] = [];

  let activeSectionTitle: string | null = null;
  let chunkIndex = 0;

  for (let i = 0; i < strippedPages.length; i++) {
    const page = strippedPages[i];
    const clean = page.content.replace(/\r\n/g, "\n").trim();
    if (!clean) continue;

    const pieces = splitStructuredUnits(clean, maxChars, overlapChars);
    for (let pIdx = 0; pIdx < pieces.length; pIdx++) {
      let piece = pieces[pIdx];
      let pageEnd: number | undefined;

      // Cập nhật tiêu đề mục tuần tự qua từng đoạn để không gán nhầm mục sau cho đoạn trước
      let chunkSection = activeSectionTitle;
      for (const line of piece.split("\n")) {
        const detected = detectSectionTitle(line);
        if (detected) {
          activeSectionTitle = detected;
          chunkSection = detected;
        }
      }

      // Nối cầu qua ranh giới trang khi chunk cuối trang kết thúc giữa câu
      const isLastPieceOnPage = pIdx === pieces.length - 1;
      const endsWithIncompleteSentence = !/[.!?…:]$/.test(piece.trim());
      const nextPage = strippedPages[i + 1];

      if (isLastPieceOnPage && endsWithIncompleteSentence && nextPage) {
        const nextClean = nextPage.content.replace(/\r\n/g, "\n").trim();
        if (nextClean) {
          const remainingBudget = Math.min(
            RAG_CONFIG.crossPageBridgeMaxChars,
            maxChars - piece.length - 1
          );
          const continuation = extractLeadingContinuation(nextClean, remainingBudget);
          if (continuation) {
            piece = `${piece} ${continuation}`;
            pageEnd = nextPage.page;
          }
        }
      }

      chunks.push({
        page: page.page,
        ...(pageEnd ? { pageEnd } : {}),
        chunkIndex: chunkIndex++,
        sectionTitle: chunkSection ?? null,
        content: piece,
      });
    }
  }

  return chunks;
}
