"use client";

import type { AnswerKey, Question } from "@/types/cat";

interface QuestionCardProps {
  question: Question;
  selected?: AnswerKey;
  onAnswer: (questionId: string, answer: AnswerKey) => void;
  onPrev: () => void;
  onNext: () => void;
  onFinish: () => void;
  isFirst: boolean;
  isLast: boolean;
}

const CATEGORY_LABEL: Record<Question["category"], string> = {
  TWK: "TWK · Tes Wawasan Kebangsaan",
  TIU: "TIU · Tes Intelegensi Umum",
  TKP: "TKP · Tes Karakteristik Pribadi",
};

export default function QuestionCard({
  question,
  selected,
  onAnswer,
  onPrev,
  onNext,
  onFinish,
  isFirst,
  isLast,
}: QuestionCardProps) {
  return (
    <div className="w-full min-w-0 bg-white border border-[#DCE4EC] rounded-xl p-5 sm:p-8">
      <div className="flex w-full min-w-0 flex-wrap items-start justify-between gap-3 border-b border-[#DCE4EC] pb-4">
        <div className="min-w-0">
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex w-full min-w-0 break-words items-center rounded-md bg-[#EBF3FA] text-[#0F4C81] px-2.5 py-1 text-[11px] font-semibold tracking-wide sm:w-auto">
              {CATEGORY_LABEL[question.category]}
            </span>
            <span className="inline-flex w-full min-w-0 break-words items-center rounded-md border border-[#DCE4EC] bg-[#F8FAFC] text-[#475569] px-2.5 py-1 text-[11px] font-medium sm:w-auto">
              {question.topic}
            </span>
          </div>
          <p className="mt-2.5 text-xs text-[#526179]">
            Soal nomor{" "}
            <strong className="num font-semibold tabular-nums text-[#0F172A]">{question.number}</strong>{" "}
            dari <span className="num tabular-nums">110</span>
          </p>
        </div>
        <span className="num rounded-lg border border-[#DCE4EC] bg-[#F8FAFC] px-3 py-1.5 text-sm font-semibold tabular-nums text-[#0F4C81]">
          {question.number} / 110
        </span>
      </div>

      <p className="mt-5 w-full min-w-0 break-words text-base sm:text-[17px] font-medium leading-[1.6] text-[#0F172A] whitespace-pre-wrap">
        {question.question}
      </p>

      <div className="mt-6 flex w-full min-w-0 flex-col gap-2.5" role="radiogroup" aria-label={`Pilihan jawaban soal ${question.number}`}>
        {question.options.map((option) => {
          const active = selected === option.key;
          return (
            <label
              key={option.key}
              className={[
                "flex min-h-12 w-full min-w-0 items-center gap-3 rounded-lg border px-3.5 py-2.5 cursor-pointer",
                "transition-all duration-150 active:scale-[0.99]",
                "focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0F4C81]",
                active
                  ? "bg-[#EBF3FA] border-[#0F4C81]"
                  : "bg-white border-[#DCE4EC] hover:border-[#B8C7D6] hover:bg-[#F8FAFC]",
              ].join(" ")}
            >
              <input
                type="radio"
                name={`question-${question.id}`}
                value={option.key}
                checked={active}
                onChange={() => onAnswer(question.id, option.key)}
                className="sr-only"
              />
              <span
                className={[
                  "num flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums",
                  active ? "bg-[#0F4C81] text-white" : "bg-[#F8FAFC] border border-[#DCE4EC] text-[#475569]",
                ].join(" ")}
                aria-hidden
              >
                {option.key}
              </span>
              <span className="min-w-0 break-words text-sm leading-[1.6] text-[#0F172A]">{option.text}</span>
            </label>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#DCE4EC] pt-5">
        <button
          type="button"
          className="btn btn-secondary h-11 px-4 text-sm"
          onClick={onPrev}
          disabled={isFirst}
        >
          ← Soal Sebelumnya
        </button>

        <div className="flex flex-wrap gap-3">
          {!isLast && (
            <button type="button" className="btn btn-primary h-11 px-4 text-sm" onClick={onNext}>
              Simpan & Lanjut →
            </button>
          )}
          {isLast && (
            <button type="button" className="btn btn-primary h-11 px-4 text-sm" onClick={onFinish}>
              Selesai & Lihat Hasil
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
