import { Type, type Schema } from "@google/genai";
import { RAG_CONFIG } from "@/config/rag";
import { embedText, generateText } from "@/lib/gemini";
import { detectOverviewIntent, extractSearchKeywords } from "@/lib/rag/text";
import type { createServerSupabaseClient } from "@/lib/supabase/server";

type SupabaseClient = Awaited<ReturnType<typeof createServerSupabaseClient>>;

export interface RetrievedChunk {
  id: number;
  page: number;
  page_end: number | null;
  chunk_index: number;
  section_title: string | null;
  content: string;
  rrf_score?: number;
  vector_similarity?: number;
  fts_rank?: number;
}

export interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

export interface QueryAnalysis {
  standaloneQuery: string;
  intent: "detail" | "overview";
}

const REWRITE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    standaloneQuery: {
      type: Type.STRING,
      description:
        "Câu hỏi độc lập đầy đủ ngữ cảnh bằng tiếng Việt để tìm kiếm trong tài liệu",
    },
    intent: {
      type: Type.STRING,
      enum: ["detail", "overview"],
      description:
        "overview nếu người dùng muốn tóm tắt/tổng quan/mục lục toàn tài liệu; detail nếu hỏi ý cụ thể",
    },
  },
  required: ["standaloneQuery", "intent"],
};

// Chọn mẫu phân tầng trải đều từ đầu đến cuối danh sách đã sắp xếp, không trùng lặp
export function stratifiedSample<T extends { page: number; chunk_index?: number }>(
  items: T[],
  maxItems: number
): T[] {
  if (items.length <= maxItems || maxItems <= 0) {
    return items.slice(0, Math.max(0, maxItems));
  }
  if (maxItems === 1) {
    return [items[0]];
  }

  const picked: T[] = [];
  const used = new Set<number>();
  const lastIdx = items.length - 1;

  for (let i = 0; i < maxItems; i++) {
    let idx = Math.round((i * lastIdx) / (maxItems - 1));
    while (used.has(idx) && idx < lastIdx) idx++;
    while (used.has(idx) && idx > 0) idx--;
    if (!used.has(idx)) {
      used.add(idx);
      picked.push(items[idx]);
    }
  }

  return picked;
}

// Gộp kết quả Vector và Full-Text Search theo công thức Reciprocal Rank Fusion (RRF)
export function fuseHybridRrf(
  vectorHits: RetrievedChunk[],
  ftsHits: RetrievedChunk[],
  opts?: { k?: number; vectorWeight?: number; ftsWeight?: number; limit?: number }
): RetrievedChunk[] {
  const k = opts?.k ?? RAG_CONFIG.rrfK;
  const vectorWeight = opts?.vectorWeight ?? RAG_CONFIG.vectorWeight;
  const ftsWeight = opts?.ftsWeight ?? RAG_CONFIG.ftsWeight;
  const limit = opts?.limit ?? RAG_CONFIG.chatMatchCount;

  const map = new Map<number, RetrievedChunk & { _score: number }>();

  vectorHits.forEach((chunk, idx) => {
    const score = vectorWeight / (k + idx + 1);
    const prev = map.get(chunk.id);
    if (prev) {
      prev._score += score;
      prev.rrf_score = prev._score;
    } else {
      map.set(chunk.id, { ...chunk, _score: score, rrf_score: score });
    }
  });

  ftsHits.forEach((chunk, idx) => {
    const score = ftsWeight / (k + idx + 1);
    const prev = map.get(chunk.id);
    if (prev) {
      prev._score += score;
      prev.rrf_score = prev._score;
    } else {
      map.set(chunk.id, { ...chunk, _score: score, rrf_score: score });
    }
  });

  return Array.from(map.values())
    .sort((a, b) => b._score - a._score || a.page - b.page || a.chunk_index - b.chunk_index)
    .slice(0, limit)
    .map(({ _score, ...rest }) => ({ ...rest, rrf_score: _score }));
}

function trimByCharBudget(
  chunks: RetrievedChunk[],
  maxChunks: number,
  maxChars: number
): RetrievedChunk[] {
  const selected: RetrievedChunk[] = [];
  let totalChars = 0;

  for (const chunk of chunks) {
    if (selected.length >= maxChunks) break;
    if (selected.length > 0 && totalChars + chunk.content.length > maxChars) {
      continue;
    }
    selected.push(chunk);
    totalChars += chunk.content.length;
  }

  return selected.sort(
    (a, b) => a.page - b.page || a.chunk_index - b.chunk_index
  );
}

// Mở rộng ngữ cảnh lấy các đoạn liền kề (chunk_index ± 1) cho top kết quả, bảo vệ an toàn dữ liệu cũ
export async function expandNeighborChunks(
  seedChunks: RetrievedChunk[],
  fetchByIndices: (indices: number[]) => Promise<RetrievedChunk[]>,
  opts?: { topK?: number; maxChunks?: number; maxChars?: number }
): Promise<RetrievedChunk[]> {
  if (seedChunks.length === 0) return [];

  const topK = opts?.topK ?? RAG_CONFIG.chatNeighborTopK;
  const maxChunks = opts?.maxChunks ?? RAG_CONFIG.chatMaxChunks;
  const maxChars = opts?.maxChars ?? RAG_CONFIG.chatMaxChars;

  // Dữ liệu legacy trước migration 003 có mọi dòng chunk_index = 0: không mở rộng theo index để tránh kéo tràn
  const allZeroIndex =
    seedChunks.length > 1 && seedChunks.every((c) => c.chunk_index === 0);
  if (allZeroIndex) {
    return trimByCharBudget(seedChunks, maxChunks, maxChars);
  }

  const wanted = new Set<number>();
  const existingIndices = new Set(seedChunks.map((c) => c.chunk_index));

  for (const seed of seedChunks.slice(0, topK)) {
    if (seed.chunk_index > 0 && !existingIndices.has(seed.chunk_index - 1)) {
      wanted.add(seed.chunk_index - 1);
    }
    if (!existingIndices.has(seed.chunk_index + 1)) {
      wanted.add(seed.chunk_index + 1);
    }
  }

  const merged = new Map<number, RetrievedChunk>();
  for (const c of seedChunks) {
    merged.set(c.id, c);
  }

  if (wanted.size > 0) {
    const neighbors = await fetchByIndices(Array.from(wanted).sort((a, b) => a - b));
    // Nếu DB trả về quá nhiều dòng cho mỗi index (dấu hiệu dữ liệu cũ trùng chunk_index = 0), bỏ qua
    if (neighbors.length <= wanted.size * 2) {
      for (const n of neighbors) {
        if (!merged.has(n.id)) {
          merged.set(n.id, n);
        }
      }
    }
  }

  return trimByCharBudget(Array.from(merged.values()), maxChunks, maxChars);
}

// Phân tích và viết lại câu hỏi nối tiếp thành câu truy vấn độc lập; lượt đầu không tốn thêm lượt gọi LLM
export async function analyzeChatQuery(
  question: string,
  history: ChatHistoryItem[],
  callRewrite?: (args: {
    systemInstruction: string;
    prompt: string;
    responseSchema: Schema;
  }) => Promise<string>
): Promise<QueryAnalysis> {
  const cleanQuestion = question.trim();
  const heuristicIntent: QueryAnalysis["intent"] = detectOverviewIntent(
    cleanQuestion
  )
    ? "overview"
    : "detail";

  if (history.length === 0) {
    return { standaloneQuery: cleanQuestion, intent: heuristicIntent };
  }

  const rewriteFn =
    callRewrite ??
    ((args) =>
      generateText({
        systemInstruction: args.systemInstruction,
        prompt: args.prompt,
        responseSchema: args.responseSchema,
        temperature: RAG_CONFIG.rewriteTemperature,
      }));

  try {
    const recent = history
      .slice(-RAG_CONFIG.chatHistoryFetchLimit)
      .map((m) => `${m.role === "user" ? "Người dùng" : "Trợ lý"}: ${m.content}`)
      .join("\n");

    const systemInstruction = [
      "Bạn là bộ phân tích câu hỏi tìm kiếm tài liệu bằng tiếng Việt.",
      "Dựa vào lịch sử trò chuyện, hãy viết lại câu hỏi mới nhất thành một câu hỏi độc lập rõ nghĩa (thay thế các từ như 'nó', 'ý trên', 'phần đó' bằng đối tượng cụ thể).",
      "Nếu câu hỏi vốn đã rõ nghĩa thì giữ nguyên nội dung chính.",
      "Phân loại intent là 'overview' nếu hỏi tóm tắt/tổng quan/mục lục toàn tài liệu, ngược lại là 'detail'.",
    ].join("\n");

    const prompt = `Lịch sử gần nhất:\n${recent}\n\nCâu hỏi mới nhất: ${cleanQuestion}`;
    const raw = await rewriteFn({
      systemInstruction,
      prompt,
      responseSchema: REWRITE_RESPONSE_SCHEMA,
    });

    const parsed = JSON.parse(raw) as Partial<QueryAnalysis>;
    if (
      typeof parsed.standaloneQuery === "string" &&
      parsed.standaloneQuery.trim().length > 0
    ) {
      return {
        standaloneQuery: parsed.standaloneQuery.trim(),
        intent: parsed.intent === "overview" ? "overview" : "detail",
      };
    }
  } catch {
    // Fallback an toàn về câu hỏi gốc nếu bước viết lại gặp lỗi
  }

  return { standaloneQuery: cleanQuestion, intent: heuristicIntent };
}

// Truy xuất ngữ cảnh hỏi đáp theo ý định tổng quan hoặc chi tiết (Hybrid Search + Neighbor Expansion)
export async function retrieveForChat(params: {
  supabase: SupabaseClient;
  documentId: string;
  analysis: QueryAnalysis;
}): Promise<RetrievedChunk[]> {
  const { supabase, documentId, analysis } = params;

  if (analysis.intent === "overview") {
    const { data: meta, error } = await supabase
      .from("chunks")
      .select("id, page, page_end, chunk_index, section_title")
      .eq("document_id", documentId)
      .order("page", { ascending: true })
      .order("chunk_index", { ascending: true });

    if (error) {
      throw new Error("Không thể đọc mục lục nội dung tài liệu.");
    }

    const candidates = (meta ?? []) as Array<{
      id: number;
      page: number;
      page_end: number | null;
      chunk_index: number;
      section_title: string | null;
    }>;
    if (candidates.length === 0) return [];

    // Ưu tiên chunk đầu của các trang hoặc có tiêu đề mục
    const preferred = candidates.filter((c, idx) => {
      const prev = candidates[idx - 1];
      return !prev || prev.page !== c.page || Boolean(c.section_title);
    });
    const pickedIds = stratifiedSample(
      preferred.length > 0 ? preferred : candidates,
      RAG_CONFIG.overviewMaxChunks
    ).map((c) => c.id);

    const { data: rows, error: fetchError } = await supabase
      .from("chunks")
      .select("id, page, page_end, chunk_index, section_title, content")
      .in("id", pickedIds);

    if (fetchError) {
      throw new Error("Không thể tải nội dung tóm tắt tài liệu.");
    }

    return trimByCharBudget(
      (rows ?? []) as RetrievedChunk[],
      RAG_CONFIG.overviewMaxChunks,
      RAG_CONFIG.overviewMaxChars
    );
  }

  const queryVector = await embedText(analysis.standaloneQuery, "RETRIEVAL_QUERY");
  const keywords = extractSearchKeywords(analysis.standaloneQuery);

  const { data: matched, error: matchError } = await supabase.rpc(
    "match_chunks_hybrid",
    {
      query_embedding: `[${queryVector.join(",")}]`,
      query_keywords: keywords,
      target_document_id: documentId,
      match_count: RAG_CONFIG.chatMatchCount,
      min_similarity: RAG_CONFIG.chatMinSimilarity,
      rrf_k: RAG_CONFIG.rrfK,
      vector_weight: RAG_CONFIG.vectorWeight,
      fts_weight: RAG_CONFIG.ftsWeight,
    }
  );

  if (matchError) {
    throw new Error("Không thể tìm kiếm nội dung trong tài liệu.");
  }

  const seeds = (matched ?? []) as RetrievedChunk[];
  if (seeds.length === 0) return [];

  return expandNeighborChunks(seeds, async (indices) => {
    const { data: neighborRows } = await supabase
      .from("chunks")
      .select("id, page, page_end, chunk_index, section_title, content")
      .eq("document_id", documentId)
      .in("chunk_index", indices)
      .limit(RAG_CONFIG.chatMaxChunks * 2);

    return (neighborRows ?? []) as RetrievedChunk[];
  });
}

// Chọn các đoạn văn bản cho tạo đề: trải đều khoảng trang (không chủ đề) hoặc Hybrid Search trong khoảng trang (có chủ đề)
export async function selectQuizChunks(params: {
  supabase: SupabaseClient;
  documentId: string;
  startPage: number;
  endPage: number;
  topic?: string;
}): Promise<RetrievedChunk[]> {
  const { supabase, documentId, startPage, endPage, topic } = params;

  if (topic && topic.trim().length > 0) {
    const cleanTopic = topic.trim();
    const topicVector = await embedText(cleanTopic, "RETRIEVAL_QUERY");
    const keywords = extractSearchKeywords(cleanTopic);

    const { data: matched, error: matchError } = await supabase.rpc(
      "match_chunks_hybrid",
      {
        query_embedding: `[${topicVector.join(",")}]`,
        query_keywords: keywords,
        target_document_id: documentId,
        match_count: RAG_CONFIG.quizTopicMatchCount,
        min_page: startPage,
        max_page: endPage,
        min_similarity: RAG_CONFIG.quizTopicMinSimilarity,
        rrf_k: RAG_CONFIG.rrfK,
        vector_weight: RAG_CONFIG.vectorWeight,
        fts_weight: RAG_CONFIG.ftsWeight,
      }
    );

    if (matchError) {
      throw new Error("Không thể tìm đoạn văn bản theo chủ đề.");
    }

    const seeds = (matched ?? []) as RetrievedChunk[];
    if (seeds.length === 0) return [];

    return expandNeighborChunks(
      seeds,
      async (indices) => {
        const { data: neighborRows } = await supabase
          .from("chunks")
          .select("id, page, page_end, chunk_index, section_title, content")
          .eq("document_id", documentId)
          .gte("page", startPage)
          .lte("page", endPage)
          .in("chunk_index", indices)
          .limit(RAG_CONFIG.quizTopicMaxChunks * 2);

        return (neighborRows ?? []) as RetrievedChunk[];
      },
      {
        topK: 4,
        maxChunks: RAG_CONFIG.quizTopicMaxChunks,
        maxChars: RAG_CONFIG.quizMaxChars,
      }
    );
  }

  // Không nhập chủ đề: lấy danh sách nhẹ rồi lấy mẫu phân tầng trải đều toàn bộ khoảng trang
  const { data: meta, error: metaError } = await supabase
    .from("chunks")
    .select("id, page, page_end, chunk_index")
    .eq("document_id", documentId)
    .gte("page", startPage)
    .lte("page", endPage)
    .order("page", { ascending: true })
    .order("chunk_index", { ascending: true });

  if (metaError) {
    throw new Error("Không thể đọc nội dung trong khoảng trang đã chọn.");
  }

  const candidates = (meta ?? []) as Array<{
    id: number;
    page: number;
    page_end: number | null;
    chunk_index: number;
  }>;
  if (candidates.length === 0) return [];

  const pickedIds = stratifiedSample(
    candidates,
    RAG_CONFIG.quizRangeMaxChunks
  ).map((c) => c.id);

  const { data: rows, error: rowsError } = await supabase
    .from("chunks")
    .select("id, page, page_end, chunk_index, section_title, content")
    .in("id", pickedIds);

  if (rowsError) {
    throw new Error("Không thể đọc chi tiết nội dung trong khoảng trang đã chọn.");
  }

  return trimByCharBudget(
    (rows ?? []) as RetrievedChunk[],
    RAG_CONFIG.quizRangeMaxChunks,
    RAG_CONFIG.quizMaxChars
  );
}
