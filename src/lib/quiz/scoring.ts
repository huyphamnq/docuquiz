import type { QuizQuestion } from "@/lib/quiz/schema";

export interface GradedQuestionDetail {
  index: number;
  selected: number | null;
  correctIndex: number;
  isCorrect: boolean;
}

export interface GradeResult {
  correctCount: number;
  total: number;
  score: number;
  details: GradedQuestionDetail[];
}

// Chấm điểm bài làm theo thang 10, làm tròn 2 chữ số thập phân
export function gradeAttempt(
  questions: QuizQuestion[],
  answers: (number | null)[]
): GradeResult {
  const details: GradedQuestionDetail[] = questions.map((q, index) => {
    const selected =
      typeof answers[index] === "number" ? answers[index] : null;
    const isCorrect = selected === q.correct_index;
    return {
      index,
      selected,
      correctIndex: q.correct_index,
      isCorrect,
    };
  });

  const total = questions.length;
  const correctCount = details.filter((d) => d.isCorrect).length;
  const score =
    total > 0 ? Number(((correctCount / total) * 10).toFixed(2)) : 0;

  return { correctCount, total, score, details };
}
