import type { Schema } from "@google/genai";
import { RAG_CONFIG } from "@/config/rag";
import type { RetrievedChunk } from "@/lib/rag/retriever";
import {
  QUIZ_RESPONSE_SCHEMA,
  parseRawJsonArray,
  type GeneratedQuizQuestion,
  type QuizSettings,
} from "@/lib/quiz/schema";
import { verifyQuizBatch } from "@/lib/quiz/verify";

const DIFFICULTY_LABEL: Record<QuizSettings["difficulty"], string> = {
  de: "Dễ (nhận biết, ghi nhớ khái niệm cơ bản)",
  trung_binh: "Trung bình (thông hiểu, vận dụng ngắn)",
  kho: "Khó (phân tích, so sánh, suy luận từ nhiều ý)",
};

// Gọi model sinh đề trắc nghiệm kèm source_quote, kiểm chứng bằng code và sửa chọn lọc tối đa 2 lần cho các câu lỗi
export async function generateQuizWithRetry(
  params: {
    chunks: Pick<RetrievedChunk, "page" | "page_end" | "content">[];
    settings: QuizSettings;
    existingQuestions: string[];
  },
  callModel: (args: {
    systemInstruction: string;
    prompt: string;
    responseSchema?: Schema;
  }) => Promise<string>
): Promise<GeneratedQuizQuestion[]> {
  const { chunks, settings, existingQuestions } = params;

  const systemInstruction = [
    "Bạn là chuyên gia ra đề trắc nghiệm bằng tiếng Việt có dấu.",
    "CHỈ trả về một mảng JSON hợp lệ (không thêm chữ giải thích bên ngoài).",
    "Mỗi phần tử có đúng 6 trường: question (string), options (mảng đúng 4 chuỗi khác nhau), correct_index (0..3), explanation (string), page (số nguyên), source_quote (trích nguyên văn 15-200 ký tự từ đúng trang page để chứng minh đáp án đúng).",
    `Mọi câu hỏi PHẢI dựa trên nội dung tài liệu được cung cấp và có page nằm trong khoảng [${settings.startPage}, ${settings.endPage}].`,
    "Các đáp án sai phải hợp lý, không quá lộ liễu; không trùng lặp câu hỏi.",
  ].join("\n");

  const contextText = chunks
    .map((c) => {
      const label =
        c.page_end && c.page_end > c.page
          ? `[Trang ${c.page}-${c.page_end}]`
          : `[Trang ${c.page}]`;
      return `${label}\n${c.content}`;
    })
    .join("\n\n---\n\n");

  const accepted: GeneratedQuizQuestion[] = [];
  let lastError = "Lỗi không xác định";
  let repairReasons: string[] = [];
  const totalAttempts = 1 + RAG_CONFIG.quizMaxRepairAttempts;

  for (let attempt = 0; attempt < totalAttempts; attempt++) {
    const remaining = settings.count - accepted.length;
    if (remaining <= 0) break;

    const avoidList = [
      ...existingQuestions,
      ...accepted.map((q) => q.question),
    ];
    const avoidText =
      avoidList.length > 0
        ? `\n\nTRÁNH lặp lại các câu hỏi đã có:\n- ${avoidList.join("\n- ")}`
        : "";

    const repairNote =
      attempt > 0 && repairReasons.length > 0
        ? `\n\nLần thử trước có lỗi cần khắc phục: ${repairReasons.join("; ")}. Hãy tạo bổ sung đúng ${remaining} câu hỏi mới đạt chuẩn, có source_quote trích nguyên văn từ tài liệu.`
        : attempt > 0
          ? `\n\nLần thử trước bị lỗi: ${lastError}. Hãy sửa lại và chỉ trả về mảng JSON hợp lệ đúng ${remaining} câu.`
          : "";

    const prompt = [
      `Hãy tạo đúng ${remaining} câu hỏi trắc nghiệm từ các đoạn tài liệu dưới đây.`,
      `Khoảng trang: từ trang ${settings.startPage} đến trang ${settings.endPage}.`,
      `Độ khó: ${DIFFICULTY_LABEL[settings.difficulty]}.`,
      settings.topic ? `Chủ đề tập trung: ${settings.topic}.` : "",
      avoidText,
      repairNote,
      `\nNội dung tài liệu:\n${contextText}`,
    ]
      .filter(Boolean)
      .join("\n");

    const raw = await callModel({
      systemInstruction,
      prompt,
      responseSchema: QUIZ_RESPONSE_SCHEMA,
    });

    try {
      const parsedArray = parseRawJsonArray(raw);
      const { accepted: batchAccepted, rejected } = verifyQuizBatch(
        parsedArray,
        {
          chunks,
          startPage: settings.startPage,
          endPage: settings.endPage,
          existingQuestions: avoidList,
        }
      );

      for (const q of batchAccepted) {
        if (accepted.length < settings.count) {
          accepted.push(q);
        }
      }

      if (accepted.length >= settings.count) {
        return accepted.slice(0, settings.count);
      }

      repairReasons = rejected.map((r) => `Câu #${r.index + 1}: ${r.reason}`);
      lastError =
        repairReasons[0] ??
        `Mới đạt ${accepted.length}/${settings.count} câu hỏi hợp lệ.`;
    } catch (err) {
      repairReasons = [];
      lastError = err instanceof Error ? err.message : "JSON không hợp lệ";
    }
  }

  throw new Error(
    `AI trả về đề thi chưa đạt kiểm chứng sau ${totalAttempts} lần thử (${lastError}). Vui lòng thử lại.`
  );
}
