"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronUp,
  CircleHelp,
  Library,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Settings,
  Trash2,
  User,
  X,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { UsageBanner, type UsageSummary } from "@/components/UsageBanner";
import { BrandMark } from "@/components/BrandMark";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { HelpDialog } from "@/components/HelpDialog";
import { getDisplayInitial } from "@/lib/profile/helpers";

export interface SidebarDocLink {
  id: string;
  title: string;
}

interface AppShellProps {
  userEmail: string;
  userName?: string;
  usage?: UsageSummary;
  recentDocuments?: SidebarDocLink[];
  children: React.ReactNode;
}

// Khung ứng dụng với Sidebar ẩn hoàn toàn khi thu gọn, di chuột để xem nhanh và bấm để ghim cố định
export function AppShell({
  userEmail,
  userName = "",
  usage,
  recentDocuments = [],
  children,
}: AppShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const isExpandedRoute = pathname === "/documents" || pathname === "/profile";
  const [collapsed, setCollapsed] = useState(!isExpandedRoute);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [docs, setDocs] = useState<SidebarDocLink[]>(recentDocuments);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SidebarDocLink | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressHoverRef = useRef(false);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    suppressHoverRef.current = false;
    setCollapsed(pathname !== "/documents" && pathname !== "/profile");
    setHoverOpen(false);
    setMobileOpen(false);
    setAccountMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    setDocs(recentDocuments);
  }, [recentDocuments]);

  useEffect(() => {
    if (!openMenuId) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-doc-menu]")) return;
      setOpenMenuId(null);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenMenuId(null);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenuId]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-account-menu]")) return;
      setAccountMenuOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setAccountMenuOpen(false);
        accountTriggerRef.current?.focus();
        return;
      }

      const menuEl = accountMenuRef.current;
      if (!menuEl) return;
      const items = Array.from(
        menuEl.querySelectorAll<HTMLElement>('[role="menuitem"]')
      );
      if (items.length === 0) return;

      const currentIndex = items.indexOf(
        document.activeElement as HTMLElement
      );

      if (e.key === "ArrowDown") {
        e.preventDefault();
        const nextIndex =
          currentIndex === -1 ? 0 : (currentIndex + 1) % items.length;
        items[nextIndex]?.focus();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const prevIndex =
          currentIndex <= 0 ? items.length - 1 : currentIndex - 1;
        items[prevIndex]?.focus();
      } else if (e.key === "Home") {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === "End") {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const initial = getDisplayInitial(userName, userEmail);
  const displayName = userName.trim() || userEmail;
  const isLibrary = pathname === "/documents";
  const showFloatingSidebar =
    collapsed &&
    (hoverOpen ||
      openMenuId !== null ||
      editingId !== null ||
      accountMenuOpen);

  function cancelCloseTimer() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function openHoverSidebar() {
    if (suppressHoverRef.current) return;
    cancelCloseTimer();
    setHoverOpen(true);
  }

  function scheduleCloseSidebar() {
    suppressHoverRef.current = false;
    cancelCloseTimer();
    if (openMenuId !== null || editingId !== null || accountMenuOpen) return;
    closeTimerRef.current = setTimeout(() => {
      setHoverOpen(false);
    }, 150);
  }

  async function handleLogout() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  async function commitRename(id: string) {
    const trimmed = draftTitle.trim();
    const original = docs.find((d) => d.id === id)?.title ?? "";
    setEditingId(null);

    if (!trimmed || trimmed === original) return;

    setActionError(null);
    setBusyId(id);
    setDocs((prev) =>
      prev.map((d) => (d.id === id ? { ...d, title: trimmed } : d))
    );

    try {
      const res = await fetch(`/api/documents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: trimmed }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setDocs((prev) =>
          prev.map((d) => (d.id === id ? { ...d, title: original } : d))
        );
        setActionError(json.error || "Không thể đổi tên tài liệu.");
        return;
      }
      router.refresh();
    } catch {
      setDocs((prev) =>
        prev.map((d) => (d.id === id ? { ...d, title: original } : d))
      );
      setActionError("Lỗi kết nối khi đổi tên tài liệu.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDeleteDoc() {
    if (!pendingDelete || busyId === pendingDelete.id) return;

    const { id } = pendingDelete;
    setActionError(null);
    setBusyId(id);
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setActionError(json.error || "Không thể xóa tài liệu.");
        return;
      }
      setDocs((prev) => prev.filter((d) => d.id !== id));
      if (pathname === `/documents/${id}`) {
        router.push("/documents");
      }
      router.refresh();
    } catch {
      setActionError("Lỗi kết nối khi xóa tài liệu.");
    } finally {
      setBusyId(null);
      setPendingDelete(null);
    }
  }

  function renderSidebarBody(mode: "pinned" | "floating" | "mobile") {
    return (
      <div className="flex h-full flex-col justify-between p-3">
        <div className="min-h-0 flex-1 overflow-y-auto">
          {/* Logo & nút ghim / ẩn nằm bên trái logo trên Desktop */}
          <div
            className={`flex items-center ${
              mode === "mobile" ? "justify-between px-1" : "gap-2"
            }`}
          >
            {mode !== "mobile" && (
              <button
                type="button"
                onClick={() => {
                  cancelCloseTimer();
                  if (mode === "floating") {
                    suppressHoverRef.current = false;
                    setCollapsed(false);
                    setHoverOpen(false);
                  } else {
                    suppressHoverRef.current = true;
                    setCollapsed(true);
                    setHoverOpen(false);
                  }
                }}
                aria-label={mode === "floating" ? "Ghim thanh bên" : "Ẩn thanh bên"}
                title={mode === "floating" ? "Ghim thanh bên" : "Ẩn thanh bên"}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors duration-150 hover:bg-hairline/70 hover:text-ink"
              >
                {mode === "floating" ? (
                  <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                )}
              </button>
            )}

            <Link
              href="/documents"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center"
            >
              <BrandMark />
            </Link>

            {mode === "mobile" && (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Đóng menu điều hướng"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors duration-150 hover:bg-hairline/70 hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Điều hướng chính */}
          <nav aria-label="Điều hướng chính" className="mt-4 space-y-1">
            <Link
              href="/documents"
              onClick={() => setMobileOpen(false)}
              className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isLibrary
                  ? "border border-hairline bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.05)]"
                  : "text-ink-secondary hover:bg-surface/60 hover:text-ink"
              }`}
            >
              <Library
                className={`h-4 w-4 shrink-0 ${
                  isLibrary ? "text-accent" : "text-ink-muted"
                }`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Thư viện</span>
            </Link>
          </nav>

          {/* Truy cập nhanh các tài liệu gần đây + menu 3 chấm đổi tên / xóa */}
          {docs.length > 0 && (
            <div className="mt-4 border-t border-hairline pt-4">
              <p className="mb-1.5 px-2.5 text-xs font-medium text-ink-muted">
                Mở gần đây
              </p>

              {actionError && (
                <p className="mb-2 rounded-md bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
                  {actionError}
                </p>
              )}

              <ul className="space-y-0.5">
                {docs.slice(0, 8).map((doc) => {
                  const activeDoc = pathname === `/documents/${doc.id}`;
                  const isMenuOpen = openMenuId === doc.id;
                  const isEditing = editingId === doc.id;
                  const isBusy = busyId === doc.id;

                  return (
                    <li
                      key={doc.id}
                      data-doc-menu
                      className="group relative flex items-center"
                    >
                      {isEditing ? (
                        <input
                          type="text"
                          autoFocus
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onBlur={() => void commitRename(doc.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void commitRename(doc.id);
                            } else if (e.key === "Escape") {
                              e.preventDefault();
                              setEditingId(null);
                            }
                          }}
                          aria-label="Đổi tên tài liệu"
                          className="h-8 w-full rounded-md border border-accent bg-surface px-2.5 text-xs text-ink focus:outline-none"
                        />
                      ) : (
                        <>
                          <Link
                            href={`/documents/${doc.id}`}
                            onClick={() => setMobileOpen(false)}
                            className={`flex h-8 min-w-0 flex-1 items-center rounded-lg pl-2.5 pr-8 text-xs transition-colors duration-150 ${
                              activeDoc
                                ? "border border-hairline bg-surface font-medium text-ink shadow-[0_1px_2px_rgba(28,25,23,0.05)]"
                                : "text-ink-secondary hover:bg-surface/60 hover:text-ink"
                            } ${isBusy ? "opacity-50" : ""}`}
                          >
                            <span className="truncate">{doc.title}</span>
                          </Link>

                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label={`Tùy chọn cho ${doc.title}`}
                            aria-expanded={isMenuOpen}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setAccountMenuOpen(false);
                                setOpenMenuId(isMenuOpen ? null : doc.id);
                              }}
                            className={`absolute right-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-ink-muted transition-opacity duration-150 hover:bg-hairline/70 hover:text-ink ${
                              isMenuOpen
                                ? "bg-hairline/70 text-ink opacity-100"
                                : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
                            }`}
                          >
                            <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              className="absolute right-1 top-full z-50 mt-1 w-36 rounded-lg border border-hairline bg-surface p-1 shadow-[0_8px_24px_rgba(28,25,23,0.12)]"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setDraftTitle(doc.title);
                                  setEditingId(doc.id);
                                }}
                                className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle"
                              >
                                <Pencil className="h-4 w-4 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                                <span>Đổi tên</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setMobileOpen(false);
                                  setPendingDelete(doc);
                                }}
                                className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-danger transition-colors duration-150 hover:bg-danger-soft"
                              >
                                <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Khu vực mức dùng & menu tài khoản ở đáy Sidebar */}
        <div className="mt-3 space-y-2.5 border-t border-hairline pt-3">
          {usage && <UsageBanner {...usage} />}

          <div data-account-menu className="relative">
            {accountMenuOpen && (
              <div
                ref={accountMenuRef}
                role="menu"
                aria-label="Menu tài khoản"
                className="animate-menu-pop-up absolute bottom-full left-0 right-0 z-50 mb-2.5 rounded-2xl border border-hairline-strong bg-surface p-2 shadow-[0_16px_40px_rgba(28,25,23,0.14),0_2px_8px_rgba(28,25,23,0.05)]"
              >
                <div className="flex items-center gap-2.5 rounded-xl border border-hairline bg-canvas px-3 py-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pine text-sm font-medium text-white">
                    {initial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="truncate text-sm font-semibold text-ink">
                        {userName.trim() || "Tài khoản của bạn"}
                      </p>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium ${
                          usage?.plan === "paid"
                            ? "bg-accent-soft text-accent"
                            : "bg-subtle text-ink-secondary"
                        }`}
                      >
                        {usage?.plan === "paid" ? "Trả phí" : "Miễn phí"}
                      </span>
                    </div>
                    <p className="truncate text-xs text-ink-muted">
                      {userEmail}
                    </p>
                  </div>
                </div>

                <div className="mt-1.5 space-y-0.5">
                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setMobileOpen(false);
                    }}
                    className={`flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-150 ${
                      pathname === "/profile"
                        ? "bg-subtle text-ink"
                        : "text-ink-secondary hover:bg-subtle hover:text-ink"
                    }`}
                  >
                    <User className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                    <span>Tài khoản</span>
                  </Link>

                  <Link
                    href="/profile?tab=settings"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setMobileOpen(false);
                    }}
                    className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink"
                  >
                    <Settings className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                    <span>Cài đặt</span>
                  </Link>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setMobileOpen(false);
                      setHelpOpen(true);
                    }}
                    className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink"
                  >
                    <CircleHelp className="h-4 w-4 shrink-0 text-ink-muted" strokeWidth={1.5} aria-hidden="true" />
                    <span>Trợ giúp &amp; Hướng dẫn</span>
                  </button>
                </div>

                <div className="my-1.5 border-t border-hairline" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setAccountMenuOpen(false);
                    void handleLogout();
                  }}
                  className="flex h-10 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-danger transition-colors duration-150 hover:bg-danger-soft"
                >
                  <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            )}

            <button
              ref={accountTriggerRef}
              type="button"
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              onClick={() => {
                setOpenMenuId(null);
                setAccountMenuOpen((prev) => !prev);
              }}
              className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-[background-color,border-color,box-shadow] duration-150 ${
                accountMenuOpen
                  ? "border-hairline-strong bg-surface shadow-[0_2px_10px_rgba(28,25,23,0.07)]"
                  : "border-transparent hover:border-hairline hover:bg-surface/80"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pine text-xs font-medium text-white">
                  {initial}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-ink-muted">
                    {userName.trim()
                      ? userEmail
                      : usage?.plan === "paid"
                        ? "Gói Trả phí"
                        : "Gói Miễn phí"}
                  </p>
                </div>
              </div>
              <ChevronUp
                className={`h-4 w-4 shrink-0 text-ink-muted transition-transform duration-150 ${
                  accountMenuOpen ? "rotate-180 text-ink" : ""
                }`}
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-canvas lg:flex"
      style={
        {
          "--sidebar-peek-offset": collapsed ? "44px" : "0px",
        } as React.CSSProperties
      }
    >
      {/* Sidebar cố định trên Desktop khi đang mở */}
      {!collapsed && (
        <aside className="hidden shrink-0 border-r border-hairline bg-sidebar lg:sticky lg:top-0 lg:block lg:h-screen lg:w-[248px]">
          {renderSidebarBody("pinned")}
        </aside>
      )}

      {/* Khi thu gọn hoàn toàn: chỉ hiện nút mở ở góc trái trên và vùng mép trái để hover xem nhanh */}
      {collapsed && (
        <>
          <div
            aria-hidden="true"
            onMouseEnter={openHoverSidebar}
            onMouseLeave={scheduleCloseSidebar}
            className="fixed bottom-0 left-0 top-0 z-30 hidden w-2.5 lg:block"
          />

          <button
            type="button"
            onMouseEnter={openHoverSidebar}
            onMouseLeave={scheduleCloseSidebar}
            onClick={() => {
              cancelCloseTimer();
              suppressHoverRef.current = false;
              setCollapsed(false);
              setHoverOpen(false);
            }}
            aria-label="Mở thanh bên"
            title="Di chuột để xem nhanh hoặc bấm để mở thanh bên"
            className="fixed left-3 top-3 z-40 hidden h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-ink-secondary transition-colors duration-150 hover:bg-hairline/70 hover:text-ink lg:inline-flex"
          >
            <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>

          <aside
            aria-hidden={!showFloatingSidebar}
            onMouseEnter={openHoverSidebar}
            onMouseLeave={scheduleCloseSidebar}
            className={`fixed inset-y-0 left-0 z-50 hidden w-[248px] border-r border-hairline bg-sidebar shadow-[4px_0_24px_rgba(28,25,23,0.08)] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] lg:block ${
              showFloatingSidebar
                ? "pointer-events-auto translate-x-0 opacity-100"
                : "pointer-events-none -translate-x-full opacity-0"
            }`}
          >
            {renderSidebarBody("floating")}
          </aside>
        </>
      )}

      {/* Thanh trên cùng cho Mobile */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-hairline bg-surface/95 px-4 backdrop-blur-sm lg:hidden">
        <Link href="/documents" className="inline-flex items-center">
          <BrandMark />
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Mở menu điều hướng"
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-hairline bg-canvas text-ink transition-colors duration-150 hover:bg-subtle"
        >
          <Menu className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </header>

      {/* Drawer menu trượt từ trái trên Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 max-w-[85vw] border-r border-hairline bg-sidebar shadow-xl">
            {renderSidebarBody("mobile")}
          </aside>
        </div>
      )}

      {/* Vùng nội dung chính */}
      <div className="min-w-0 flex-1">{children}</div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa tài liệu?"
        description={
          <>
            Bạn có chắc muốn xóa tài liệu{" "}
            <strong className="font-medium text-ink">
              &ldquo;{pendingDelete?.title}&rdquo;
            </strong>
            ? Toàn bộ lịch sử chat và đề thi của tài liệu này cũng sẽ bị xóa.
          </>
        }
        confirmLabel="Xóa tài liệu"
        loading={pendingDelete !== null && busyId === pendingDelete.id}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDeleteDoc()}
      />

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
