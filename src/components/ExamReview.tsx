import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Award,
  RotateCcw,
  Lightbulb,
} from "lucide-react";
import type { ExamAttempt } from "../types";

interface ExamReviewProps {
  attempt: ExamAttempt;
  onBack: () => void;
  onRetake?: (examId: string) => void;
}

export const ExamReview: React.FC<ExamReviewProps> = ({
  attempt,
  onBack,
  onRetake,
}) => {
  const [filterMode, setFilterMode] = useState<"all" | "incorrect">("all");
  const mins = Math.floor(attempt.timeSpentSeconds / 60);
  const secs = attempt.timeSpentSeconds % 60;

  const correctCount = useMemo(
    () => attempt.questionResults.filter((r) => r.isCorrect).length,
    [attempt.questionResults]
  );
  const incorrectCount = attempt.questionResults.length - correctCount;

  const visibleResults = useMemo(() => {
    if (filterMode === "incorrect") {
      return attempt.questionResults.filter((r) => !r.isCorrect);
    }
    return attempt.questionResults;
  }, [attempt.questionResults, filterMode]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-[#9cb4cb] hover:text-slate-900 dark:hover:text-[#e9f3fb]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        {onRetake && (
          <button
            type="button"
            onClick={() => onRetake(attempt.examId)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-[#25afd2] text-[#020d20] hover:bg-[#3cc0e1] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retake Exam
          </button>
        )}
      </div>

      <div className="rounded-2xl groar-card-surface overflow-hidden">
        <div
          className="h-1.5 w-full"
          style={{
            background: "linear-gradient(90deg, #25afd2 0%, #6de18b 50%, #e2b000 100%)",
          }}
        />
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-[#25afd2]">
              {attempt.examCategory || "Driving Theory"} ·{" "}
              {new Date(attempt.createdAt).toLocaleString()}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-[#e9f3fb] mt-1">
              {attempt.examTitle}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-[#9cb4cb]">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#25afd2]" />
                Time: {mins}m {secs}s
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Award className="w-3.5 h-3.5 text-[#e2b000]" />
                Score: {attempt.score} / {attempt.totalMarks}
              </span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-[#6de18b]">
                {correctCount} Correct
              </span>
              <span className="font-mono tabular-nums text-red-600 dark:text-red-400">
                {incorrectCount} Incorrect
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-[#e9f3fb]">
                {attempt.percentage}%
              </div>
              <div
                className={`text-xs font-semibold ${
                  attempt.passed
                    ? "text-emerald-700 dark:text-[#6de18b]"
                    : "text-red-600 dark:text-red-400"
                }`}
              >
                {attempt.passed ? "Passed" : "Needs Practice"}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/80 dark:bg-[#091628] border border-slate-300 dark:border-[#2c394a]">
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filterMode === "all"
                ? "bg-[#132741] text-[#e9f3fb]"
                : "text-slate-600 dark:text-[#9cb4cb]"
            }`}
          >
            All Questions ({attempt.questionResults.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("incorrect")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              filterMode === "incorrect"
                ? "bg-[#132741] text-[#e9f3fb]"
                : "text-slate-600 dark:text-[#9cb4cb]"
            }`}
          >
            Incorrect & Corrections ({incorrectCount})
          </button>
        </div>

        <span className="text-xs text-slate-500 dark:text-[#9cb4cb]">
          Review each correction below before retaking the exam
        </span>
      </div>

      {visibleResults.length === 0 ? (
        <div className="p-8 rounded-2xl groar-card-surface text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-[#6de18b] mx-auto" />
          <div className="font-semibold text-sm text-slate-900 dark:text-[#e9f3fb]">
            All questions were answered correctly!
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleResults.map((res, idx) => {
            const expectedText = res.correctAnswer || res.expectedResponse || "—";
            const correctionNote =
              res.explanation ||
              res.feedback ||
              (res.questionType === "short_answer" && res.markingRubric
                ? `Marking guide: ${res.markingRubric}`
                : expectedText !== "—"
                ? `Remember for next time: the correct answer is "${expectedText}".`
                : "");

            return (
              <div
                key={res.questionId || idx}
                className="p-5 rounded-2xl groar-card-surface space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono text-slate-500 dark:text-[#9cb4cb]">
                      Question {res.questionNumber} · {res.marksAwarded} / {res.maxMarks} marks
                    </div>
                    <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-[#e9f3fb]">
                      {res.questionText}
                    </p>
                  </div>
                  {res.isCorrect ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-[#6de18b] shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Correct
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 shrink-0">
                      <XCircle className="w-4 h-4" />
                      Incorrect
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div
                    className={`p-3 rounded-xl border ${
                      res.isCorrect
                        ? "bg-emerald-500/10 border-emerald-500/30"
                        : "bg-red-500/10 border-red-500/30"
                    }`}
                  >
                    <div className="font-semibold text-slate-500 dark:text-[#9cb4cb] mb-1">
                      Your Answer
                    </div>
                    <div
                      className={
                        res.isCorrect
                          ? "text-emerald-700 dark:text-[#6de18b] font-medium"
                          : "text-red-700 dark:text-red-300 font-medium"
                      }
                    >
                      {res.studentAnswer || "No answer submitted"}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                    <div className="font-semibold text-slate-500 dark:text-[#9cb4cb] mb-1">
                      Correct Answer
                    </div>
                    <div className="text-emerald-700 dark:text-[#6de18b] font-medium">
                      {expectedText}
                    </div>
                  </div>
                </div>

                {correctionNote && (
                  <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-[#091628] border border-slate-200 dark:border-[#2c394a] text-xs text-slate-700 dark:text-[#e9f3fb] space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold text-[#25afd2]">
                      <Lightbulb className="w-3.5 h-3.5" />
                      Correction & Study Note
                    </div>
                    <p className="text-slate-700 dark:text-[#c7d8e8] leading-relaxed">
                      {correctionNote}
                    </p>
                    {res.feedback && res.explanation && (
                      <p className="text-slate-500 dark:text-[#9cb4cb]">
                        Marker feedback: {res.feedback}
                      </p>
                    )}
                    {res.questionType === "short_answer" && res.markingRubric && (
                      <p className="text-slate-500 dark:text-[#9cb4cb]">
                        Rubric: {res.markingRubric}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {onRetake && (
        <div className="pt-2 flex justify-center">
          <button
            type="button"
            onClick={() => onRetake(attempt.examId)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold bg-[#25afd2] text-[#020d20] hover:bg-[#3cc0e1] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Retake This Exam Now
          </button>
        </div>
      )}
    </div>
  );
};
