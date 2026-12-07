import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { generateText } from "@/lib/gemini";
import { RAG_CONFIG } from "@/config/rag";
import {
  analyzeChatQuery,
  retrieveForChat,
  type ChatHistoryItem,
} from "@/lib/rag/retriever";
import {
  ABSTENTION_TEXT,
  buildQaPrompt,
  verifyCitations,
} from "@/lib/rag/qa";
import { checkUsageLimit, incrementUsage } from "@/lib/usage";
import { mapErrorToVietnamese } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

// Lấy lịch sử hỏi đáp của người dùng cho một tài liệu
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập." },
      { status: 401 }
    );
  }

  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, role, content, citations, created_at")
    .eq("document_id", id)
    .order("created_at", { ascending: true })
    .order("role", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Không thể tải lịch sử hỏi đáp." },
      { status: 500 }
    );
  }

  return NextResponse.json({ messages: data ?? [] });
}

// Gửi câu hỏi mới: tìm đoạn gần nhất trong pgvector -> gửi Gemini -> lưu lịch sử kèm trích dẫn số trang
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập." },
      { status: 401 }
    );
  }

  const limitCheck = await checkUsageLimit(supabase, user.id, "questions");
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.error }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const question = typeof body.question === "string" ? body.question.trim() : "";

  if (!question) {
    return NextResponse.json(
      { error: "Vui lòng nhập câu hỏi." },
      { status: 400 }
    );
  }

  const { data: doc } = await supabase
    .from("documents")
    .select("id, status")
    .eq("id", id)
    .single();

  if (!doc) {
    return NextResponse.json(
      { error: "Không tìm thấy tài liệu." },
      { status: 404 }
    );
  }

  if (doc.status !== "ready") {
    return NextResponse.json(
      { error: "Tài liệu chưa xử lý xong văn bản. Vui lòng đợi hoặc xử lý lại." },
      { status: 400 }
    );
  }

  try {
    // Lấy tối đa 6 tin nhắn gần nhất để hiểu ngữ cảnh câu hỏi nối tiếp
    const { data: recentRows } = await supabase
      .from("chat_messages")
      .select("role, content")
      .eq("document_id", id)
      .order("created_at", { ascending: false })
      .order("role", { ascending: true })
      .limit(RAG_CONFIG.chatHistoryFetchLimit);

    const history: ChatHistoryItem[] = ((recentRows ?? []) as ChatHistoryItem[])
      .slice()
      .reverse();

    const analysis = await analyzeChatQuery(question, history);
    const chunks = await retrieveForChat({
      supabase,
      documentId: id,
      analysis,
    });

    let answer: string = ABSTENTION_TEXT;
    let citations: number[] = [];

    if (chunks.length > 0) {
      const { systemInstruction, prompt } = buildQaPrompt(
        question,
        chunks,
        history
      );
      const rawAnswer = await generateText({
        systemInstruction,
        prompt,
        temperature: RAG_CONFIG.chatTemperature,
      });
      const verified = verifyCitations(rawAnswer, chunks);
      answer = verified.answer || ABSTENTION_TEXT;
      citations = verified.citations;
    }

    const { data: inserted, error: insertError } = await supabase
      .from("chat_messages")
      .insert([
        {
          document_id: id,
          user_id: user.id,
          role: "user",
          content: question,
          citations: [],
        },
        {
          document_id: id,
          user_id: user.id,
          role: "assistant",
          content: answer,
          citations,
        },
      ])
      .select("id, role, content, citations, created_at");

    if (insertError || !inserted || inserted.length < 2) {
      throw new Error("Không thể lưu lịch sử tin nhắn.");
    }

    await incrementUsage(supabase, user.id, "questions");

    return NextResponse.json({
      userMessage: inserted[0],
      assistantMessage: inserted[1],
    });
  } catch (err) {
    const mapped = mapErrorToVietnamese(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
