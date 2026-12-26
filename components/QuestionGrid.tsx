"use client";

import type { AnswerKey, Question } from "@/types/cat";

interface QuestionGridProps {
  questions: Question[];
  answers: Record<string, AnswerKey | undefined>;
  currentIndex: number;
  onSelect: (index: number) => void;
  variant?: "sidebar" | "drawer";
}

interface Group {
  category: Question["category"];
  items: Array<{ question: Question; index: number }>;
}

function groupByCategory(questions: Question[]): Group[] {
  const groups: Group[] = [];
  questions.forEach((question, index) => {
    const last = groups[groups.length - 1];
    if (last && last.category === question.category) {
      last.items.push({ question, index });
    } else {
      groups.push({ category: question.category, items: [{ question, index }] });
    }
  });
  return groups;
}

export default function QuestionGrid({
  questions,
  answers,
  currentIndex,
  onSelect,
  variant = "sidebar",
}: QuestionGridProps) {
  const groups = groupByCategory(questions);
  const answeredCount = Object.keys(answers).length;

  return (
    <div
      className={
        variant === "drawer"
          ? "w-full min-w-0 px-4 sm:px-6 pb-6"
          : "w-full min-w-0 bg-white border border-[#DCE4EC] rounded-xl p-4 sm:p-5"
      }
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold tracking-[-0.02em] text-[#0F172A]">Navigasi Soal</h2>
        <span className="num text-xs font-medium text-[#526179] tabular-nums">
          {answeredCount} / {questions.length}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#475569]">
        <Legend label="Aktif" className="bg-[#0F4C81] border-[#0F4C81]" />
        <Legend label="Dijawab" className="bg-[#EBF3FA] border-[#0F4C81]" />
        <Legend label="Belum" className="bg-white border-[#DCE4EC]" />
      </div>

      <div className="mt-4 flex flex-col gap-4">
        {groups.map((group) => {
          const first = group.items[0].question.number;
          const last = group.items[group.items.length - 1].question.number;
          return (
            <div key={group.category}>
              <div className="mb-2 flex items-baseline justify-between gap-2 border-b border-[#DCE4EC] pb-1.5">
                <span className="num text-[11px] font-semibold tracking-wider text-[#0F4C81]">
                  {group.category}
                </span>
                <span className="num text-[11px] text-[#526179] tabular-nums">
                  {first}–{last}
                </span>
              </div>
              <div className="grid grid-cols-6 lg:grid-cols-5 gap-1.5">
                {group.items.map(({ question, index }) => {
                  const answered = Boolean(answers[question.id]);
                  const active = index === currentIndex;
                  return (
                    <button
                      key={question.id}
                      type="button"
                      onClick={() => onSelect(index)}
                      aria-current={active ? "step" : undefined}
                      aria-label={`Soal ${question.number} (${question.category})${answered ? ", sudah dijawab" : ""}`}
                      className={[
                        "num h-11 min-w-0 rounded-lg border text-xs font-semibold tabular-nums",
                        "transition-all duration-150 active:scale-[0.99]",
                        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]",
                        active
                          ? "bg-[#0F4C81] border-[#0F4C81] text-white"
                          : answered
                            ? "bg-[#EBF3FA] border-[#0F4C81] text-[#0F4C81] hover:bg-[#DCEBF7]"
                            : "bg-white border-[#DCE4EC] text-[#475569] hover:border-[#B8C7D6] hover:text-[#0F172A]",
                      ].join(" ")}
                    >
                      {question.number}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Legend({ label, className }: { label: string; className: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`h-3 w-3 rounded-[3px] border ${className}`} aria-hidden />
      {label}
    </span>
  );
}
