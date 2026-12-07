import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient, getServerUser } from "@/lib/supabase/server";
import { DocumentWorkspace } from "@/components/DocumentWorkspace";
import type { ChatMessage } from "@/components/ChatPanel";

export const dynamic = "force-dynamic";

export default async function DocumentDetailPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ id }, { page }, user] = await Promise.all([
    props.params,
    props.searchParams,
    getServerUser(),
  ]);

  if (!user) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();
  const [{ data: doc, error }, { data: chatRows }] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title, page_count, status, error_message, storage_path")
      .eq("id", id)
      .single(),
    supabase
      .from("chat_messages")
      .select("id, role, content, citations, created_at")
      .eq("document_id", id)
      .order("created_at", { ascending: true })
      .order("role", { ascending: false }),
  ]);

  if (error || !doc) {
    notFound();
  }

  // Tạo signed URL song song, không chặn luồng render trang ban đầu
  const signedUrlPromise = supabase.storage
    .from("pdfs")
    .createSignedUrl(doc.storage_path, 3600)
    .then(({ data }) => data?.signedUrl ?? null);

  const parsedPage = Number(page);
  const initialPage =
    Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  return (
    <DocumentWorkspace
      document={doc}
      initialPage={initialPage}
      initialFileUrlPromise={signedUrlPromise}
      initialChatMessages={(chatRows ?? []) as ChatMessage[]}
    />
  );
}
