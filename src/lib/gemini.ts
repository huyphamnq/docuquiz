import "server-only";
import { GoogleGenAI, type Schema } from "@google/genai";

export type EmbedTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

// Khởi tạo Gemini client lười (lazy) chỉ trên server để tránh lỗi khi build nếu chưa điền key
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "Chưa cấu hình biến môi trường GEMINI_API_KEY ở phía server."
    );
  }
  return new GoogleGenAI({ apiKey });
}

function isRetryableGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return (
    msg.includes("429") ||
    msg.includes("503") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("UNAVAILABLE")
  );
}

// Ghép tiền tố [Mục: ...] vào chuỗi đưa đi tạo embedding mà không làm bẩn nội dung hiển thị
export function buildEmbeddingInput(
  content: string,
  sectionTitle?: string | null
): string {
  const title = sectionTitle?.trim();
  return title ? `[Mục: ${title}]\n${content}` : content;
}

// Tạo vector embedding 768 chiều cho một đoạn văn bản bằng model gemini-embedding-001
export async function embedText(
  text: string,
  taskType?: EmbedTaskType
): Promise<number[]> {
  const ai = getGeminiClient();
  const res = await ai.models.embedContent({
    model: "gemini-embedding-001",
    contents: text,
    config: {
      outputDimensionality: 768,
      ...(taskType ? { taskType } : {}),
    },
  });

  const values = res.embeddings?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error("Không nhận được vector embedding từ Gemini API.");
  }
  return values;
}

// Tạo vector embedding cho nhiều đoạn văn bản theo từng lô nhỏ, tự thử lại khi gặp lỗi tạm thời 429/503
export async function embedBatch(
  texts: string[],
  taskType?: EmbedTaskType,
  opts?: { maxRetries?: number; retryDelayMs?: number }
): Promise<number[][]> {
  const ai = getGeminiClient();
  const results: number[][] = [];
  const batchSize = 10;
  const maxRetries = opts?.maxRetries ?? 2;
  const retryDelayMs = opts?.retryDelayMs ?? 800;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const res = await ai.models.embedContent({
          model: "gemini-embedding-001",
          contents: batch,
          config: {
            outputDimensionality: 768,
            ...(taskType ? { taskType } : {}),
          },
        });

        const embeddings = res.embeddings ?? [];
        if (embeddings.length !== batch.length) {
          throw new Error(
            "Số lượng vector trả về không khớp với số đoạn văn bản."
          );
        }
        for (const item of embeddings) {
          if (!item.values) {
            throw new Error("Vector embedding trả về bị rỗng.");
          }
          results.push(item.values);
        }
        break;
      } catch (err) {
        if (attempt < maxRetries && isRetryableGeminiError(err)) {
          await new Promise((r) =>
            setTimeout(r, retryDelayMs * Math.pow(2, attempt))
          );
          continue;
        }
        throw err;
      }
    }
  }

  return results;
}

// Sinh nội dung văn bản hoặc Structured Output JSON bằng model gemini-2.5-flash
export async function generateText(params: {
  systemInstruction: string;
  prompt: string;
  jsonMode?: boolean;
  responseSchema?: Schema;
  temperature?: number;
}): Promise<string> {
  const ai = getGeminiClient();
  const useJson = Boolean(params.jsonMode || params.responseSchema);

  const res = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: params.prompt,
    config: {
      systemInstruction: params.systemInstruction,
      ...(typeof params.temperature === "number"
        ? { temperature: params.temperature }
        : {}),
      ...(useJson ? { responseMimeType: "application/json" } : {}),
      ...(params.responseSchema
        ? { responseSchema: params.responseSchema }
        : {}),
    },
  });

  return res.text ?? "";
}
