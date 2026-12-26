"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  createSessionQuestionBank,
  normalizeQuestionText,
  takeFallback,
} from "@/lib/questions";
import { EXAM_DURATION_MS, PASSING_TOTAL, SUBTESTS, TOTAL_QUESTIONS } from "@/lib/scoring";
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

function makeQuestionSnippet(question: Question): string {
  return normalizeQuestionText(question.question).slice(0, 140);
}

function dedupeAndRenumber(
  questions: Question[],
  batches: Batch[],
  sessionBank: Question[],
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
      const fillers = takeFallback({
        bank: sessionBank,
        category: batch.category,
        startNumber: batch.startNumber + taken,
        count: batch.count - taken,
        usedIds,
        usedQuestionKeys: seenQuestions,
      });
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

    const sessionBank = createSessionQuestionBank();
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
          batchQuestions = takeFallback({
            bank: sessionBank,
            category: batch.category,
            startNumber: batch.startNumber,
            count: batch.count,
            usedIds: usedFallbackIds,
            usedQuestionKeys,
          });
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
              ...takeFallback({
                bank: sessionBank,
                category: batch.category,
                startNumber: batch.startNumber + batchQuestions.length,
                count: missing,
                usedIds: usedFallbackIds,
                usedQuestionKeys,
              }),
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

      const sorted = dedupeAndRenumber(collected, BATCHES, sessionBank, usedFallbackIds).slice(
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

    const sessionBank = createSessionQuestionBank();
    const all: Question[] = [];
    const usedIds = new Set<string>();
    const usedQuestionKeys = new Set<string>();
    for (const batch of BATCHES) {
      const batchQuestions = takeFallback({
        bank: sessionBank,
        category: batch.category,
        startNumber: batch.startNumber,
        count: batch.count,
        usedIds,
        usedQuestionKeys,
      });
      all.push(...batchQuestions);
      setProgress(Math.min(TOTAL_QUESTIONS, all.length));
      setProgressLabel(`Menyiapkan soal ${Math.min(TOTAL_QUESTIONS, all.length)} / ${TOTAL_QUESTIONS}...`);
    }

    const sorted = dedupeAndRenumber(all, BATCHES, sessionBank, usedIds).slice(0, TOTAL_QUESTIONS);
    clearSession();
    saveSession(makeSession(sorted, true));
    setModeNotice("Mode Cadangan — seluruh soal diambil dari bank soal lokal.");
    router.push("/ujian");
  }

  return (
    <div className="min-h-screen">
      <div className="h-[3px] w-full bg-[#0F4C81]" aria-hidden />
      <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 md:py-16">
        <header>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#EBF3FA] text-[#0F4C81] px-3 py-1 text-[11px] font-semibold tracking-wider uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0F4C81]" aria-hidden />
            SIMULASI CAT SKD CPNS
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl md:text-5xl font-bold tracking-[-0.03em] text-[#0F172A] leading-[1.12]">
            Latihan CAT BKN <span className="text-[#0F4C81]">Simulasi SKD</span>
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#475569] max-w-2xl leading-[1.6]">
            Simulasi ujian SKD dengan format asli: <span className="num font-medium">110</span> soal,{" "}
            <span className="num font-medium">100</span> menit, penilaian otomatis, dan ringkasan hasil yang dapat
            dicetak.
          </p>
        </header>

        <section
          className="mt-8 grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DCE4EC] rounded-xl overflow-hidden"
          aria-label="Ringkasan format ujian"
        >
          <BlueprintCell
            divider="border-b border-r lg:border-b-0 lg:border-r-0"
            label={<span className="num">TWK</span>}
            count={SUBTESTS.TWK.questionCount}
            unit="soal"
            footer={
              <>
                No. <span className="num">{SUBTESTS.TWK.startNumber}–{SUBTESTS.TWK.endNumber}</span> ·{" "}
                <span className="num">PG {SUBTESTS.TWK.passingGrade}</span>
              </>
            }
          />
          <BlueprintCell
            divider="border-b lg:border-b-0 lg:border-l"
            label={<span className="num">TIU</span>}
            count={SUBTESTS.TIU.questionCount}
            unit="soal"
            footer={
              <>
                No. <span className="num">{SUBTESTS.TIU.startNumber}–{SUBTESTS.TIU.endNumber}</span> ·{" "}
                <span className="num">PG {SUBTESTS.TIU.passingGrade}</span>
              </>
            }
          />
          <BlueprintCell
            divider="border-r lg:border-r-0 lg:border-l"
            label={<span className="num">TKP</span>}
            count={SUBTESTS.TKP.questionCount}
            unit="soal"
            footer={
              <>
                No. <span className="num">{SUBTESTS.TKP.startNumber}–{SUBTESTS.TKP.endNumber}</span> ·{" "}
                <span className="num">PG {SUBTESTS.TKP.passingGrade}</span>
              </>
            }
          />
          <BlueprintCell
            divider="lg:border-l"
            label="Durasi"
            count={100}
            unit="menit"
            footer="Timer tetap akurat setelah refresh"
          />
        </section>

        <section
          className="mt-6 bg-white border border-[#DCE4EC] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
          aria-label="Mulai simulasi"
        >
          <div className="lg:col-span-7 p-5 sm:p-8">
            <h2 className="text-lg sm:text-xl font-bold tracking-[-0.02em] text-[#0F172A]">
              Mulai Simulasi
            </h2>
            <p className="mt-2 text-sm text-[#475569] leading-[1.6] max-w-lg">
              Pilih mode soal. Mode AI menyiapkan <span className="num font-medium">110</span> soal dalam{" "}
              <span className="num font-medium">8</span> tahap; jika tidak tersedia, sistem otomatis memakai bank
              soal cadangan.
            </p>

            <label className="mt-5 block">
              <span className="block text-xs font-semibold text-[#0F172A] mb-2">
                PIN Akses <span className="font-normal text-[#526179]">(opsional)</span>
              </span>
              <input
                className="w-full sm:max-w-xs h-12 px-3.5 rounded-lg border border-[#CBD5E1] bg-white text-base text-[#0F172A] placeholder:text-[#475569] transition-colors duration-150 hover:border-[#B8C7D6] focus:border-[#0F4C81] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN jika diperlukan"
                autoComplete="off"
              />
            </label>

            {(loading || progress > 0) && (
              <div className="mt-6 pt-5 border-t border-[#DCE4EC]" aria-live="polite">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold text-[#0F172A]">{progressLabel}</span>
                  <span className="num text-xs font-medium text-[#526179] tabular-nums">
                    {totalReady} / {TOTAL_QUESTIONS}
                  </span>
                </div>
                <div className="progress-track mt-2.5 rounded-full" aria-hidden>
                  <div
                    className="progress-fill"
                    style={{ width: `${(totalReady / TOTAL_QUESTIONS) * 100}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-[#526179]">
                  Penyiapan: <span className="num">TWK 2×15</span>, <span className="num">TIU 12+12+11</span>,{" "}
                  <span className="num">TKP 3×15</span> (<span className="num">8</span> tahap).
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 p-5 sm:p-8 bg-[#F8FAFC] border-t lg:border-t-0 lg:border-l border-[#DCE4EC] flex flex-col justify-center gap-3">
            <button
              type="button"
              className="w-full h-12 rounded-lg bg-[#0F4C81] hover:bg-[#0A3861] active:bg-[#082B4B] active:scale-[0.99] text-white font-semibold text-sm transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81] disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={startWithAI}
              disabled={loading}
            >
              {loading ? "Menyiapkan..." : "Mulai dengan Soal AI"}
            </button>
            <button
              type="button"
              className="w-full h-12 rounded-lg bg-white hover:bg-[#F1F5F9] border border-[#CBD5E1] hover:border-[#B8C7D6] text-[#0F172A] font-semibold text-sm active:scale-[0.99] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81] disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={startWithFallback}
              disabled={loading}
            >
              Gunakan Bank Soal Cadangan
            </button>
            <p className="mt-1 text-xs text-[#475569] text-center lg:text-left">
              <span className="num font-medium">110</span> soal · <span className="num font-medium">100</span>{" "}
              menit · otomatis tersimpan
            </p>
          </div>

          {(modeNotice || error) && (
            <div className="lg:col-span-12 border-t border-[#DCE4EC] bg-[#F8FAFC] px-5 sm:px-8 py-4 flex flex-col gap-2">
              {modeNotice && <div className="notice">{modeNotice}</div>}
              {error && (
                <div className="notice" role="alert">
                  {error}
                </div>
              )}
            </div>
          )}
        </section>

        <footer className="mt-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#475569]">
          <span>Catatan: simulasi latihan pribadi.</span>
          <span className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#EBF3FA] text-[#0F4C81] px-3 py-1.5 font-medium">
            PG resmi BKN: <span className="num">TWK 65</span> · <span className="num">TIU 80</span> ·{" "}
            <span className="num">TKP 166</span> · Minimal total{" "}
            <span className="num">{PASSING_TOTAL}</span>/<span className="num">550</span>
          </span>
        </footer>
      </main>
    </div>
  );
}

function BlueprintCell({
  divider,
  label,
  count,
  unit,
  footer,
}: {
  divider: string;
  label: React.ReactNode;
  count: number;
  unit: string;
  footer: React.ReactNode;
}) {
  return (
    <div className={`p-4 sm:p-5 border-[#DCE4EC] ${divider}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526179]">{label}</p>
      <p className="mt-2 flex items-baseline gap-1.5">
        <span className="num text-xl sm:text-2xl font-semibold tabular-nums text-[#0F172A]">{count}</span>
        <span className="text-sm font-medium text-[#475569]">{unit}</span>
      </p>
      <p className="mt-1 text-xs text-[#526179]">{footer}</p>
    </div>
  );
}
