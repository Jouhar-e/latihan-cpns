"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import PdfSummary from "@/components/PdfSummary";
import {
  PASSING_TOTAL,
  SUBTEST_ORDER,
  SUBTESTS,
  TARGET_BPS_MAX,
  TARGET_BPS_MIN,
  calculateScores,
  getTopicAccuracy,
  getWeakTopics,
  type ExamResult,
  type TopicAccuracy,
} from "@/lib/scoring";
import { clearSession, loadSession } from "@/lib/storage";
import type { ExamSession } from "@/types/cat";

export default function HasilPage() {
  const router = useRouter();
  const [session, setSession] = useState<ExamSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loaded = loadSession();
    if (!loaded || !Array.isArray(loaded.questions) || loaded.questions.length === 0) {
      router.replace("/");
      return;
    }
    setSession(loaded);
    setLoading(false);
  }, [router]);

  const result: ExamResult | null = useMemo(() => {
    if (!session) return null;
    return calculateScores(session.questions, session.answers);
  }, [session]);

  const topicAccuracy: TopicAccuracy[] = useMemo(() => {
    if (!session) return [];
    return getTopicAccuracy(session.questions, session.answers);
  }, [session]);

  const weakTopics = useMemo(() => getWeakTopics(topicAccuracy, 5), [topicAccuracy]);

  const generatedAt = useMemo(() => {
    const base = session?.submittedAt ?? session?.startedAt ?? Date.now();
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date(base));
  }, [session]);

  function handlePrint() {
    window.print();
  }

  function handleRestart() {
    clearSession();
    router.push("/");
  }

  if (loading || !session || !result) {
    return (
      <main style={{ padding: "2rem 0" }}>
        <div className="container-page">
          <div className="card" style={{ padding: "2rem", textAlign: "center" }}>
            <p className="muted" style={{ margin: 0 }}>Memuat hasil ujian...</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main style={{ padding: "1.25rem 0 2.5rem" }}>
      <div className="container-page">
        <div className="no-print" style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start", flexWrap: "wrap", marginBottom: "1rem" }}>
          <div>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: "#0b4f8a", letterSpacing: "0.04em" }}>
              HASIL SIMULASI
            </p>
            <h1 style={{ margin: "0.25rem 0 0.35rem", fontSize: "clamp(26px, 4vw, 36px)", lineHeight: 1.15 }}>
              Ringkasan Skor CAT SKD
            </h1>
            <p className="muted" style={{ margin: 0, lineHeight: 1.7 }}>
              Evaluasi performa TWK, TIU, dan TKP beserta rekomendasi topik yang perlu diperkuat.
            </p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={handlePrint}>
              Download Ringkasan PDF
            </button>
            <Link href="/ujian" className="btn btn-secondary">
              Lihat Soal Lagi
            </Link>
            <button type="button" className="btn btn-secondary" onClick={handleRestart}>
              Mulai Ulang
            </button>
          </div>
        </div>

        {session.isFallback && (
          <div className="no-print" style={{ marginBottom: "1rem", padding: "0.7rem 0.9rem", borderRadius: 10, background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: 13 }}>
            Mode Cadangan — sebagian/seluruh soal pada sesi ini diambil dari bank soal lokal.
          </div>
        )}

        <div className="no-print" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem", marginBottom: "1rem" }}>
          {SUBTEST_ORDER.map((category) => {
            const sub = result.perSubtest[category];
            return (
              <div key={category} className="card" style={{ padding: "1rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                  <div>
                    <p style={{ margin: 0, fontSize: 12, fontWeight: 800, color: "#0b4f8a" }}>{category}</p>
                    <p className="muted" style={{ margin: "0.15rem 0 0", fontSize: 12 }}>{SUBTESTS[category].name}</p>
                  </div>
                  <span className={`badge ${sub.passed ? "badge-tiu" : "badge-muted"}`} style={!sub.passed ? { background: "#fee2e2", color: "#b91c1c" } : undefined}>
                    {sub.passed ? "Lulus PG" : "Belum PG"}
                  </span>
                </div>
                <p style={{ margin: "0.7rem 0 0.2rem", fontSize: 30, fontWeight: 900, lineHeight: 1 }}>
                  {sub.score}
                  <span style={{ fontSize: 13, color: "#64748b", fontWeight: 700 }}> / {sub.maxScore}</span>
                </p>
                <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.7 }}>
                  PG {SUBTESTS[category].passingGrade} • Benar/nilai penuh {sub.correct}/{sub.total} • Terjawab {sub.answered}/{sub.total}
                </p>
              </div>
            );
          })}

          <div className="card" style={{ padding: "1rem", background: result.passed ? "#f0fdf4" : "#fffaf5", borderColor: result.passed ? "#bbf7d0" : "#fed7aa" }}>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 800, color: "#475569" }}>TOTAL SKOR</p>
            <p style={{ margin: "0.7rem 0 0.2rem", fontSize: 34, fontWeight: 900, lineHeight: 1, color: "#0f172a" }}>
              {result.totalScore}
              <span style={{ fontSize: 14, color: "#64748b", fontWeight: 700 }}> / {result.maxTotalScore}</span>
            </p>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: result.passed ? "#166534" : "#b45309" }}>
              {result.passed ? "LULUS PASSING GRADE" : "BELUM LULUS PASSING GRADE"}
            </p>
            <p className="muted" style={{ margin: "0.4rem 0 0", fontSize: 12, lineHeight: 1.7 }}>
              Minimal total {PASSING_TOTAL}. {result.targetReached ? `Target aman tercapai (target ${TARGET_BPS_MIN}-${TARGET_BPS_MAX}).` : `Kurang ${result.gapToTarget} poin ke target aman ${TARGET_BPS_MIN}-${TARGET_BPS_MAX}.`}
            </p>
          </div>
        </div>

        <div className="no-print" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1rem", marginBottom: "1rem" }}>
          <section className="card" style={{ padding: "1rem" }}>
            <h2 style={{ margin: "0 0 0.35rem", fontSize: 18 }}>Analisis Kelemahan per Topik</h2>
            <p className="muted" style={{ margin: "0 0 0.85rem", fontSize: 13 }}>
              Prioritaskan topik dengan akurasi terendah untuk latihan berikutnya.
            </p>
            {weakTopics.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Belum ada data.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {weakTopics.map((topic) => (
                  <div key={`${topic.category}-${topic.topic}`} style={{ border: "1px solid #e5edf6", borderRadius: 10, padding: "0.75rem 0.85rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", marginBottom: 6 }}>
                      <div>
                        <strong style={{ fontSize: 14 }}>{topic.topic}</strong>
                        <span className="muted" style={{ fontSize: 12 }}> • {topic.category}</span>
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 800, color: topic.accuracy < 0.6 ? "#b91c1c" : "#b45309" }}>
                        {Math.round(topic.accuracy * 100)}%
                      </span>
                    </div>
                    <div className="progress-track" aria-hidden style={{ height: 8 }}>
                      <div className="progress-fill" style={{ width: `${Math.round(topic.accuracy * 100)}%`, background: topic.accuracy < 0.6 ? "linear-gradient(90deg,#dc2626,#f87171)" : "linear-gradient(90deg,#d97706,#fbbf24)" }} />
                    </div>
                    <p className="muted" style={{ margin: "0.45rem 0 0", fontSize: 12 }}>
                      Skor {topic.score}/{topic.maxScore} • Terjawab {topic.answered}/{topic.total}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card" style={{ padding: "1rem" }}>
            <h2 style={{ margin: "0 0 0.35rem", fontSize: 18 }}>Cara Pengerjaan Lebih Mudah / Trik Cepat</h2>
            <p className="muted" style={{ margin: "0 0 0.85rem", fontSize: 13 }}>
              Gunakan trik ini untuk memperbaiki topik yang masih lemah.
            </p>
            {weakTopics.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Tidak ada rekomendasi khusus.</p>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {weakTopics.slice(0, 5).map((topic) => (
                  <div key={`tip-${topic.category}-${topic.topic}`} style={{ border: "1px solid #e5edf6", borderRadius: 10, padding: "0.75rem 0.85rem", background: "#fbfdff" }}>
                    <p style={{ margin: 0, fontSize: 13, fontWeight: 800, color: "#0f172a" }}>
                      {topic.topic} <span className="muted" style={{ fontWeight: 600 }}>({topic.category})</span>
                    </p>
                    <p style={{ margin: "0.35rem 0 0", fontSize: 13, lineHeight: 1.7, color: "#334155" }}>
                      {topic.quickTrick}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <PdfSummary
          result={result}
          weakTopics={weakTopics}
          generatedAt={generatedAt}
          isFallback={session.isFallback}
          questions={session.questions}
          answers={session.answers}
        />

        <p className="no-print muted" style={{ marginTop: "1rem", fontSize: 12 }}>
          Tombol &quot;Download Ringkasan PDF&quot; akan membuka dialog cetak browser. Pilih &quot;Save as PDF&quot; untuk menyimpan.
        </p>
      </div>
    </main>
  );
}
