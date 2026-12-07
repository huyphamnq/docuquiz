import fs from "node:fs";
import path from "node:path";
import { PDFDocument, type PDFFont, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { QuizQuestion } from "@/lib/quiz/schema";

const OPTION_LABELS = ["A", "B", "C", "D"];

// Chia dòng tự động theo bề rộng tối đa để không tràn lề A4
function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

// Xuất đề thi (có hoặc không kèm đáp án) ra file PDF hỗ trợ đầy đủ dấu tiếng Việt
export async function exportExamToPdf(
  exam: { title: string; questions: QuizQuestion[] },
  includeAnswers: boolean
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const regularBytes = fs.readFileSync(
    path.join(process.cwd(), "public/fonts/NotoSans-Regular.ttf")
  );
  const boldBytes = fs.readFileSync(
    path.join(process.cwd(), "public/fonts/NotoSans-Bold.ttf")
  );

  const regularFont = await pdfDoc.embedFont(regularBytes);
  const boldFont = await pdfDoc.embedFont(boldBytes);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const margin = 50;
  const maxWidth = pageWidth - margin * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  function drawLines(
    text: string,
    font: PDFFont,
    fontSize: number,
    lineHeight: number,
    color = rgb(0.1, 0.12, 0.16)
  ) {
    const lines = wrapText(text, font, fontSize, maxWidth);
    for (const line of lines) {
      if (y - lineHeight < margin) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = pageHeight - margin;
      }
      page.drawText(line, { x: margin, y, size: fontSize, font, color });
      y -= lineHeight;
    }
  }

  drawLines(exam.title, boldFont, 16, 22);
  drawLines(
    includeAnswers
      ? "Phiên bản: Đề thi kèm đáp án & giải thích"
      : "Phiên bản: Đề thi (không đáp án)",
    regularFont,
    10,
    16,
    rgb(0.4, 0.45, 0.52)
  );
  y -= 10;

  exam.questions.forEach((q, idx) => {
    drawLines(`Câu ${idx + 1}: ${q.question}`, boldFont, 11, 16);
    q.options.forEach((opt, optIdx) => {
      drawLines(
        `   ${OPTION_LABELS[optIdx]}. ${opt}`,
        regularFont,
        10.5,
        15
      );
    });
    y -= 6;
  });

  if (includeAnswers) {
    y -= 10;
    drawLines("ĐÁP ÁN & GIẢI THÍCH", boldFont, 13, 20);
    exam.questions.forEach((q, idx) => {
      drawLines(
        `Câu ${idx + 1}: Đáp án ${OPTION_LABELS[q.correct_index]} (Trang ${q.page}) — ${q.explanation}`,
        regularFont,
        10.5,
        15
      );
      y -= 4;
    });
  }

  return pdfDoc.save();
}
