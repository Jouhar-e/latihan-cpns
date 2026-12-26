"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import QuestionCard from "@/components/QuestionCard";
import QuestionGrid from "@/components/QuestionGrid";
import Timer from "@/components/Timer";
import { EXAM_DURATION_MS } from "@/lib/scoring";
import { loadSession, markSessionSubmitted, saveAnswer, saveSession } from "@/lib/storage";
import type { AnswerKey, ExamSession } from "@/types/cat";

export default function UjianPage() {
  const router = useRouter();
  const [session, setSession] = useState<ExamSession | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const submittingRef = useRef(false);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const loaded = loadSession();
    if (!loaded || !Array.isArray(loaded.questions) || loaded.questions.length === 0) {
      router.replace("/");
      return;
    }

    if (loaded.status === "submitted") {
      router.replace("/hasil");
      return;
    }

    // Pastikan endTimestamp ada (kompatibilitas jika data lama).
    const normalized: ExamSession = {
      ...loaded,
      endTimestamp:
        typeof loaded.endTimestamp === "number"
          ? loaded.endTimestamp
          : loaded.startedAt + EXAM_DURATION_MS,
      answers: loaded.answers ?? {},
    };

    // Jika waktu sudah habis saat halaman dibuka kembali, langsung submit.
    if (Date.now() >= normalized.endTimestamp) {
      saveSession({ ...normalized, status: "submitted", submittedAt: Date.now() });
      router.replace("/hasil");
      return;
    }

    setSession(normalized);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.getClientRects().length > 0);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerCloseRef.current?.focus();
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      drawerTriggerRef.current?.focus();
    };
  }, [drawerOpen]);

  const questions = session?.questions ?? [];
  const currentQuestion = questions[currentIndex];

  const answeredCount = useMemo(() => {
    if (!session) return 0;
    return Object.keys(session.answers).length;
  }, [session]);

  const finishExam = useCallback(
    (auto = false) => {
      if (submittingRef.current) return;
      if (!auto) {
        const confirmed = window.confirm(
          "Yakin ingin menyelesaikan ujian? Jawaban akan dikunci dan Anda akan melihat hasil.",
        );
        if (!confirmed) return;
      }

      submittingRef.current = true;
      markSessionSubmitted(Date.now());
      router.replace("/hasil");
    },
    [router],
  );

  const handleExpire = useCallback(() => {
    finishExam(true);
  }, [finishExam]);

  function handleAnswer(questionId: string, answer: AnswerKey) {
    if (!session) return;
    const nextAnswers = { ...session.answers, [questionId]: answer };
    const nextSession = { ...session, answers: nextAnswers };
    setSession(nextSession);
    saveAnswer(questionId, answer);
  }

  function goPrev() {
    setCurrentIndex((index) => Math.max(0, index - 1));
  }

  function goNext() {
    setCurrentIndex((index) => Math.min(questions.length - 1, index + 1));
  }

  if (loading || !session || !currentQuestion) {
    return (
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="bg-white border border-[#DCE4EC] rounded-xl p-8 text-sm text-[#475569]">
          Memuat sesi ujian...
        </div>
      </main>
    );
  }

  const progressPercent = (answeredCount / questions.length) * 100;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 bg-white border-b border-[#DCE4EC]">
        <div className="h-[3px] w-full bg-[#0F4C81]" aria-hidden />
        <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-2 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="hidden sm:block text-[10px] font-semibold leading-none tracking-wider uppercase text-[#0F4C81]">
                SIMULASI CAT SKD CPNS
              </p>
              <div className="flex items-center gap-2 sm:mt-1">
                <h1 className="truncate text-[15px] sm:text-lg font-bold leading-tight tracking-[-0.02em] text-[#0F172A]">
                  <span className="sm:hidden">Ujian</span>
                  <span className="hidden sm:inline">Ujian Berlangsung</span>
                </h1>
                {session.isFallback && (
                  <span className="hidden lg:inline-flex items-center rounded-full bg-[#EBF3FA] text-[#0F4C81] px-2 py-0.5 text-[10px] font-semibold">
                    Mode Cadangan
                  </span>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Timer endTimestamp={session.endTimestamp} onExpire={handleExpire} />
              <button
                ref={drawerTriggerRef}
                type="button"
                className="lg:hidden inline-flex h-11 shrink-0 items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold whitespace-nowrap text-[#0F172A] transition-colors duration-150 hover:bg-[#F1F5F9] hover:border-[#B8C7D6] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
                onClick={() => setDrawerOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={drawerOpen}
              >
                <svg className="hidden sm:block" width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden>
                  <rect x="1" y="1" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="5.5" y="1" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="10" y="1" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="1" y="5.5" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="5.5" y="5.5" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="10" y="5.5" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="1" y="10" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="5.5" y="10" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                  <rect x="10" y="10" width="3" height="3" rx="0.5" stroke="currentColor" strokeWidth="1.2" />
                </svg>
                Daftar Soal (<span className="num tabular-nums">{answeredCount}/{questions.length}</span>)
              </button>
              <button
                type="button"
                className="inline-flex h-11 w-11 sm:w-auto sm:px-3 items-center justify-center rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#475569] transition-colors duration-150 hover:bg-[#F1F5F9] hover:border-[#B8C7D6] hover:text-[#0F172A] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
                onClick={() => finishExam(false)}
                aria-label="Selesai Ujian"
              >
                <span className="sm:hidden" aria-hidden>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
                    <path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className="hidden sm:inline">Selesai</span>
              </button>
            </div>
          </div>

          <div className="mt-2 flex items-center gap-2.5">
            <div className="h-1.5 flex-1 bg-[#DCE4EC] rounded-full overflow-hidden" aria-hidden>
              <div
                className="h-full bg-[#0F4C81] transition-[width] duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="num shrink-0 text-[11px] leading-none font-medium text-[#526179] tabular-nums">
              <span className="font-semibold text-[#0F172A]">{answeredCount}</span> / {questions.length} · No.{" "}
              <span className="font-semibold text-[#0F4C81]">{currentQuestion.number}</span>
            </p>
          </div>
        </div>
      </header>

      {session.isFallback && (
        <div className="border-b border-[#DCE4EC] bg-[#EBF3FA] text-[#0F4C81] text-xs px-4 sm:px-6 lg:px-8 py-2">
          <div className="w-full max-w-5xl mx-auto">
            Mode Cadangan — sebagian/seluruh soal diambil dari bank soal lokal.
          </div>
        </div>
      )}

      <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
        <section className="w-full min-w-0">
          <QuestionCard
            question={currentQuestion}
            selected={session.answers[currentQuestion.id]}
            onAnswer={handleAnswer}
            onPrev={goPrev}
            onNext={goNext}
            onFinish={() => finishExam(false)}
            isFirst={currentIndex === 0}
            isLast={currentIndex === questions.length - 1}
          />
        </section>

        <aside className="hidden lg:block lg:sticky lg:top-[88px]">
          <QuestionGrid
            questions={questions}
            answers={session.answers}
            currentIndex={currentIndex}
            onSelect={setCurrentIndex}
            variant="sidebar"
          />
        </aside>
      </main>

      {drawerOpen && (
        <div
          ref={drawerRef}
          className="lg:hidden fixed inset-0 z-40"
          role="dialog"
          aria-modal="true"
          aria-label="Daftar Soal"
        >
          <button
            type="button"
            className="absolute inset-0 bg-[#0F172A]/40"
            aria-label="Tutup daftar soal"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[82vh] min-w-0 flex-col rounded-t-xl border-t border-[#DCE4EC] bg-white">
            <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#DCE4EC]" aria-hidden />
            <div className="flex items-center justify-between gap-3 border-b border-[#DCE4EC] px-4 sm:px-6 py-3">
              <div>
                <h2 className="text-sm font-bold tracking-[-0.02em] text-[#0F172A]">Daftar Soal</h2>
                <p className="num text-[11px] text-[#526179] tabular-nums">
                  {answeredCount} / {questions.length} terjawab
                </p>
              </div>
              <button
                ref={drawerCloseRef}
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#DCE4EC] bg-[#F8FAFC] text-[#475569] transition-colors duration-150 hover:border-[#B8C7D6] hover:text-[#0F172A] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F4C81]"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
                  <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <QuestionGrid
                questions={questions}
                answers={session.answers}
                currentIndex={currentIndex}
                onSelect={(index) => {
                  setCurrentIndex(index);
                  setDrawerOpen(false);
                }}
                variant="drawer"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
