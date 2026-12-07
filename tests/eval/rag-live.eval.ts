import { describe, it, expect, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("server-only", () => ({}));

import { chunkPages } from "@/lib/rag/chunker";
import { extractSearchKeywords, normalizeForMatch } from "@/lib/rag/text";
import { buildEmbeddingInput, embedBatch, embedText, generateText } from "@/lib/gemini";
import {
  analyzeChatQuery,
  fuseHybridRrf,
  stratifiedSample,
  type RetrievedChunk,
} from "@/lib/rag/retriever";
import { ABSTENTION_TEXT, buildQaPrompt, verifyCitations } from "@/lib/rag/qa";
import { generateQuizWithRetry } from "@/lib/quiz/generator";
import { verifyQuizBatch } from "@/lib/quiz/verify";
import { RAG_CONFIG } from "@/config/rag";
import evalSample from "../fixtures/eval-sample.json";

function loadGeminiKeyFromEnvLocal() {
  if (process.env.GEMINI_API_KEY) return;
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\s*GEMINI_API_KEY\s*=\s*(.+)\s*$/);
    if (match) {
      process.env.GEMINI_API_KEY = match[1].replace(/^["']|["']$/g, "");
      break;
    }
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA === 0 || normB === 0 ? 0 : dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function retrieveInMemoryHybrid(
  query: string,
  queryVec: number[],
  indexedChunks: Array<RetrievedChunk & { embedding: number[] }>
): RetrievedChunk[] {
  const vectorHits = indexedChunks
    .map((c) => ({
      ...c,
      vector_similarity: cosineSimilarity(queryVec, c.embedding),
    }))
    .filter((c) => (c.vector_similarity ?? 0) >= RAG_CONFIG.chatMinSimilarity)
    .sort((a, b) => (b.vector_similarity ?? 0) - (a.vector_similarity ?? 0));

  const keywords = extractSearchKeywords(query);
  const ftsHits = indexedChunks
    .map((c) => {
      const hay = normalizeForMatch(`${c.section_title ?? ""} ${c.content}`);
      const hits = keywords.filter((kw) => hay.includes(kw)).length;
      return { ...c, fts_rank: hits };
    })
    .filter((c) => (c.fts_rank ?? 0) > 0)
    .sort((a, b) => (b.fts_rank ?? 0) - (a.fts_rank ?? 0));

  return fuseHybridRrf(vectorHits, ftsHits, { limit: RAG_CONFIG.chatMatchCount });
}

describe.runIf(process.env.RUN_LIVE_EVAL === "1")(
  "RAG & LLM Live Eval (Gemini thật)",
  () => {
    it(
      "đạt các chỉ số Recall, Citation Grounding, Abstention, Follow-up, Overview và Quiz Grounding",
      async () => {
        loadGeminiKeyFromEnvLocal();
        expect(process.env.GEMINI_API_KEY).toBeTruthy();

        const rawChunks = chunkPages(evalSample.pages);
        const embeddings = await embedBatch(
          rawChunks.map((c) => buildEmbeddingInput(c.content, c.sectionTitle)),
          "RETRIEVAL_DOCUMENT"
        );

        const indexed = rawChunks.map((c, idx) => ({
          id: idx + 1,
          page: c.page,
          page_end: c.pageEnd ?? null,
          chunk_index: c.chunkIndex,
          section_title: c.sectionTitle,
          content: c.content,
          embedding: embeddings[idx],
        }));

        // 1. Detail Recall & Citation Grounding
        let hitCount = 0;
        let citationGroundedCount = 0;
        for (const item of evalSample.detailCases) {
          const qVec = await embedText(item.question, "RETRIEVAL_QUERY");
          const retrieved = retrieveInMemoryHybrid(item.question, qVec, indexed);
          if (retrieved.some((c) => c.page === item.expectedPage)) hitCount++;

          const { systemInstruction, prompt } = buildQaPrompt(
            item.question,
            retrieved
          );
          const rawAnswer = await generateText({
            systemInstruction,
            prompt,
            temperature: RAG_CONFIG.chatTemperature,
          });
          const verified = verifyCitations(rawAnswer, retrieved);
          if (verified.citations.length > 0) citationGroundedCount++;
        }

        // 2. Abstention Accuracy (không bịa khi ngoài tài liệu)
        let abstentionOk = 0;
        for (const q of evalSample.abstentionCases) {
          const qVec = await embedText(q, "RETRIEVAL_QUERY");
          const retrieved = retrieveInMemoryHybrid(q, qVec, indexed);
          if (retrieved.length === 0) {
            abstentionOk++;
            continue;
          }
          const { systemInstruction, prompt } = buildQaPrompt(q, retrieved);
          const rawAnswer = await generateText({
            systemInstruction,
            prompt,
            temperature: RAG_CONFIG.chatTemperature,
          });
          const verified = verifyCitations(rawAnswer, retrieved);
          if (
            verified.answer === ABSTENTION_TEXT &&
            verified.citations.length === 0
          ) {
            abstentionOk++;
          }
        }

        // 3. Follow-up Query Rewrite
        const followUpAnalysis = await analyzeChatQuery(
          evalSample.followUpCase.question,
          evalSample.followUpCase.history as Array<{
            role: "user" | "assistant";
            content: string;
          }>
        );
        const followUpVec = await embedText(
          followUpAnalysis.standaloneQuery,
          "RETRIEVAL_QUERY"
        );
        const followUpChunks = retrieveInMemoryHybrid(
          followUpAnalysis.standaloneQuery,
          followUpVec,
          indexed
        );
        const followUpHit = followUpChunks.some(
          (c) => c.page === evalSample.followUpCase.expectedPage
        );

        // 4. Overview Intent
        const overviewAnalysis = await analyzeChatQuery(
          evalSample.overviewQuestion,
          []
        );
        const overviewChunks = stratifiedSample(indexed, 6);
        const overviewPrompt = buildQaPrompt(
          evalSample.overviewQuestion,
          overviewChunks
        );
        const overviewAnswer = await generateText({
          ...overviewPrompt,
          temperature: RAG_CONFIG.chatTemperature,
        });
        const overviewVerified = verifyCitations(overviewAnswer, overviewChunks);

        // 5. Quiz Grounding
        const quizChunks = stratifiedSample(indexed, 6);
        const generatedQuiz = await generateQuizWithRetry(
          {
            chunks: quizChunks,
            settings: {
              startPage: 1,
              endPage: 6,
              count: 3,
              difficulty: "trung_binh",
            },
            existingQuestions: [],
          },
          ({ systemInstruction, prompt, responseSchema }) =>
            generateText({
              systemInstruction,
              prompt,
              jsonMode: true,
              responseSchema,
              temperature: RAG_CONFIG.quizTemperature,
            })
        );
        const quizCheck = verifyQuizBatch(generatedQuiz, {
          chunks: quizChunks,
          startPage: 1,
          endPage: 6,
          existingQuestions: [],
        });

        console.log("\n=== BÁO CÁO EVAL RAG & LLM ===");
        console.log(
          `Hit@K (Chi tiết): ${hitCount}/${evalSample.detailCases.length}`
        );
        console.log(
          `Citation Grounding: ${citationGroundedCount}/${evalSample.detailCases.length}`
        );
        console.log(
          `Abstention (Không bịa): ${abstentionOk}/${evalSample.abstentionCases.length}`
        );
        console.log(
          `Follow-up Rewrite: ${followUpHit ? "PASS" : "FAIL"} ("${followUpAnalysis.standaloneQuery}")`
        );
        console.log(
          `Overview Citations: ${overviewAnalysis.intent === "overview" && overviewVerified.citations.length >= 2 ? "PASS" : "FAIL"}`
        );
        console.log(
          `Quiz Source-Quote Grounding: ${quizCheck.accepted.length}/${generatedQuiz.length}`
        );

        expect(hitCount).toBe(evalSample.detailCases.length);
        expect(citationGroundedCount).toBe(evalSample.detailCases.length);
        expect(abstentionOk).toBe(evalSample.abstentionCases.length);
        expect(followUpHit).toBe(true);
        expect(overviewAnalysis.intent).toBe("overview");
        expect(overviewVerified.citations.length).toBeGreaterThanOrEqual(2);
        expect(quizCheck.accepted).toHaveLength(3);
      },
      90000
    );
  }
);
