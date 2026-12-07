interface BrandMarkProps {
  inverse?: boolean;
}

// Biểu trưng hình học phẳng lấy cảm hứng từ trang sách mở và dấu trang
export function BrandMark({ inverse = false }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2">
      <svg
        width="20"
        height="20"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        className={`shrink-0 ${inverse ? "text-white" : "text-accent"}`}
      >
        <path
          d="M3.25 4.25C3.25 3.56 3.81 3 4.5 3H9.5V16.25C8.1 15.35 6.45 14.9 4.5 14.9C3.81 14.9 3.25 14.34 3.25 13.65V4.25Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M16.75 4.25C16.75 3.56 16.19 3 15.5 3H10.5V16.25C11.9 15.35 13.55 14.9 15.5 14.9C16.19 14.9 16.75 14.34 16.75 13.65V4.25Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M12.75 3V8.25L14.25 7.15L15.75 8.25V3"
          fill="currentColor"
        />
      </svg>
      <span
        className={`font-serif text-lg font-semibold leading-none tracking-tight ${
          inverse ? "text-white" : "text-ink"
        }`}
      >
        DocuQuiz
      </span>
    </span>
  );
}
