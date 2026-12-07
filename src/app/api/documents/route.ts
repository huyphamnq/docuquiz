import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { validatePdfUpload } from "@/lib/pdf/validate";
import { checkUsageLimit, incrementUsage } from "@/lib/usage";

export const runtime = "nodejs";

// Tải file PDF mới lên Supabase Storage và lưu bản ghi vào bảng documents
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

  const docId = crypto.randomUUID();
  const storagePath = `${user.id}/${docId}.pdf`;
  const title = file.name.replace(/\.pdf$/i, "").trim() || "Tài liệu không tên";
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
