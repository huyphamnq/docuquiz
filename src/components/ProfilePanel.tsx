"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Settings,
  User,
} from "lucide-react";
import { UsageBanner, type UsageSummary } from "@/components/UsageBanner";
import { getDisplayInitial } from "@/lib/profile/helpers";
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
  type PdfViewMode,
  type UserPreferences,
} from "@/lib/preferences";

export interface ProfileStats {
  totalDocuments: number;
  totalExams: number;
  totalAttempts: number;
  averageScore: number | null;
}

export interface RecentAttemptItem {
  id: string;
  examId: string;
  title: string;
  score: number;
  createdAt: string;
}

interface ProfilePanelProps {
  email: string;
  initialFullName: string;
  hasPasswordAuth: boolean;
  plan: "free" | "paid";
  createdAt: string | null;
  usage: UsageSummary;
  stats: ProfileStats;
  recentAttempts: RecentAttemptItem[];
  initialTab?: "account" | "settings";
}

// Trang hồ sơ cá nhân: tab Tài khoản (thông tin, thống kê, lịch sử) và tab Cài đặt (tùy chọn học tập, bảo mật)
export function ProfilePanel({
  email,
  initialFullName,
  hasPasswordAuth,
  plan,
  createdAt,
  usage,
  stats,
  recentAttempts,
  initialTab = "account",
}: ProfilePanelProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"account" | "settings">(initialTab);
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [prefsSaved, setPrefsSaved] = useState(false);

  const [fullName, setFullName] = useState(initialFullName);
  const [savedName, setSavedName] = useState(initialFullName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSuccess, setNameSuccess] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const displayName = savedName || email;
  const initial = getDisplayInitial(savedName, email);
  const prefsSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setPrefs(loadPreferences());
    return () => {
      if (prefsSavedTimerRef.current) clearTimeout(prefsSavedTimerRef.current);
    };
  }, []);

  function switchTab(nextTab: "account" | "settings") {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      const nextUrl =
        nextTab === "settings" ? "/profile?tab=settings" : "/profile";
      window.history.replaceState(null, "", nextUrl);
    }
  }

  function updatePreferences(patch: Partial<UserPreferences>) {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
    setPrefsSaved(true);
    if (prefsSavedTimerRef.current) clearTimeout(prefsSavedTimerRef.current);
    prefsSavedTimerRef.current = setTimeout(() => {
      setPrefsSaved(false);
    }, 2500);
  }

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setNameError(null);
    setNameSuccess(null);

    const trimmed = fullName.trim();
    if (!trimmed) {
      setNameError("Tên hiển thị không được để trống.");
      return;
    }

    setSavingName(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_name", fullName: trimmed }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNameError(json.error || "Không thể cập nhật tên hiển thị.");
        return;
      }

      setFullName(json.fullName);
      setSavedName(json.fullName);
      setNameSuccess("Đã lưu tên hiển thị mới.");
      router.refresh();
    } catch {
      setNameError("Lỗi kết nối khi cập nhật hồ sơ.");
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError("Vui lòng nhập mật khẩu hiện tại.");
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError("Mật khẩu mới cần ít nhất 6 ký tự.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Mật khẩu xác nhận không khớp.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_password",
          currentPassword,
          newPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPasswordError(json.error || "Không thể đổi mật khẩu.");
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Đã đổi mật khẩu thành công.");
    } catch {
      setPasswordError("Lỗi kết nối khi đổi mật khẩu.");
    } finally {
      setSavingPassword(false);
    }
  }

  const statCards = [
    {
      label: "Tài liệu đã tải",
      value: String(stats.totalDocuments),
    },
    {
      label: "Đề thi đã tạo",
      value: String(stats.totalExams),
    },
    {
      label: "Lượt làm bài",
      value: String(stats.totalAttempts),
    },
    {
      label: "Điểm trung bình",
      value: stats.averageScore !== null ? `${stats.averageScore} / 10` : "—",
    },
  ];

  return (
    <div className="space-y-5">
      {/* Tiêu đề trang đồng bộ với Thư viện & thanh chuyển tab */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-medium tracking-tight text-ink sm:text-3xl">
            {activeTab === "account" ? "Tài khoản" : "Cài đặt"}
          </h1>
          <p className="mt-1 text-xs text-ink-secondary">
            {activeTab === "account"
              ? "Thông tin cá nhân, thống kê học tập và lịch sử làm bài"
              : "Tùy chọn đọc tài liệu, làm bài thi và bảo mật tài khoản"}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Mục hồ sơ cá nhân"
          className="grid w-full grid-cols-2 gap-1 rounded-lg border border-hairline bg-subtle p-1 text-xs sm:inline-flex sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "account"}
            onClick={() => switchTab("account")}
            className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3.5 font-medium transition-colors duration-150 ${
              activeTab === "account"
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            <User className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Tài khoản</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "settings"}
            onClick={() => switchTab("settings")}
            className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3.5 font-medium transition-colors duration-150 ${
              activeTab === "settings"
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            <Settings className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Cài đặt</span>
          </button>
        </div>
      </div>

      {activeTab === "account" ? (
        <>
          {/* Thẻ tóm tắt danh tính tài khoản */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-hairline bg-surface p-4 sm:p-5">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-pine font-serif text-lg font-medium text-white sm:h-14 sm:w-14 sm:text-xl">
                {initial}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate font-serif text-lg font-medium tracking-tight text-ink sm:text-xl">
                    {displayName}
                  </h2>
                  <span
                    className={`rounded-md border px-2 py-0.5 text-xs font-medium ${
                      plan === "paid"
                        ? "border-accent/25 bg-accent-soft text-accent"
                        : "border-hairline bg-subtle text-ink-secondary"
                    }`}
                  >
                    {plan === "paid" ? "Gói Trả phí" : "Gói Miễn phí"}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-ink-secondary sm:text-sm">
                  {email}
                </p>
                {createdAt && (
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Tham gia từ{" "}
                    {new Date(createdAt).toLocaleDateString("vi-VN")}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* 4 thẻ thống kê học tập */}
          <section aria-label="Thống kê học tập" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statCards.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-hairline bg-surface p-4"
              >
                <p className="text-xs text-ink-muted">{item.label}</p>
                <p className="mt-1.5 font-serif text-xl font-medium tabular-nums text-ink sm:text-2xl">
                  {item.value}
                </p>
              </div>
            ))}
          </section>

          {/* Nội dung tab Tài khoản */}
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Cột trái: Thông tin cá nhân */}
            <div className="space-y-5 lg:col-span-7">
              <form
                onSubmit={handleSaveName}
                className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6"
              >
                <h2 className="font-serif text-lg font-medium text-ink">
                  Thông tin cá nhân
                </h2>

                <div className="mt-4 space-y-4">
                  <div>
                    <label
                      htmlFor="profile-email"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Email tài khoản
                    </label>
                    <input
                      id="profile-email"
                      type="email"
                      value={email}
                      disabled
                      className="mt-1.5 h-10 w-full cursor-not-allowed rounded-lg border border-hairline bg-subtle px-3 text-sm text-ink-muted"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="profile-full-name"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Tên hiển thị
                    </label>
                    <input
                      id="profile-full-name"
                      type="text"
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ví dụ: Nguyễn Minh Anh"
                      className="mt-1.5 h-10 w-full rounded-lg border border-hairline-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
                    />
                  </div>

                  {nameError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                      <span>{nameError}</span>
                    </div>
                  )}

                  {nameSuccess && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-lg border border-success/25 bg-success-soft px-3 py-2 text-xs text-success"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                      <span>{nameSuccess}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={savingName}
                      className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      {savingName && (
                        <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                      )}
                      <span>{savingName ? "Đang lưu" : "Lưu thay đổi"}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Cột phải: Mức dùng trong tháng & Lịch sử làm bài gần đây */}
            <div className="space-y-5 lg:col-span-5">
              <UsageBanner {...usage} />

              <section className="rounded-2xl border border-hairline bg-surface p-5">
                <h2 className="font-serif text-lg font-medium text-ink">
                  Lịch sử làm bài gần đây
                </h2>

                {recentAttempts.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-hairline p-4 text-center text-xs text-ink-muted">
                    Bạn chưa hoàn thành bài thi nào. Hãy mở một tài liệu và tạo đề
                    ôn tập thử nhé.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-hairline">
                    {recentAttempts.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/exams/${item.examId}`}
                          className="flex items-center justify-between gap-3 py-2.5 text-xs transition-colors duration-150 hover:text-accent"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">
                              {item.title}
                            </p>
                            <p className="mt-0.5 tabular-nums text-ink-muted">
                              {new Date(item.createdAt).toLocaleString("vi-VN")}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md border border-hairline bg-canvas px-2.5 py-1 font-semibold tabular-nums text-ink">
                            {item.score} / 10
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      ) : (
        /* Nội dung tab Cài đặt: Bố cục 2 cột cân đối (Tùy chọn học tập + Bảo mật & Mật khẩu) */
        <div className="grid gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-ink">
                Tùy chọn học tập
              </h2>
              {prefsSaved && (
                <span className="inline-flex items-center gap-1 rounded-md bg-success-soft px-2 py-0.5 text-xs font-medium text-success">
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  Đã lưu
                </span>
              )}
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <span className="block text-xs font-medium text-ink-secondary">
                  Chế độ xem PDF mặc định
                </span>
                <div
                  role="group"
                  aria-label="Chế độ xem PDF mặc định"
                  className="mt-1.5 inline-grid grid-cols-2 gap-1 rounded-lg border border-hairline bg-subtle p-1 text-xs"
                >
                  {(
                    [
                      { value: "scroll", label: "Cuộn lướt" },
                      { value: "single", label: "Từng trang" },
                    ] as { value: PdfViewMode; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      aria-pressed={prefs.defaultPdfViewMode === mode.value}
                      onClick={() =>
                        updatePreferences({ defaultPdfViewMode: mode.value })
                      }
                      className={`h-9 cursor-pointer rounded-md px-3.5 font-medium transition-colors duration-150 ${
                        prefs.defaultPdfViewMode === mode.value
                          ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                          : "text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-hairline bg-canvas p-3.5">
                <div>
                  <span
                    id="exam-timer-switch-label"
                    className="block text-xs font-medium text-ink"
                  >
                    Tự động bật đồng hồ tính giờ khi làm bài
                  </span>
                  <span className="mt-0.5 block text-xs text-ink-muted">
                    Áp dụng mặc định mỗi khi mở đề thi mới (vẫn có thể bật/tắt
                    ngay trong lúc làm bài).
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.defaultExamTimer}
                  aria-labelledby="exam-timer-switch-label"
                  onClick={() =>
                    updatePreferences({
                      defaultExamTimer: !prefs.defaultExamTimer,
                    })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-150 ${
                    prefs.defaultExamTimer ? "bg-accent" : "bg-hairline-strong"
                  }`}
                >
                  <span
                    className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                      prefs.defaultExamTimer ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-lg font-medium text-ink">
                Bảo mật & Mật khẩu
              </h2>
              {hasPasswordAuth && (
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink"
                >
                  {showPasswords ? (
                    <EyeOff className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  )}
                  <span>{showPasswords ? "Ẩn mật khẩu" : "Hiện mật khẩu"}</span>
                </button>
              )}
            </div>

            {hasPasswordAuth ? (
              <form onSubmit={handleChangePassword} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="current-password"
                    className="block text-xs font-medium text-ink-secondary"
                  >
                    Mật khẩu hiện tại
                  </label>
                  <input
                    id="current-password"
                    type={showPasswords ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-hairline-strong bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-password"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Mật khẩu mới (tối thiểu 6 ký tự)
                    </label>
                    <input
                      id="new-password"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-hairline-strong bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="confirm-new-password"
                      className="block text-xs font-medium text-ink-secondary"
                    >
                      Xác nhận mật khẩu mới
                    </label>
                    <input
                      id="confirm-new-password"
                      type={showPasswords ? "text" : "password"}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-lg border border-hairline-strong bg-surface px-3 text-sm text-ink focus:border-accent focus:outline-none"
                    />
                  </div>
                </div>

                {passwordError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{passwordError}</span>
                  </div>
                )}

                {passwordSuccess && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-success/25 bg-success-soft px-3 py-2 text-xs text-success"
                  >
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                    <span>{passwordSuccess}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                  >
                    {savingPassword && (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <span>{savingPassword ? "Đang cập nhật" : "Đổi mật khẩu"}</span>
                  </button>
                </div>
              </form>
            ) : (
              <p className="mt-3 rounded-xl border border-hairline bg-canvas p-3.5 text-xs leading-relaxed text-ink-secondary">
                Bạn đang đăng nhập bằng tài khoản Google nên không cần quản lý
                mật khẩu riêng tại đây.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
