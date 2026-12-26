"use client";

import type { AnswerKey, Question } from "@/types/cat";

interface QuestionGridProps {
  questions: Question[];
  answers: Record<string, AnswerKey | undefined>;
  currentIndex: number;
  onSelect: (index: number) => void;
}

function categoryColor(category: Question["category"]): string {
  if (category === "TWK") return "#1e40af";
  if (category === "TIU") return "#166534";
  return "#92400e";
}

export default function QuestionGrid({
  questions,
  answers,
  currentIndex,
  onSelect,
}: QuestionGridProps) {
  return (
    <div className="card" style={{ padding: "1rem" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "0.75rem",
          gap: "0.5rem",
          flexWrap: "wrap",
        }}
      >
        <h2 style={{ margin: 0, fontSize: 16 }}>Navigasi Soal</h2>
        <span className="muted" style={{ fontSize: 12 }}>
          {Object.keys(answers).length} / {questions.length} terjawab
        </span>
      </div>

      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "0.75rem", flexWrap: "wrap" }}>
        <Legend color="#0b4f8a" label="Aktif" />
        <Legend color="#16a34a" label="Sudah dijawab" />
        <Legend color="#e2e8f0" label="Belum dijawab" border="#cbd5e1" />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(10, minmax(0, 1fr))",
          gap: 6,
        }}
      >
        {questions.map((question, index) => {
          const answered = Boolean(answers[question.id]);
          const active = index === currentIndex;
          const base = answered ? "#16a34a" : "#f8fafc";
          const text = answered ? "#ffffff" : "#334155";
          return (
            <button
              key={question.id}
              type="button"
              onClick={() => onSelect(index)}
              title={`Soal ${question.number} (${question.category})`}
              style={{
                height: 34,
                borderRadius: 8,
                border: active ? "2px solid #0b4f8a" : "1px solid #cbd5e1",
                background: active ? "#0b4f8a" : base,
                color: active ? "#ffffff" : text,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                padding: 0,
                position: "relative",
              }}
            >
              {question.number}
              <span
                aria-hidden
                style={{
                  position: "absolute",
                  bottom: 2,
                  left: "50%",
                  transform: "translateX(-50%)",
                  width: 14,
                  height: 2,
                  borderRadius: 2,
                  background: active ? "rgba(255,255,255,0.8)" : categoryColor(question.category),
                  opacity: answered && !active ? 0 : 1,
                }}
              />
            </button>
          );
        })}
      </div>

      <p className="muted" style={{ margin: "0.75rem 0 0", fontSize: 12 }}>
        Garis kecil di bawah nomor menunjukkan kategori: biru TWK, hijau TIU, kuning TKP.
      </p>
    </div>
  );
}

function Legend({ color, label, border }: { color: string; label: string; border?: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: "#475569" }}>
      <span
        style={{
          width: 12,
          height: 12,
          borderRadius: 3,
          background: color,
          border: `1px solid ${border ?? color}`,
        }}
      />
      {label}
    </span>
  );
}
