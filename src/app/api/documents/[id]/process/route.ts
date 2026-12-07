import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { extractPdfPages } from "@/lib/pdf/extract";
import { chunkPages } from "@/lib/rag/chunker";
import { buildEmbeddingInput, embedBatch } from "@/lib/gemini";
import { mapErrorToVietnamese } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

// Trích xuất text theo trang, chia chunk, tạo embedding và lưu vào bảng chunks (pgvector)
export async function POST(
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

  const { data: doc, error: docError } = await supabase
    .from("documents")
    .select("id, storage_path")
    .eq("id", id)
    .single();

  if (docError || !doc) {
    return NextResponse.json(
      { error: "Không tìm thấy tài liệu." },
      { status: 404 }
    );
  }

  await supabase
    .from("documents")
    .update({ status: "processing", error_message: null })
    .eq("id", id);

  try {
    const { data: fileBlob, error: downloadError } = await supabase.storage
      .from("pdfs")
      .download(doc.storage_path);

    if (downloadError || !fileBlob) {
      throw new Error("Không thể tải file PDF từ kho lưu trữ để xử lý.");
    }

    const bytes = new Uint8Array(await fileBlob.arrayBuffer());
    const { totalPages, pages } = await extractPdfPages(bytes);
    const chunks = chunkPages(pages);

    const embeddings = await embedBatch(
      chunks.map((c) => buildEmbeddingInput(c.content, c.sectionTitle)),
      "RETRIEVAL_DOCUMENT"
    );

    // Xóa chunk cũ nếu người dùng xử lý lại tài liệu
    await supabase.from("chunks").delete().eq("document_id", id);

    const rows = chunks.map((chunk, idx) => ({
      document_id: id,
      page: chunk.page,
      page_end: chunk.pageEnd ?? null,
      chunk_index: chunk.chunkIndex,
      section_title: chunk.sectionTitle,
      content: chunk.content,
      embedding: `[${embeddings[idx].join(",")}]`,
    }));

    // Chèn theo từng lô để tránh vượt giới hạn payload
    const insertBatchSize = 50;
    for (let i = 0; i < rows.length; i += insertBatchSize) {
      const { error: insertError } = await supabase
        .from("chunks")
        .insert(rows.slice(i, i + insertBatchSize));
      if (insertError) {
        throw new Error("Không thể lưu các đoạn văn bản vào cơ sở dữ liệu.");
      }
    }

    await supabase
      .from("documents")
      .update({
        page_count: totalPages,
        status: "ready",
        error_message: null,
      })
      .eq("id", id);

    return NextResponse.json({
      pageCount: totalPages,
      chunkCount: chunks.length,
    });
  } catch (err) {
    const mapped = mapErrorToVietnamese(err);

    await supabase
      .from("documents")
      .update({ status: "error", error_message: mapped.message })
      .eq("id", id);

    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
