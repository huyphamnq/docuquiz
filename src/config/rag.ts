// Cấu hình tập trung các ngưỡng tìm kiếm, chia đoạn và kiểm chứng cho chuỗi RAG & LLM
export const RAG_CONFIG = {
  // Tìm kiếm lai (Hybrid RRF)
  chatMinSimilarity: 0.35,
  quizTopicMinSimilarity: 0.3,
  rrfK: 60,
  vectorWeight: 0.6,
  ftsWeight: 0.4,
  maxSearchKeywords: 12,

  // Ngữ cảnh hỏi đáp & lịch sử hội thoại
  chatMatchCount: 8,
  chatNeighborTopK: 3,
  chatMaxChunks: 10,
  chatMaxChars: 12000,
  overviewMaxChunks: 14,
  overviewMaxChars: 14000,
  chatHistoryFetchLimit: 6,
  chatPromptHistoryLimit: 4,

  // Tạo đề & kiểm chứng bằng chứng
  quizRangeMaxChunks: 26,
  quizTopicMatchCount: 14,
  quizTopicMaxChunks: 24,
  quizMaxChars: 28000,
  quizMinCharsFloor: 120,
  quizMinCharsPerQuestion: 40,
  quizJaccardThreshold: 0.75,
  quizQuoteMatchThreshold: 0.7,
  quizMaxRepairAttempts: 2,

  // Tiền xử lý PDF & nối cầu qua trang
  edgeStripMinPages: 5,
  edgeStripRatio: 0.6,
  edgeLineMaxChars: 100,
  crossPageBridgeMaxChars: 350,

  // Nhiệt độ sinh văn bản của Gemini
  chatTemperature: 0.15,
  quizTemperature: 0.3,
  rewriteTemperature: 0,
} as const;
