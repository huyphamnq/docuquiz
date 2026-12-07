// Giới hạn số trang luôn nằm trong khoảng hợp lệ [1, totalPages]
export function clampPageNumber(page: number, totalPages: number): number {
  const safeTotal = Number.isFinite(totalPages) && totalPages >= 1 ? Math.floor(totalPages) : 1;
  if (!Number.isFinite(page)) return 1;
  const rounded = Math.floor(page);
  if (rounded < 1) return 1;
  if (rounded > safeTotal) return safeTotal;
  return rounded;
}

// Giới hạn tỷ lệ chia đôi màn hình (%) trong khoảng an toàn [min, max]
export function clampSplitPercent(value: number, min = 32, max = 68): number {
  if (!Number.isFinite(value)) return 50;
  const clamped = Math.min(max, Math.max(min, value));
  return Math.round(clamped * 10) / 10;
}

// Chỉ render canvas của các trang quanh trang hiện tại để cuộn lướt mượt với tài liệu dài
export function shouldRenderPdfPage(
  pageNum: number,
  currentPage: number,
  totalPages: number,
  buffer = 3
): boolean {
  if (totalPages <= 10) return true;
  return Math.abs(pageNum - currentPage) <= buffer;
}
