import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getServerUser } from "@/lib/supabase/server";
import { BrandMark } from "@/components/BrandMark";

export const dynamic = "force-dynamic";

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Tải lên giáo trình PDF",
    detail:
      "Hệ thống tự động tách văn bản theo từng trang tiếng Việt có dấu và lập chỉ mục ngữ nghĩa.",
  },
  {
    num: "02",
    title: "Hỏi đáp có trích dẫn trang",
    detail:
      "Đặt câu hỏi bất kỳ và bấm vào thẻ Trang X để đối chiếu trực tiếp trên trang sách.",
  },
  {
    num: "03",
    title: "Tạo đề, thi thử và xuất file",
    detail:
      "Chọn khoảng trang, độ khó, làm bài chấm điểm tự động hoặc xuất PDF và Word.",
  },
];

const FEATURES = [
  {
    title: "Chống bịa thông tin",
    description:
      "Chỉ trả lời dựa trên tài liệu được cung cấp, báo rõ khi nội dung không đề cập.",
  },
  {
    title: "Đề thi đúng trọng tâm",
    description:
      "Khoanh vùng chính xác từ trang nào đến trang nào và tránh lặp lại câu hỏi cũ.",
  },
  {
    title: "Chấm điểm và giải thích",
    description:
      "Chấm thang 10 ngay lập tức, kèm giải thích chi tiết và liên kết mở lại đúng trang PDF.",
  },
  {
    title: "Chia sẻ và xuất PDF hoặc Word",
    description:
      "Gửi liên kết làm bài không lộ tài liệu gốc, xuất bản đề thi hoặc bản kèm đáp án.",
  },
];

export default async function HomePage() {
  const user = await getServerUser();

  if (user) {
    redirect("/documents");
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Thanh điều hướng */}
      <header className="sticky top-0 z-20 border-b border-hairline bg-surface/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center">
            <BrandMark />
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="px-3 py-1.5 text-sm font-medium text-ink-secondary transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-ink"
            >
              Đăng nhập
            </Link>
            <Link
              href="/register"
              className="inline-flex h-9 items-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98]"
            >
              Bắt đầu miễn phí
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero 12 cột: chữ bên trái (5), phòng đọc chia đôi bên phải (7) */}
        <section className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h1 className="font-serif text-4xl font-medium leading-[1.08] tracking-[-0.02em] text-ink sm:text-5xl">
              Đọc sâu từng trang sách, tạo đề trắc nghiệm chuẩn xác
            </h1>

            <p className="mt-4 max-w-lg text-base leading-relaxed text-ink-secondary sm:text-lg">
              Tải giáo trình PDF tiếng Việt lên DocuQuiz để hỏi đáp có trích dẫn
              số trang và biên soạn đề thi theo đúng phạm vi ôn tập.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98]"
              >
                <span>Mở phòng đọc miễn phí</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Link>
              <Link
                href="/login"
                className="inline-flex h-11 items-center rounded-lg border border-hairline-strong bg-surface px-5 text-sm font-medium text-ink transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-subtle"
              >
                Đăng nhập
              </Link>
            </div>
          </div>

          {/* Minh họa phòng đọc chia đôi */}
          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-[0_8px_24px_rgba(28,25,23,0.06)]">
              <div className="flex items-center justify-between border-b border-hairline px-4 py-2.5">
                <span className="truncate text-xs font-medium text-ink">
                  Giáo trình Kinh tế vĩ mô.pdf
                </span>
                <span className="shrink-0 text-xs font-normal tabular-nums text-ink-muted">
                  Trang 12 / 84
                </span>
              </div>

              <div className="grid sm:grid-cols-12">
                {/* Trang sách PDF trên nền bàn đọc ấm */}
                <div className="bg-desk p-4 sm:col-span-6">
                  <div className="flex h-full flex-col justify-between rounded-md bg-white p-4 ring-1 ring-ink/10">
                    <div className="space-y-2.5 text-xs leading-relaxed text-ink-secondary">
                      <p className="font-serif text-sm font-medium text-ink">
                        Chương 4. Lạm phát và thất nghiệp
                      </p>
                      <p>
                        Trong ngắn hạn, mức giá chung chịu tác động trực tiếp từ
                        biến động của tổng cầu và chi phí sản xuất.
                      </p>
                      <p className="border-l-2 border-accent bg-accent-soft/70 py-1 pl-2.5 text-ink">
                        Lạm phát cầu kéo xuất hiện khi tổng cầu tăng nhanh hơn
                        năng lực cung ứng tiềm năng của nền kinh tế.
                      </p>
                    </div>
                    <p className="mt-4 text-right text-xs tabular-nums text-ink-muted">
                      12
                    </p>
                  </div>
                </div>

                {/* Cột hỏi đáp & đề thi đối chiếu */}
                <div className="space-y-2.5 border-t border-hairline bg-surface p-4 sm:col-span-6 sm:border-l sm:border-t-0">
                  <div className="ml-6 rounded-xl rounded-br-sm bg-pine px-3.5 py-2 text-xs leading-relaxed text-white">
                    Lạm phát cầu kéo xảy ra khi nào?
                  </div>

                  <div className="rounded-xl rounded-bl-sm border border-hairline border-l-2 border-l-accent bg-canvas p-3 text-xs leading-relaxed text-ink">
                    Lạm phát cầu kéo xảy ra khi tổng cầu tăng vượt mức sản lượng
                    tiềm năng của nền kinh tế.
                    <div className="mt-2">
                      <span className="inline-block rounded-md border border-accent/25 bg-accent-soft px-2 py-0.5 text-xs font-medium tabular-nums text-accent">
                        Trang 12
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-hairline bg-canvas p-3 text-xs">
                    <p className="font-serif text-sm font-medium text-ink">
                      Câu 1: Nguyên nhân của lạm phát cầu kéo?
                    </p>
                    <p className="mt-1.5 font-medium text-success">
                      A. Tổng cầu tăng vượt sản lượng tiềm năng
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quy trình 3 bước kiểu mục lục mở */}
        <section className="mt-10 border-t border-hairline pt-8">
          <div className="grid gap-6 md:grid-cols-3">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.num}
                className="border-t border-hairline pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0 md:first:border-l-0 md:first:pl-0"
              >
                <span className="font-serif text-xl font-medium tabular-nums text-warm">
                  {step.num}
                </span>
                <h2 className="mt-2 font-serif text-lg font-medium text-ink">
                  {step.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  {step.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Lưới 4 tính năng 2x2 */}
        <section className="mt-10 border-t border-hairline pt-8">
          <h2 className="font-serif text-2xl font-medium text-ink">
            Thiết kế cho việc học và ôn thi nghiêm túc
          </h2>
          <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            {FEATURES.map((item) => (
              <div key={item.title}>
                <span className="mb-2 block h-px w-5 bg-accent" />
                <h3 className="text-sm font-semibold text-ink">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-hairline bg-sidebar py-5 text-center text-xs text-ink-secondary">
        DocuQuiz — Phòng đọc PDF và tạo đề trắc nghiệm tiếng Việt
      </footer>
    </div>
  );
}
