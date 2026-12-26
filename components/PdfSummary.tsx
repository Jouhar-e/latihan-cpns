import {
  PASSING_TOTAL,
  SUBTEST_ORDER,
  SUBTESTS,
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
  return passed ? "LULUS PG" : "BELUM LULUS PG";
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
    <section className="pdf-summary card p-5 sm:p-8">
      <header className="pdf-header" style={{ marginBottom: "1rem", borderBottom: "2px solid #dce4ec", paddingBottom: "0.9rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "flex-start" }}>
          <div className="min-w-0">
            <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "#0f4c81", textTransform: "uppercase" }}>
              Ringkasan Hasil Simulasi
            </p>
            <h2 style={{ margin: "0.3rem 0 0.2rem", fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.2, color: "#0f172a" }}>
              CAT SKD CPNS — Ringkasan Hasil
            </h2>
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>
              Dibuat: {generatedAt}
              {isFallback ? " • Mode Cadangan" : " • Mode AI/Campuran"}
            </p>
          </div>
          <div
            className="pdf-total"
            style={{
              minWidth: 170,
              padding: "0.7rem 1rem",
              borderRadius: 10,
              background: "#f8fafc",
              border: "1px solid #dce4ec",
              textAlign: "right",
              breakInside: "avoid",
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", color: "#526179", textTransform: "uppercase" }}>
              Total Skor
            </div>
            <div className="num" style={{ fontSize: 30, fontWeight: 600, lineHeight: 1.15, color: "#0f172a", fontVariantNumeric: "tabular-nums" }}>
              {result.totalScore}
              <span style={{ fontSize: 13, fontWeight: 500, color: "#526179" }}> / {result.maxTotalScore}</span>
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, color: result.passed ? "#0f4c81" : "#475569", marginTop: 4 }}>
              {statusLabel(result.passed)}
            </div>
          </div>
        </div>
      </header>

      <div className="pdf-grid" style={{ marginBottom: "0.9rem" }}>
        {SUBTEST_ORDER.map((category) => {
          const sub = result.perSubtest[category];
          const info = SUBTESTS[category];
          return (
            <div
              key={category}
              className="pdf-card"
              style={{
                border: "1px solid #dce4ec",
                borderRadius: 10,
                padding: "0.85rem",
                background: "#ffffff",
                breakInside: "avoid",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                <div className="min-w-0">
                  <div className="num" style={{ fontSize: 12, fontWeight: 700, color: "#0f4c81" }}>{category}</div>
                  <div style={{ fontSize: 11, color: "#526179" }}>{info.name}</div>
                </div>
                <span
                  style={{
                    flexShrink: 0,
                    fontSize: 10,
                    fontWeight: 700,
                    padding: "0.2rem 0.45rem",
                    borderRadius: 999,
                    background: sub.passed ? "#ebf3fa" : "#f8fafc",
                    border: sub.passed ? "1px solid #ebf3fa" : "1px solid #dce4ec",
                    color: sub.passed ? "#0f4c81" : "#526179",
                  }}
                >
                  {sub.passed ? "LULUS PG" : "DI BAWAH PG"}
                </span>
              </div>
              <div className="num" style={{ marginTop: 10, fontSize: 24, fontWeight: 600, color: "#0f172a", lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>
                {sub.score}
                <span style={{ fontSize: 12, fontWeight: 500, color: "#526179" }}> / {sub.maxScore}</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: "#475569", lineHeight: 1.6 }}>
                PG: <span className="num">{info.passingGrade}</span> • Benar/nilai penuh:{" "}
                <span className="num">{sub.correct}/{sub.total}</span>
                <br />
                Terjawab: <span className="num">{sub.answered}/{sub.total}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="pdf-card" style={{ border: "1px solid #dce4ec", borderRadius: 10, padding: "0.85rem 1rem", marginBottom: "0.9rem", breakInside: "avoid", background: "#f8fafc" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>Status Passing Grade Resmi BKN</div>
            <div style={{ fontSize: 12, color: "#475569", marginTop: 4, lineHeight: 1.7 }}>
              Passing grade resmi: <strong className="num">TWK {SUBTESTS.TWK.passingGrade}</strong>,{" "}
              <strong className="num">TIU {SUBTESTS.TIU.passingGrade}</strong>,{" "}
              <strong className="num">TKP {SUBTESTS.TKP.passingGrade}</strong>. Total minimal{" "}
              <strong className="num">{PASSING_TOTAL}</strong> dari maksimal{" "}
              <strong className="num">{result.maxTotalScore}</strong> dan wajib lulus ketiga subtes.
            </div>
          </div>
          <div style={{ textAlign: "right", fontSize: 12, lineHeight: 1.8 }}>
            <div>
              Status kesiapan:{" "}
              <strong style={{ color: result.passed ? "#0f4c81" : "#475569" }}>
                {statusLabel(result.passed)}
              </strong>
            </div>
            <div>
              Total skor:{" "}
              <strong className="num" style={{ color: "#0f4c81" }}>
                {result.totalScore} / {result.maxTotalScore}
              </strong>
            </div>
          </div>
        </div>
      </div>

      <div className="pdf-two-col">
        <div className="pdf-card" style={{ border: "1px solid #dce4ec", borderRadius: 10, padding: "0.85rem 1rem", breakInside: "avoid" }}>
          <h3 style={{ margin: "0 0 0.6rem", fontSize: 14, fontWeight: 700, color: "#0f172a" }}>Analisis Kelemahan per Topik</h3>
          {weakTopics.length === 0 ? (
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>Belum ada data jawaban untuk dianalisis.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
              <thead>
                <tr style={{ textAlign: "left", color: "#526179" }}>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dce4ec", fontWeight: 600 }}>Topik</th>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dce4ec", fontWeight: 600 }}>Subtes</th>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dce4ec", fontWeight: 600 }}>Akurasi</th>
                  <th style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #dce4ec", fontWeight: 600 }}>Skor</th>
                </tr>
              </thead>
              <tbody>
                {weakTopics.map((topic) => (
                  <tr key={`${topic.category}-${topic.topic}`}>
                    <td style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #e8eef4" }}>{topic.topic}</td>
                    <td className="num" style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #e8eef4" }}>{topic.category}</td>
                    <td className="num" style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #e8eef4", fontWeight: 700, color: "#0f4c81", fontVariantNumeric: "tabular-nums" }}>
                      {Math.round(topic.accuracy * 100)}%
                    </td>
                    <td className="num" style={{ padding: "0.35rem 0.25rem", borderBottom: "1px solid #e8eef4", fontVariantNumeric: "tabular-nums" }}>{topic.score}/{topic.maxScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="pdf-card" style={{ border: "1px solid #dce4ec", borderRadius: 10, padding: "0.85rem 1rem", breakInside: "avoid" }}>
          <h3 style={{ margin: "0 0 0.6rem", fontSize: 14, fontWeight: 700, color: "#0f172a" }}>Trik Cepat untuk Topik Lemah</h3>
          {weakTopics.length === 0 ? (
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>Tidak ada rekomendasi khusus.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: "1.1rem", fontSize: 11, color: "#475569", lineHeight: 1.7 }}>
              {weakTopics.slice(0, 4).map((topic) => (
                <li key={`${topic.category}-${topic.topic}-tip`} style={{ marginBottom: 6 }}>
                  <strong style={{ color: "#0f172a" }}>{topic.topic}:</strong> {topic.quickTrick}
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
            borderBottom: "2px solid #dce4ec",
            paddingBottom: "0.6rem",
            marginBottom: "0.75rem",
            breakInside: "avoid",
          }}
        >
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
            Pembahasan &amp; Pembelajaran
          </h3>
          <p className="muted" style={{ margin: "0.35rem 0 0", fontSize: 11, lineHeight: 1.6 }}>
            Hanya soal yang perlu diperbaiki: TWK/TIU salah atau tidak dijawab, serta TKP dengan bobot &lt; 4.
            Total <span className="num">{reviewItems.length}</span> soal — TWK{" "}
            <span className="num">{reviewCountByCategory.TWK}</span>, TIU{" "}
            <span className="num">{reviewCountByCategory.TIU}</span>, TKP{" "}
            <span className="num">{reviewCountByCategory.TKP}</span>.
          </p>
        </div>

        {reviewItems.length === 0 ? (
          <div
            className="pdf-card pdf-question-card"
            style={{ border: "1px solid #dce4ec", borderRadius: 10, padding: "0.85rem 1rem", fontSize: 12 }}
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
                  border: "1px solid #dce4ec",
                  borderRadius: 10,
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
                  <span className="num" style={{ fontWeight: 700, fontSize: 12, color: "#0f4c81", fontVariantNumeric: "tabular-nums" }}>
                    No. {question.number}
                  </span>
                  <span style={{ fontSize: 11, color: "#475569", fontWeight: 600 }}>
                    <span className="num">{question.category}</span> • {question.topic}
                  </span>
                </header>

                <p style={{ margin: "0 0 6px", fontSize: 11, lineHeight: 1.6, whiteSpace: "pre-wrap", color: "#0f172a" }}>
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
                    <span style={{ color: "#475569" }}>{answerLabel(question, answers[question.id])}</span>
                  </span>
                  <span>
                    <strong>Kunci:</strong>{" "}
                    <span className="num" style={{ color: "#0f4c81", fontWeight: 700 }}>{correctLabel(question)}</span>
                  </span>
                </div>

                <p style={{ margin: "4px 0", fontSize: 11, lineHeight: 1.6 }}>
                  <strong>Pembahasan:</strong> {question.explanation}
                </p>
                <p style={{ margin: "4px 0 0", fontSize: 11, lineHeight: 1.6, color: "#475569" }}>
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
