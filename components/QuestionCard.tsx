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
  TWK: "TWK - Tes Wawasan Kebangsaan",
  TIU: "TIU - Tes Intelegensi Umum",
  TKP: "TKP - Tes Karakteristik Pribadi",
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
    <div className="card" style={{ padding: "1.25rem" }}>
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "1rem",
          flexWrap: "wrap",
          marginBottom: "1rem",
          paddingBottom: "1rem",
          borderBottom: "1px solid #e5edf6",
        }}
      >
        <div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
            <span className={`badge badge-${question.category.toLowerCase()}`}>
              {CATEGORY_LABEL[question.category]}
            </span>
            <span className="badge badge-muted">{question.topic}</span>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Soal nomor <strong style={{ color: "#0f172a" }}>{question.number}</strong> dari 110
          </p>
        </div>
        <div style={{ textAlign: "right" }}>
          <span className="muted" style={{ fontSize: 12 }}>ID: {question.id}</span>
        </div>
      </div>

      <div style={{ marginBottom: "1.25rem" }}>
        <p style={{ margin: 0, fontSize: 17, lineHeight: 1.75, whiteSpace: "pre-wrap" }}>
          {question.question}
        </p>
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        {question.options.map((option) => {
          const active = selected === option.key;
          return (
            <label
              key={option.key}
              style={{
                display: "flex",
                gap: 12,
                alignItems: "flex-start",
                padding: "0.85rem 1rem",
                borderRadius: 10,
                border: "1px solid",
                borderColor: active ? "#0b6bb8" : "#d7e1ee",
                background: active ? "#eff6ff" : "#fff",
                cursor: "pointer",
              }}
            >
              <input
                type="radio"
                name={`question-${question.id}`}
                value={option.key}
                checked={active}
                onChange={() => onAnswer(question.id, option.key)}
                style={{ marginTop: 3, accentColor: "#0b4f8a" }}
              />
              <span
                style={{
                  minWidth: 28,
                  height: 28,
                  borderRadius: 8,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                  fontSize: 13,
                  background: active ? "#0b4f8a" : "#f1f5f9",
                  color: active ? "#fff" : "#334155",
                  flexShrink: 0,
                }}
              >
                {option.key}
              </span>
              <span style={{ lineHeight: 1.65, paddingTop: 2 }}>{option.text}</span>
            </label>
          );
        })}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 12,
          marginTop: "1.25rem",
          paddingTop: "1rem",
          borderTop: "1px solid #e5edf6",
          flexWrap: "wrap",
        }}
      >
        <button type="button" className="btn btn-secondary" onClick={onPrev} disabled={isFirst}>
          ← Soal Sebelumnya
        </button>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {!isLast && (
            <button type="button" className="btn btn-primary" onClick={onNext}>
              Simpan & Lanjut →
            </button>
          )}
          {isLast && (
            <button type="button" className="btn btn-primary" onClick={onFinish}>
              Selesai & Lihat Hasil
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
