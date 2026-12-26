import {
  PASSING_TOTAL,
  SUBTEST_ORDER,
  SUBTESTS,
  TARGET_BPS_MAX,
  TARGET_BPS_MIN,
  scoreQuestion,
  type ExamResult,
  type TopicAccuracy,
} from "@/lib/scoring";
import type { AnswerKey, Question } from "@/types/cat";

interface PdfSummaryProps {
  result: ExamResult;
  weakTopics: TopicAccuracy[];
  generatedAt: string;
  isFallback: boolean;
  questions: Question[];
  answers: Record<string, AnswerKey | undefined>;
}

function statusLabel(passed: boolean): string {
  return passed ? "LULUS" : "BELUM LULUS";
}

/** Soal yang perlu dipelajari: TWK/TIU salah/kosong, TKP dapat bobot < 4. */
function needsReview(question: Question, answer: AnswerKey | undefined): boolean {
  if (question.category === "TKP") {
    return scoreQuestion(question, answer) < 4;
  }
  return answer !== question.correctAnswer;
}

function answerLabel(question: Question, answer: AnswerKey | undefined): string {
  if (!answer) return "Kosong (tidak dijawab)";
  if (question.category === "TKP") {
    const option = question.options.find((o) => o.key === answer);
    return `${answer} — bobot ${option?.weight ?? 0}`;
  }
  return `${answer}${answer === question.correctAnswer ? " (benar)" : ""}`;
}

function correctLabel(question: Question): string {
  if (question.category === "TKP") {
    return `${question.correctAnswer} — bobot 5`;
  }
  return question.correctAnswer;
}

export default function PdfSummary({
  result,
  weakTopics,
  generatedAt,
  isFallback,
  questions,
  answers,
}: PdfSummaryProps) {
  const reviewItems = questions
    .filter((question) => needsReview(question, answers[question.id]))
    .sort((a, b) => a.number - b.number);
  const reviewCountByCategory = SUBTEST_ORDER.reduce(
    (acc, category) => {
      acc[category] = reviewItems.filter((q) => q.category === category).length;
      return acc;
    },
    {} as Record<(typeof SUBTEST_ORDER)[number], number>,
  );

  return (
    <section className="pdf-summary card" style={{ padding: "1.25rem" }}>
      <header className="pdf-header" style={{ marginBottom: "1rem", borderBottom: "2px solid #dbe7f3", paddingBottom: "0.9rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "flex-start" }}>
          <div>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 800, letterSpacing: "0.08em", color: "#0b4f8a" }}>
              RINGKASAN HASIL SIMULASI
            </p>
            <h2 style={{ margin: "0.25rem 0 0.2rem", fontSize: 24, lineHeight: 1.2 }}>
              CAT SKD CPNS — Target BPS
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              Dibuat: {generatedAt}
              {isFallback ? " • Mode Cadangan" : " • Mode AI/Campuran"}
            </p>
          </div>
          <div
            className="pdf-total"
            style={{
              minWidth: 180,
              padding: "0.75rem 1rem",
              borderRadius: 12,
              background: result.passed ? "#ecfdf5" : "#fef2f2",
              border: `1px solid ${result.passed ? "#bbf7d0" : "#fecaca"}`,
              textAlign: "right",
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: "#475569" }}>TOTAL SKOR</div>
            <div style={{ fontSize: 32, fontWeight: 900, lineHeight: 1.1, color: "#0f172a" }}>
              {result.totalScore}
              <span style={{ fontSize: 14, fontWeight: 700, color: "#64748b" }}> / {result.maxTotalScore}</span>
            </div>
            <div style={{ fontSize: 12, fontWeight: 800, color: result.passed ? "#166534" : "#b91c1c", marginTop: 4 }}>
              {statusLabel(result.passed)}
            </div>
          </div>
        </div>
      </header>

      <div className="pdf-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0.75rem", marginBottom: "0.9rem" }}>
        {SUBTEST_ORDER.map((category) => {
          const sub = result.perSubtest[category];
          const info = SUBTESTS[category];
          return (
            <div
              key={category}
              className="pdf-card"
              style={{
                border: "1px solid #dbe7f3",
                borderRadius: 12,
                padding: "0.85rem",
                background: "#fbfdff",
                breakInside: "avoid",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: "#0b4f8a" }}>{category}</div>
                  <div style={{ fontSize: 11, color: "#64748b" }}>{info.name}</div>
                </div>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 800,
                    padding: "0.2rem 0.45rem",
                    borderRadius: 999,
                    background: sub.passed ? "#dcfce7" : "#fee2e2",
                    color: sub.passed ? "#166534" : "#b91c1c",
                  }}
                >
                  {sub.passed ? "LULUS PG" : "DI BAWAH PG"}
                </span>
              </div>
              <div style={{ marginTop: 8, fontSize: 26, fontWeight: 900, color: "#0f172a", lineHeight: 1 }}>
                {sub.score}
                <span style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}> / {sub.maxScore}</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: "#475569", lineHeight: 1.6 }}>
                PG: {info.passingGrade} • Benar/nilai penuh: {sub.correct}/{sub.total}
                <br />
                Terjawab: {sub.answered}/{sub.total}
              </div>
            </div>
          );
        })}
      </div>

      <div className="pdf-card" style={{ border: "1px solid #dbe7f3", borderRadius: 12, padding: "0.85rem 1rem", marginBottom: "0.9rem", breakInside: "avoid" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>Status Passing Grade & Target Aman BPS</div>
            <div style={{ fontSize: 12, color: "#475569", marginTop: 4, lineHeight: 1.7 }}>
              Passing grade total minimal <strong>{PASSING_TOTAL}</strong> dan wajib lulus ketiga subtes.
              Target aman BPS: <strong>{TARGET_BPS_MIN}-{TARGET_BPS_MAX}</strong>.
            </div>
          </div>
          <div style={{ textAlign: "right", fontSize: 12, lineHeight: 1.8 }}>
            <div>
              Status PG:{" "}
              <strong style={{ color: result.passed ? "#166534" : "#b91c1c" }}>
                {result.passed ? "LULUS" : "BELUM LULUS"}
              </strong>
            </div>
            <div>
              Jarak ke target aman:{" "}
              <strong style={{ color: result.targetReached ? "#166534" : "#b45309" }}>
                {result.targetReached ? `Tercapai (+${result.totalScore - TARGET_BPS_MIN})` : `${result.gapToTarget} poin lagi`}
              </strong>
            </div>
          </div>
        </div>
      </div>

      <div className="pdf-two-col" style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: "0.9rem" }}>
        <div className="pdf-card" style={{ border: "1px solid #dbe7f3", borderRadius: 12, padding: "0.85rem 1rem", breakInside: "avoid" }}>
          <h3 style={{ margin: "0 0 0.6rem", fontSize: 14, color: "#0f172a" }}>Analisis Kelemahan per Topik</h3>
          {weakTopics.length === 0 ? (
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>Belum ada data jawaban untuk dianalisis.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#475569" }}>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dbe7f3" }}>Topik</th>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dbe7f3" }}>Subtes</th>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dbe7f3" }}>Akurasi</th>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dbe7f3" }}>Skor</th>
                </tr>
              </thead>
              <tbody>
                {weakTopics.map((topic) => (
                  <tr key={`${topic.category}-${topic.topic}`}>
                    <td style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #eef3f8" }}>{topic.topic}</td>
                    <td style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #eef3f8" }}>{topic.category}</td>
                    <td style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #eef3f8", fontWeight: 700, color: topic.accuracy < 0.6 ? "#b91c1c" : "#b45309" }}>
                      {Math.round(topic.accuracy * 100)}%
                    </td>
                    <td style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #eef3f8" }}>{topic.score}/{topic.maxScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="pdf-card" style={{ border: "1px solid #dbe7f3", borderRadius: 12, padding: "0.85rem 1rem", breakInside: "avoid" }}>
          <h3 style={{ margin: "0 0 0.6rem", fontSize: 14, color: "#0f172a" }}>Trik Cepat untuk Topik Lemah</h3>
          {weakTopics.length === 0 ? (
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>Tidak ada rekomendasi khusus.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: 11, color: "#334155", lineHeight: 1.7 }}>
              {weakTopics.slice(0, 4).map((topic) => (
                <li key={`${topic.category}-${topic.topic}-tip`} style={{ marginBottom: 6 }}>
                  <strong>{topic.topic}:</strong> {topic.quickTrick}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <section className="pdf-review" style={{ marginTop: "1.25rem" }}>
        <div
          className="pdf-card"
          style={{
            borderBottom: "2px solid #dbe7f3",
            paddingBottom: "0.6rem",
            marginBottom: "0.75rem",
            breakInside: "avoid",
          }}
        >
          <h3 style={{ margin: 0, fontSize: 15, color: "#0f172a" }}>
            Pembahasan &amp; Pembelajaran
          </h3>
          <p className="muted" style={{ margin: "0.35rem 0 0", fontSize: 11, lineHeight: 1.6 }}>
            Hanya soal yang perlu diperbaiki: TWK/TIU salah atau tidak dijawab, serta TKP dengan bobot &lt; 4.
            Total {reviewItems.length} soal — TWK {reviewCountByCategory.TWK}, TIU {reviewCountByCategory.TIU},
            TKP {reviewCountByCategory.TKP}.
          </p>
        </div>

        {reviewItems.length === 0 ? (
          <div
            className="pdf-card pdf-question-card"
            style={{ border: "1px solid #dbe7f3", borderRadius: 12, padding: "0.85rem 1rem", fontSize: 12 }}
          >
            Tidak ada soal yang perlu dibahas. Pertahankan pola pengerjaan ini.
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {reviewItems.map((question) => (
              <article
                key={question.id}
                className="pdf-card pdf-question-card"
                style={{
                  border: "1px solid #dbe7f3",
                  borderRadius: 12,
                  padding: "0.8rem 0.9rem",
                  breakInside: "avoid",
                  pageBreakInside: "avoid",
                  background: "#fff",
                }}
              >
                <header
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    alignItems: "baseline",
                    flexWrap: "wrap",
                    marginBottom: 6,
                  }}
                >
                  <span style={{ fontWeight: 800, fontSize: 12, color: "#0b4f8a" }}>
                    No. {question.number}
                  </span>
                  <span style={{ fontSize: 11, color: "#475569", fontWeight: 700 }}>
                    {question.category} • {question.topic}
                  </span>
                </header>

                <p style={{ margin: "0 0 6px", fontSize: 11, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                  {question.question}
                </p>

                <div
                  style={{
                    display: "flex",
                    gap: "0.4rem 1rem",
                    flexWrap: "wrap",
                    fontSize: 11,
                    marginBottom: 6,
                  }}
                >
                  <span>
                    <strong>Jawaban Anda:</strong>{" "}
                    <span style={{ color: "#b91c1c" }}>{answerLabel(question, answers[question.id])}</span>
                  </span>
                  <span>
                    <strong>Kunci:</strong>{" "}
                    <span style={{ color: "#166534", fontWeight: 700 }}>{correctLabel(question)}</span>
                  </span>
                </div>

                <p style={{ margin: "4px 0", fontSize: 11, lineHeight: 1.6 }}>
                  <strong>Pembahasan:</strong> {question.explanation}
                </p>
                <p style={{ margin: "4px 0 0", fontSize: 11, lineHeight: 1.6, color: "#334155" }}>
                  <strong>Trik cepat:</strong> {question.quickTrick}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <p className="muted" style={{ margin: "0.85rem 0 0", fontSize: 10 }}>
        *Ringkasan ini untuk latihan pribadi. Aturan skor: TWK/TIU benar 5, salah/kosong 0; TKP bobot 1-5.
      </p>
    </section>
  );
}
