import { Type, type Schema } from "@google/genai";
import { z } from "zod";

// Schema tương thích ngược cho mỗi câu hỏi trắc nghiệm (đọc đề cũ & mới từ DB)
export const QuizQuestionSchema = z.object({
  question: z.string().trim().min(1, "Câu hỏi không được để trống"),
  options: z.tuple([
    z.string().trim().min(1),
    z.string().trim().min(1),
    z.string().trim().min(1),
    z.string().trim().min(1),
  ]),
  correct_index: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(1, "Cần có giải thích đáp án"),
  page: z.number().int().min(1),
  source_quote: z.string().trim().optional(),
});

export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

// Schema bắt buộc có bằng chứng trích dẫn nguyên văn khi Gemini sinh đề mới
export const GeneratedQuizQuestionSchema = QuizQuestionSchema.extend({
  source_quote: z
    .string()
    .trim()
    .min(15, "Trích dẫn bằng chứng phải dài ít nhất 15 ký tự")
    .max(200, "Trích dẫn bằng chứng tối đa 200 ký tự"),
});

export type GeneratedQuizQuestion = z.infer<typeof GeneratedQuizQuestionSchema>;

// Schema Structured Output truyền trực tiếp cho Gemini API
export const QUIZ_RESPONSE_SCHEMA: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      question: { type: Type.STRING },
      options: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        minItems: "4",
        maxItems: "4",
      },
      correct_index: { type: Type.INTEGER },
      explanation: { type: Type.STRING },
      page: { type: Type.INTEGER },
      source_quote: {
        type: Type.STRING,
        description:
          "Trích nguyên văn 15-200 ký tự từ đúng trang page chứng minh đáp án đúng",
      },
    },
    required: [
      "question",
      "options",
      "correct_index",
      "explanation",
      "page",
      "source_quote",
    ],
  },
};

export const QuizSettingsSchema = z
  .object({
    startPage: z.number().int().min(1),
    endPage: z.number().int().min(1),
    count: z.number().int().min(1).max(30),
    difficulty: z.enum(["de", "trung_binh", "kho"]),
    topic: z.string().trim().max(200).optional(),
  })
  .refine((v) => v.endPage >= v.startPage, {
    message: "Trang kết thúc phải lớn hơn hoặc bằng trang bắt đầu.",
  });

export type QuizSettings = z.infer<typeof QuizSettingsSchema>;

export function parseRawJsonArray(rawText: string): unknown[] {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("Phản hồi từ AI không phải JSON hợp lệ.");
  }

  if (!Array.isArray(parsed)) {
    throw new Error("Phản hồi từ AI phải là một mảng JSON câu hỏi.");
  }
  return parsed;
}
