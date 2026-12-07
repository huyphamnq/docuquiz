import { describe, it, expect, vi, beforeEach } from "vitest";
import { Type } from "@google/genai";

const embedContentMock = vi.fn();
const generateContentMock = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = {
        embedContent: embedContentMock,
        generateContent: generateContentMock,
      };
    },
  };
});

import {
  buildEmbeddingInput,
  embedText,
  embedBatch,
  generateText,
} from "@/lib/gemini";

describe("Gemini RAG helpers", () => {
  beforeEach(() => {
    process.env.GEMINI_API_KEY = "test-key";
    embedContentMock.mockReset();
    generateContentMock.mockReset();
  });

  it("buildEmbeddingInput ghép tiền tố [Mục: ...] khi có sectionTitle", () => {
    expect(buildEmbeddingInput("Nội dung đoạn", "Chương 1")).toBe(
      "[Mục: Chương 1]\nNội dung đoạn"
    );
    expect(buildEmbeddingInput("Nội dung đoạn", null)).toBe("Nội dung đoạn");
  });

  it("embedText truyền taskType và outputDimensionality 768", async () => {
    embedContentMock.mockResolvedValueOnce({
      embeddings: [{ values: [0.1, 0.2] }],
    });

    const vec = await embedText("TCP là gì?", "RETRIEVAL_QUERY");
    expect(vec).toEqual([0.1, 0.2]);
    expect(embedContentMock).toHaveBeenCalledWith({
      model: "gemini-embedding-001",
      contents: "TCP là gì?",
      config: {
        outputDimensionality: 768,
        taskType: "RETRIEVAL_QUERY",
      },
    });
  });

  it("embedBatch tự động retry với backoff khi gặp lỗi 429/503 và thành công", async () => {
    embedContentMock
      .mockRejectedValueOnce(new Error("429 RESOURCE_EXHAUSTED"))
      .mockResolvedValueOnce({
        embeddings: [{ values: [1, 2] }, { values: [3, 4] }],
      });

    const vecs = await embedBatch(["đoạn 1", "đoạn 2"], "RETRIEVAL_DOCUMENT", {
      maxRetries: 2,
      retryDelayMs: 1,
    });

    expect(embedContentMock).toHaveBeenCalledTimes(2);
    expect(vecs).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });

  it("generateText truyền temperature và responseSchema kèm responseMimeType JSON", async () => {
    generateContentMock.mockResolvedValueOnce({ text: '{"ok":true}' });
    const schema = { type: Type.OBJECT };

    const out = await generateText({
      systemInstruction: "sys",
      prompt: "user",
      temperature: 0.15,
      responseSchema: schema,
    });

    expect(out).toBe('{"ok":true}');
    expect(generateContentMock).toHaveBeenCalledWith({
      model: "gemini-2.5-flash",
      contents: "user",
      config: {
        systemInstruction: "sys",
        temperature: 0.15,
        responseMimeType: "application/json",
        responseSchema: schema,
      },
    });
  });
});
