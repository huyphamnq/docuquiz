import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";

interface AuthShellProps {
  asideTitle: string;
  asideNote: string;
  children: React.ReactNode;
}

// Khung bố cục 12 cột dùng chung cho Đăng nhập và Đăng ký
export function AuthShell({ asideTitle, asideNote, children }: AuthShellProps) {
  return (
    <div className="grid min-h-screen bg-canvas lg:grid-cols-12">
      <aside className="hidden flex-col justify-between bg-pine p-10 text-subtle lg:col-span-5 lg:flex">
        <Link href="/" className="inline-flex items-center">
          <BrandMark inverse />
        </Link>

        <div className="space-y-5">
          <h2 className="font-serif text-2xl font-medium leading-snug text-white">
            {asideTitle}
          </h2>

          <div className="rounded-xl border border-white/10 bg-white/5 p-5">
            <p className="text-xs font-medium text-white/75">
              Đối chiếu trực tiếp từ giáo trình
            </p>
            <p className="mt-2 border-l-2 border-accent pl-3 text-sm leading-relaxed text-white/95">
              &ldquo;Chính sách tài khóa mở rộng làm tăng tổng cầu thông qua
              tăng chi tiêu chính phủ hoặc giảm thuế.&rdquo;
            </p>
            <div className="mt-3 flex items-center justify-between text-xs text-white/75">
              <span>Kinh tế vĩ mô.pdf</span>
              <span className="rounded-md bg-white/10 px-2 py-0.5 font-medium tabular-nums text-white">
                Trang 12
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-white/70">{asideNote}</p>
      </aside>

      <main className="flex flex-col justify-center px-4 py-10 sm:px-6 lg:col-span-7">
        <div className="mx-auto w-full max-w-md rounded-2xl border border-hairline bg-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.05)] sm:p-8">
          <Link href="/" className="inline-flex items-center lg:hidden">
            <BrandMark />
          </Link>

          {children}
        </div>
      </main>
    </div>
  );
}
