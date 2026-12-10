import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { validatePdfUpload } from "@/lib/pdf/validate";
import { checkUsageLimit, incrementUsage } from "@/lib/usage";

export const runtime = "nodejs";

const finalizeUploadSchema = z.object({
  docId: z.string().uuid(),
  title: z.string().optional(),
  storagePath: z.string().min(1),
});

// Tạo bản ghi tài liệu mới sau khi file PDF đã nằm trong Supabase Storage
export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để tải tài liệu." },
      { status: 401 }
    );
  }

  const limitCheck = await checkUsageLimit(supabase, user.id, "documents");
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.error }, { status: 429 });
  }

  let docId: string;
  let storagePath: string;
  let title: string;

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const rawBody = await request.json().catch(() => null);
    const parsed = finalizeUploadSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Thông tin tài liệu không hợp lệ." },
        { status: 400 }
      );
    }

    docId = parsed.data.docId;
    const expectedPath = `${user.id}/${docId}.pdf`;
    if (parsed.data.storagePath !== expectedPath) {
      return NextResponse.json(
        { error: "Đường dẫn lưu trữ tài liệu không hợp lệ." },
        { status: 403 }
      );
    }
    storagePath = expectedPath;
    title =
      (parsed.data.title || "").replace(/\.pdf$/i, "").trim() ||
      "Tài liệu không tên";

    const { data: storedFiles, error: listError } = await supabase.storage
      .from("pdfs")
      .list(user.id, { search: `${docId}.pdf`, limit: 1 });

    if (listError || !storedFiles?.some((f) => f.name === `${docId}.pdf`)) {
      return NextResponse.json(
        { error: "File PDF chưa được tải lên hệ thống lưu trữ." },
        { status: 400 }
      );
    }
  } else {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Vui lòng chọn một file PDF để tải lên." },
        { status: 400 }
      );
    }

    const validation = validatePdfUpload({
      name: file.name,
      type: file.type,
      size: file.size,
    });

    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    docId = crypto.randomUUID();
    storagePath = `${user.id}/${docId}.pdf`;
    title = file.name.replace(/\.pdf$/i, "").trim() || "Tài liệu không tên";
    const buffer = Buffer.from(await file.arrayBuffer());

    const { error: uploadError } = await supabase.storage
      .from("pdfs")
      .upload(storagePath, buffer, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: "Không thể lưu file PDF lên hệ thống lưu trữ." },
        { status: 500 }
      );
    }
  }

  const { data: doc, error: insertError } = await supabase
    .from("documents")
    .insert({
      id: docId,
      user_id: user.id,
      title,
      storage_path: storagePath,
      status: "pending",
    })
    .select("id, title, page_count, status, error_message, created_at")
    .single();

  if (insertError || !doc) {
    await supabase.storage.from("pdfs").remove([storagePath]);
    return NextResponse.json(
      { error: "Không thể lưu thông tin tài liệu vào cơ sở dữ liệu." },
      { status: 500 }
    );
  }

  await incrementUsage(supabase, user.id, "documents");

  return NextResponse.json({ document: doc }, { status: 201 });
}
