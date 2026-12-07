import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import type { QuizQuestion } from "@/lib/quiz/schema";

const OPTION_LABELS = ["A", "B", "C", "D"];

// Xuất đề thi (có hoặc không kèm đáp án) ra file Word (.docx)
export async function exportExamToDocx(
  exam: { title: string; questions: QuizQuestion[] },
  includeAnswers: boolean
): Promise<Uint8Array> {
  const children: Paragraph[] = [
    new Paragraph({
      text: exam.title,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: includeAnswers
            ? "Phiên bản: Đề thi kèm đáp án & giải thích"
            : "Phiên bản: Đề thi (không đáp án)",
          italics: true,
          color: "64748B",
        }),
      ],
      spacing: { after: 240 },
    }),
  ];

  exam.questions.forEach((q, idx) => {
    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: `Câu ${idx + 1}: ${q.question}`,
            bold: true,
          }),
        ],
        spacing: { before: 160, after: 80 },
      })
    );

    q.options.forEach((opt, optIdx) => {
      children.push(
        new Paragraph({
          text: `${OPTION_LABELS[optIdx]}. ${opt}`,
          indent: { left: 360 },
          spacing: { after: 40 },
        })
      );
    });
  });

  if (includeAnswers) {
    children.push(
      new Paragraph({
        text: "ĐÁP ÁN & GIẢI THÍCH",
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 320, after: 120 },
      })
    );

    exam.questions.forEach((q, idx) => {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `Câu ${idx + 1}: Đáp án ${OPTION_LABELS[q.correct_index]} (Trang ${q.page}) — `,
              bold: true,
            }),
            new TextRun({ text: q.explanation }),
          ],
          spacing: { after: 80 },
        })
      );
    });
  }

  const doc = new Document({
    sections: [{ children }],
  });

  const buffer = await Packer.toBuffer(doc);
  return new Uint8Array(buffer);
}
