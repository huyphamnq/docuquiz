// Giới hạn cấu hình cho ứng dụng và gói miễn phí (dễ chỉnh sửa tại một nơi)
export const LIMITS = {
  // Dung lượng tối đa của mỗi file PDF tải lên (MB)
  maxFileSizeMB: 20,
  // Số trang tối đa của mỗi tài liệu PDF
  maxPages: 300,
  // Số tài liệu tối đa được tải lên mỗi tháng (gói miễn phí)
  freeMonthlyDocuments: 5,
  // Số câu hỏi đáp tối đa mỗi tháng (gói miễn phí)
  freeMonthlyQuestions: 50,
  // Số đề trắc nghiệm tối đa được tạo mỗi tháng (gói miễn phí)
  freeMonthlyExams: 10,
  // Độ dài tối đa của mỗi đoạn văn bản (chunk) khi chia tài liệu
  chunkMaxChars: 1200,
  // Số ký tự gối đầu giữa hai đoạn liên tiếp để không mất ngữ cảnh
  chunkOverlapChars: 200,
  // Ngưỡng ký tự tối thiểu để xác định PDF có lớp chữ (không phải bản scan)
  minExtractedChars: 30,
} as const;
