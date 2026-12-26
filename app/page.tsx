"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import fallbackData from "@/data/fallback-questions.json";
import { EXAM_DURATION_MS, SUBTESTS, TOTAL_QUESTIONS } from "@/lib/scoring";
import { clearSession, saveSession } from "@/lib/storage";
import type { ExamSession, Question, Subtest } from "@/types/cat";

type Batch = { category: Subtest; count: number; startNumber: number; subtopics: string[] };

const BATCHES: Batch[] = [
  { category: "TWK", count: 15, startNumber: 1, subtopics: ["Nasionalisme", "Integritas", "Bela Negara"] },
  { category: "TWK", count: 15, startNumber: 16, subtopics: ["Pancasila", "UUD 1945", "Bhinneka Tunggal Ika"] },
  { category: "TIU", count: 12, startNumber: 31, subtopics: ["Analogi", "Silogisme"] },
  { category: "TIU", count: 12, startNumber: 43, subtopics: ["Deret Angka", "Perbandingan/Pekerja"] },
  { category: "TIU", count: 11, startNumber: 55, subtopics: ["Soal Cerita", "Analitis"] },
  { category: "TKP", count: 15, startNumber: 66, subtopics: ["Integritas", "Disiplin", "Tanggung Jawab"] },
  { category: "TKP", count: 15, startNumber: 81, subtopics: ["Kerja Sama", "Empati", "Komunikasi"] },
  { category: "TKP", count: 15, startNumber: 96, subtopics: ["Inisiatif", "Problem Solving", "Adaptabilitas"] },
];

function isQuestion(value: unknown): value is Question {
  if (typeof value !== "object" || value === null) return false;
  const q = value as Record<string, unknown>;
  return (
    typeof q.id === "string" &&
    typeof q.number === "number" &&
    (q.category === "TWK" || q.category === "TIU" || q.category === "TKP") &&
    typeof q.topic === "string" &&
    typeof q.question === "string" &&
    Array.isArray(q.options) &&
    q.options.length === 5 &&
    typeof q.correctAnswer === "string" &&
    typeof q.explanation === "string" &&
    typeof q.quickTrick === "string"
  );
}

const FALLBACK_QUESTIONS: Question[] = (Array.isArray(fallbackData) ? fallbackData : []).filter(
  isQuestion,
);

function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function makeQuestionSnippet(question: Question): string {
  return normalizeQuestionText(question.question).slice(0, 140);
}

function takeFallback(
  category: Subtest,
  startNumber: number,
  count: number,
  usedIds: Set<string>,
  usedQuestionKeys: Set<string>,
): Question[] {
  const pool = FALLBACK_QUESTIONS.filter((question) => question.category === category);
  if (pool.length === 0 || count <= 0) return [];

  // Utamakan soal yang belum dipakai, lalu sisanya diacak. Jika bank lebih kecil
  // dari jumlah permintaan, soal di-cycle dengan ID unik per nomor.
  const fresh = shuffle(
    pool.filter(
      (q) => !usedIds.has(q.id) && !usedQuestionKeys.has(normalizeQuestionText(q.question)),
    ),
  );
  const rest = shuffle(pool.filter((q) => !fresh.includes(q)));
  const ordered = [...fresh, ...rest];

  const picked: Question[] = [];
  for (let i = 0; picked.length < count; i += 1) {
    const template = ordered[i % ordered.length];
    picked.push(template);
    usedIds.add(template.id);
    usedQuestionKeys.add(normalizeQuestionText(template.question));
  }

  return picked.map((template, index) => {
    const number = startNumber + index;
    return {
      ...template,
      id: `local-${category.toLowerCase()}-${number}-${template.id}`,
      number,
    };
  });
}

function dedupeAndRenumber(
  questions: Question[],
  batches: Batch[],
  usedIds: Set<string>,
): Question[] {
  const result: Question[] = [];
  // Hanya deduplikasi soal yang sedang disusun; jangan di-seed dengan semua kunci
  // yang sudah dipakai karena itu akan membuang semua soal yang telah dikumpulkan.
  const seenQuestions = new Set<string>();
  const byCategory = {
    TWK: questions.filter((q) => q.category === "TWK"),
    TIU: questions.filter((q) => q.category === "TIU"),
    TKP: questions.filter((q) => q.category === "TKP"),
  } as Record<Subtest, Question[]>;

  for (const batch of batches) {
    const bucket = byCategory[batch.category];
    let taken = 0;
    while (taken < batch.count && bucket.length > 0) {
      const q = bucket.shift()!;
      const key = normalizeQuestionText(q.question);
      if (!key || seenQuestions.has(key)) continue;
      seenQuestions.add(key);
      result.push({ ...q, number: batch.startNumber + taken, category: batch.category });
      taken += 1;
    }
    if (taken < batch.count) {
      const fillers = takeFallback(
        batch.category,
        batch.startNumber + taken,
        batch.count - taken,
        usedIds,
        seenQuestions,
      );
      result.push(...fillers);
    }
  }

  return result.sort((a, b) => a.number - b.number);
}

function makeSession(questions: Question[], isFallback: boolean): ExamSession {
  const startedAt = Date.now();
  return {
    id: `exam-${startedAt}`,
    startedAt,
    endTimestamp: startedAt + EXAM_DURATION_MS,
    questions,
    answers: {},
    isFallback,
    status: "in_progress",
  };
}

export default function HomePage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("Belum dimulai");
  const [error, setError] = useState<string | null>(null);
  const [modeNotice, setModeNotice] = useState<string | null>(null);

  const totalReady = useMemo(
    () => Math.min(TOTAL_QUESTIONS, progress),
    [progress],
  );

  async function startWithAI() {
    setLoading(true);
    setError(null);
    setModeNotice(null);
    setProgress(0);
    setProgressLabel("Menyiapkan sesi ujian...");

    const collected: Question[] = [];
    const usedQuestionKeys = new Set<string>();
    const usedFallbackIds = new Set<string>();
    let usedFallback = false;
    let fallbackBatches = 0;

    try {
      for (const batch of BATCHES) {
        const excludePrompts = collected.slice(-30).map(makeQuestionSnippet).filter(Boolean);

        const response = await fetch("/api/generate-soal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: batch.category,
            count: batch.count,
            startNumber: batch.startNumber,
            subtopics: batch.subtopics,
            excludePrompts,
            pin: pin.trim() || undefined,
          }),
        });

        const payload = (await response.json().catch(() => ({}))) as {
          questions?: Question[];
          isFallback?: boolean;
          error?: string;
          reason?: string | null;
        };

        let batchQuestions: Question[] = [];
        if (!response.ok) {
          // Jika PIN salah, hentikan agar user bisa memperbaiki.
          if (response.status === 401) {
            throw new Error(payload.error || "PIN akses tidak valid.");
          }
          batchQuestions = takeFallback(
            batch.category,
            batch.startNumber,
            batch.count,
            usedFallbackIds,
            usedQuestionKeys,
          );
          usedFallback = true;
          fallbackBatches += 1;
        } else {
          const incoming = Array.isArray(payload.questions)
            ? payload.questions.filter(isQuestion)
            : [];

          for (const q of incoming) {
            const key = normalizeQuestionText(q.question);
            if (!key || usedQuestionKeys.has(key)) continue;
            usedQuestionKeys.add(key);
            batchQuestions.push({ ...q, category: batch.category });
            if (batchQuestions.length >= batch.count) break;
          }

          const missing = batch.count - batchQuestions.length;
          if (missing > 0) {
            batchQuestions.push(
              ...takeFallback(
                batch.category,
                batch.startNumber + batchQuestions.length,
                missing,
                usedFallbackIds,
                usedQuestionKeys,
              ),
            );
          }

          if (payload.isFallback || missing > 0) {
            usedFallback = true;
            fallbackBatches += 1;
          }
        }

        // Pastikan nomor batch tepat dan urut.
        batchQuestions = batchQuestions.slice(0, batch.count).map((q, index) => ({
          ...q,
          number: batch.startNumber + index,
          category: batch.category,
        }));

        collected.push(...batchQuestions);

        const nextProgress = Math.min(TOTAL_QUESTIONS, collected.length);
        setProgress(nextProgress);
        setProgressLabel(`Menyiapkan soal ${nextProgress} / ${TOTAL_QUESTIONS}...`);
      }

      const sorted = dedupeAndRenumber(collected, BATCHES, usedFallbackIds).slice(
        0,
        TOTAL_QUESTIONS,
      );
      if (sorted.length < TOTAL_QUESTIONS) {
        throw new Error("Jumlah soal unik belum lengkap. Coba lagi atau gunakan bank soal cadangan.");
      }

      clearSession();
      saveSession(makeSession(sorted, usedFallback));

      if (usedFallback) {
        setModeNotice(
          `Mode Cadangan aktif: ${fallbackBatches} batch memakai bank soal (sebagian/seluruh).`,
        );
      }

      router.push("/ujian");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyiapkan soal.");
    } finally {
      setLoading(false);
    }
  }

  function startWithFallback() {
    setLoading(true);
    setError(null);
    setModeNotice(null);
    setProgress(0);
    setProgressLabel("Menyiapkan soal dari bank cadangan...");

    const all: Question[] = [];
    const usedIds = new Set<string>();
    const usedQuestionKeys = new Set<string>();
    for (const batch of BATCHES) {
      const batchQuestions = takeFallback(
        batch.category,
        batch.startNumber,
        batch.count,
        usedIds,
        usedQuestionKeys,
      );
      all.push(...batchQuestions);
      setProgress(Math.min(TOTAL_QUESTIONS, all.length));
      setProgressLabel(`Menyiapkan soal ${Math.min(TOTAL_QUESTIONS, all.length)} / ${TOTAL_QUESTIONS}...`);
    }

    const sorted = dedupeAndRenumber(all, BATCHES, usedIds).slice(0, TOTAL_QUESTIONS);
    clearSession();
    saveSession(makeSession(sorted, true));
    setModeNotice("Mode Cadangan — seluruh soal diambil dari bank soal lokal.");
    router.push("/ujian");
  }

  return (
    <main style={{ padding: "2.5rem 0 3rem" }}>
      <div className="container-page">
        <header style={{ marginBottom: "1.5rem" }}>
          <p
            style={{
              margin: 0,
              color: "var(--accent)",
              fontWeight: 700,
              letterSpacing: "0.1em",
              fontSize: 11,
              textTransform: "uppercase",
            }}
          >
            Simulasi CAT SKD CPNS
          </p>
          <h1
            style={{
              margin: "0.4rem 0 0.5rem",
              fontSize: "clamp(28px, 4vw, 38px)",
              lineHeight: 1.15,
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            Latihan CAT BKN — Target BPS
          </h1>
          <p className="muted" style={{ margin: 0, maxWidth: 760, lineHeight: 1.7, fontSize: 14 }}>
            Simulasi ujian SKD dengan format asli: <span className="num">110</span> soal,{" "}
            <span className="num">100</span> menit, penilaian otomatis, dan ringkasan hasil yang dapat dicetak.
          </p>
        </header>

        <section className="stat-strip" aria-label="Ringkasan format ujian">
          <StatCell
            label="TWK"
            value={<><span className="num">{SUBTESTS.TWK.questionCount}</span> soal</>}
            note={
              <>
                No. <span className="num">{SUBTESTS.TWK.startNumber}–{SUBTESTS.TWK.endNumber}</span> • PG{" "}
                <span className="num">{SUBTESTS.TWK.passingGrade}</span>
              </>
            }
          />
          <StatCell
            label="TIU"
            value={<><span className="num">{SUBTESTS.TIU.questionCount}</span> soal</>}
            note={
              <>
                No. <span className="num">{SUBTESTS.TIU.startNumber}–{SUBTESTS.TIU.endNumber}</span> • PG{" "}
                <span className="num">{SUBTESTS.TIU.passingGrade}</span>
              </>
            }
          />
          <StatCell
            label="TKP"
            value={<><span className="num">{SUBTESTS.TKP.questionCount}</span> soal</>}
            note={
              <>
                No. <span className="num">{SUBTESTS.TKP.startNumber}–{SUBTESTS.TKP.endNumber}</span> • PG{" "}
                <span className="num">{SUBTESTS.TKP.passingGrade}</span>
              </>
            }
          />
          <StatCell
            label="Durasi"
            value={<><span className="num">100</span> menit</>}
            note="Timer tetap akurat setelah refresh"
          />
        </section>

        <section className="split-box" aria-label="Mulai simulasi">
          <div className="split-main">
            <h2 style={{ margin: "0 0 0.5rem", fontSize: 20, fontWeight: 700 }}>Mulai Simulasi</h2>
            <p className="muted" style={{ margin: "0 0 1.25rem", lineHeight: 1.7, fontSize: 14 }}>
              Pilih mode soal. Mode AI menyiapkan <span className="num">110</span> soal dalam{" "}
              <span className="num">8</span> tahap. Jika soal tidak tersedia, sistem otomatis memakai bank soal
              cadangan.
            </p>

            <label style={{ display: "block", maxWidth: 360 }}>
              <span className="field-label">PIN Akses (opsional)</span>
              <input
                className="field-input"
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN jika diperlukan"
                autoComplete="off"
              />
            </label>
          </div>

          <div className="split-side">
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={startWithAI}
              disabled={loading}
            >
              {loading ? "Menyiapkan..." : "Mulai dengan Soal AI"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={startWithFallback}
              disabled={loading}
            >
              Gunakan Bank Soal Cadangan
            </button>
            <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.6 }}>
              Keduanya menghasilkan sesi <span className="num">110</span> soal selama{" "}
              <span className="num">100</span> menit.
            </p>
          </div>
        </section>

        {(loading || progress > 0) && (
          <section className="card" style={{ padding: "1rem 1.25rem", marginBottom: "1rem" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 8,
                fontSize: 14,
              }}
            >
              <span style={{ fontWeight: 600 }}>{progressLabel}</span>
              <span className="muted num">
                {totalReady} / {TOTAL_QUESTIONS}
              </span>
            </div>
            <div className="progress-track" aria-hidden>
              <div className="progress-fill" style={{ width: `${(totalReady / TOTAL_QUESTIONS) * 100}%` }} />
            </div>
            <p className="muted" style={{ margin: "0.6rem 0 0", fontSize: 12 }}>
              Penyiapan: TWK <span className="num">2×15</span>, TIU <span className="num">12+12+11</span>, TKP{" "}
              <span className="num">3×15</span> (<span className="num">8</span> tahap).
            </p>
          </section>
        )}

        {modeNotice && (
          <div className="notice" style={{ marginBottom: "1rem" }}>
            {modeNotice}
          </div>
        )}

        {error && (
          <div className="notice" style={{ marginBottom: "1rem" }}>
            {error}
          </div>
        )}

        <p className="muted" style={{ fontSize: 12, margin: 0 }}>
          Catatan: simulasi latihan pribadi. Target aman BPS: total <span className="num">420–450</span> (TWK{" "}
          <span className="num">100–110</span>, TIU <span className="num">130–140</span>, TKP{" "}
          <span className="num">190–200</span>).
        </p>
      </div>
    </main>
  );
}

function StatCell({
  label,
  value,
  note,
}: {
  label: string;
  value: React.ReactNode;
  note: React.ReactNode;
}) {
  return (
    <div className="stat-cell">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      <p className="stat-note">{note}</p>
    </div>
  );
}
