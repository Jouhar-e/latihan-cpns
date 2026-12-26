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
  const submittingRef = useRef(false);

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
      <main style={{ padding: "2rem 0" }}>
        <div className="container-page">
          <div className="card" style={{ padding: "2rem", textAlign: "center" }}>
            <p style={{ margin: 0, color: "#475569" }}>Memuat sesi ujian...</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main style={{ padding: "1rem 0 2.5rem" }}>
      <div className="container-page">
        <header
          className="card"
          style={{
            padding: "1rem 1.25rem",
            marginBottom: "1rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
            flexWrap: "wrap",
          }}
        >
          <div>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: "#0b4f8a", letterSpacing: "0.04em" }}>
              SIMULASI CAT SKD CPNS
            </p>
            <h1 style={{ margin: "0.2rem 0 0.2rem", fontSize: 22, lineHeight: 1.2 }}>Ujian Berlangsung</h1>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Terjawab <strong style={{ color: "#0f172a" }}>{answeredCount}</strong> dari {questions.length} soal
              {session.isFallback ? " • Mode Cadangan" : ""}
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <Timer endTimestamp={session.endTimestamp} onExpire={handleExpire} />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => finishExam(false)}
              style={{ borderColor: "#fecaca", color: "#b91c1c" }}
            >
              Selesai Ujian
            </button>
          </div>
        </header>

        {session.isFallback && (
          <div
            style={{
              marginBottom: "1rem",
              padding: "0.7rem 0.9rem",
              borderRadius: 10,
              background: "#fffbeb",
              border: "1px solid #fde68a",
              color: "#92400e",
              fontSize: 13,
            }}
          >
            Mode Cadangan — sebagian/seluruh soal diambil dari bank soal lokal.
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.8fr) minmax(280px, 1fr)",
            gap: "1rem",
            alignItems: "start",
          }}
        >
          <section>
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

          <aside>
            <QuestionGrid
              questions={questions}
              answers={session.answers}
              currentIndex={currentIndex}
              onSelect={setCurrentIndex}
            />
          </aside>
        </div>
      </div>
    </main>
  );
}
