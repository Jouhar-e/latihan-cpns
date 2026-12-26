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
      <main className="min-h-screen flex items-center justify-center px-4">
        <div className="bg-white border border-[#DCE4EC] rounded-xl p-8 text-sm text-[#475569]">
          Memuat hasil ujian...
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="h-[3px] w-full bg-[#0F4C81] no-print" aria-hidden />
      <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <header className="no-print">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#EBF3FA] text-[#0F4C81] px-3 py-1 text-[11px] font-semibold tracking-wider uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0F4C81]" aria-hidden />
            HASIL SIMULASI
          </span>
          <h1 className="mt-4 text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[#0F172A] leading-[1.12]">
            Ringkasan Skor <span className="text-[#0F4C81]">CAT SKD</span>
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#475569] max-w-2xl leading-[1.6]">
            Evaluasi performa TWK, TIU, dan TKP beserta perbandingan passing grade, target aman BPS,
            dan rekomendasi topik yang perlu diperkuat.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button type="button" className="btn btn-primary h-11 px-4 text-sm" onClick={handlePrint}>
              Download Ringkasan PDF
            </button>
            <Link href="/ujian" className="btn btn-secondary h-11 px-4 text-sm">
              Lihat Soal Lagi
            </Link>
            <button type="button" className="btn btn-secondary h-11 px-4 text-sm" onClick={handleRestart}>
              Mulai Ulang
            </button>
          </div>
        </header>

        {session.isFallback && (
          <div className="notice no-print mt-6">
            Mode Cadangan — sebagian/seluruh soal pada sesi ini diambil dari bank soal lokal.
          </div>
        )}

        <section className="score-strip no-print mt-8" aria-label="Skor per subtes dan total">
          {SUBTEST_ORDER.map((category, index) => {
            const sub = result.perSubtest[category];
            return (
              <ScoreCell
                key={category}
                cellClass={`score-cell${index === 3 ? " bg-[#F8FAFC]" : ""}`}
                label={<span className="num">{category}</span>}
                sublabel={SUBTESTS[category].name}
                score={sub.score}
                maxScore={sub.maxScore}
                passed={sub.passed}
                passLabel="Lulus PG"
                failLabel="Di bawah PG"
                footer={
                  <>
                    PG <span className="num font-semibold">{SUBTESTS[category].passingGrade}</span> ·
                    Benar <span className="num font-semibold">{sub.correct}</span>/
                    <span className="num">{sub.total}</span>
                  </>
                }
              />
            );
          })}
          <ScoreCell
            cellClass="score-cell bg-[#F8FAFC]"
            label="TOTAL SKOR"
            sublabel="TWK + TIU + TKP"
            score={result.totalScore}
            maxScore={result.maxTotalScore}
            passed={result.passed}
            passLabel="Lulus PG"
            failLabel="Belum lulus"
            footer={
              <>
                Minimal <span className="num font-semibold">{PASSING_TOTAL}</span> · Target BPS{" "}
                <span className="num font-semibold">
                  {TARGET_BPS_MIN}–{TARGET_BPS_MAX}
                </span>
              </>
            }
          />
        </section>

        <section
          className="no-print mt-6 bg-white border border-[#DCE4EC] rounded-xl overflow-hidden"
          aria-label="Perbandingan passing grade dan target BPS"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE4EC] px-4 sm:px-6 py-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[#0F172A]">
                Passing Grade vs Target BPS
              </h2>
              <p className="mt-1 text-xs text-[#526179]">
                Bandingkan skor Anda dengan batas kelulusan dan rentang aman BPS.
              </p>
            </div>
            <span
              className={[
                "inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold",
                result.passed
                  ? "bg-[#0F4C81] text-white"
                  : "border border-[#DCE4EC] bg-[#F8FAFC] text-[#475569]",
              ].join(" ")}
            >
              {result.passed ? "LULUS PASSING GRADE" : "BELUM LULUS PASSING GRADE"}
            </span>
          </div>

          <div className="divide-y divide-[#DCE4EC]">
            {SUBTEST_ORDER.map((category) => {
              const sub = result.perSubtest[category];
              const info = SUBTESTS[category];
              return (
                <ComparisonRow
                  key={category}
                  code={category}
                  description={info.name}
                  passed={sub.passed}
                  score={sub.score}
                  passingGrade={info.passingGrade}
                  target={`${info.targetMin}–${info.targetMax}`}
                />
              );
            })}
            <ComparisonRow
              code="TOTAL"
              description="Skor gabungan ketiga subtes"
              passed={result.passed}
              score={result.totalScore}
              passingGrade={PASSING_TOTAL}
              target={`${TARGET_BPS_MIN}–${TARGET_BPS_MAX}`}
              emphasized
            />
          </div>

          <div className="border-t border-[#DCE4EC] bg-[#F8FAFC] px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#475569]">
            <span>
              Wajib lulus ketiga subtes dan total minimal{" "}
              <strong className="num font-semibold text-[#0F172A]">{PASSING_TOTAL}</strong>.
            </span>
            <span className="font-medium text-[#0F4C81]">
              {result.targetReached
                ? `Target aman tercapai (+${result.totalScore - TARGET_BPS_MIN} dari batas bawah)`
                : `Kurang ${result.gapToTarget} poin ke target aman ${TARGET_BPS_MIN}–${TARGET_BPS_MAX}`}
            </span>
          </div>
        </section>

        <div className="no-print mt-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="bg-white border border-[#DCE4EC] rounded-xl p-5 sm:p-6">
            <h2 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[#0F172A]">
              Analisis Kelemahan per Topik
            </h2>
            <p className="mt-1 text-xs text-[#526179]">
              Prioritaskan topik dengan akurasi terendah untuk latihan berikutnya.
            </p>
            {weakTopics.length === 0 ? (
              <p className="mt-4 text-sm text-[#526179]">Belum ada data.</p>
            ) : (
              <div className="mt-4 flex flex-col gap-2.5">
                {weakTopics.map((topic) => (
                  <div
                    key={`${topic.category}-${topic.topic}`}
                    className="border border-[#DCE4EC] rounded-lg p-3.5"
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <strong className="text-sm font-semibold text-[#0F172A]">{topic.topic}</strong>
                        <span className="num ml-1.5 text-[11px] font-semibold text-[#0F4C81]">
                          {topic.category}
                        </span>
                      </div>
                      <span className="num shrink-0 text-sm font-semibold tabular-nums text-[#0F4C81]">
                        {Math.round(topic.accuracy * 100)}%
                      </span>
                    </div>
                    <div className="progress-track mt-2 rounded-full" aria-hidden>
                      <div
                        className="progress-fill"
                        style={{ width: `${Math.round(topic.accuracy * 100)}%` }}
                      />
                    </div>
                    <p className="mt-2 text-xs text-[#526179]">
                      Skor <span className="num font-medium text-[#0F172A]">{topic.score}</span>/
                      <span className="num">{topic.maxScore}</span> · Terjawab{" "}
                      <span className="num font-medium text-[#0F172A]">{topic.answered}</span>/
                      <span className="num">{topic.total}</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-[#DCE4EC] rounded-xl p-5 sm:p-6">
            <h2 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[#0F172A]">
              Cara Pengerjaan Lebih Mudah / Trik Cepat
            </h2>
            <p className="mt-1 text-xs text-[#526179]">
              Gunakan trik ini untuk memperbaiki topik yang masih lemah.
            </p>
            {weakTopics.length === 0 ? (
              <p className="mt-4 text-sm text-[#526179]">Tidak ada rekomendasi khusus.</p>
            ) : (
              <div className="mt-4 flex flex-col gap-2.5">
                {weakTopics.slice(0, 5).map((topic) => (
                  <div
                    key={`tip-${topic.category}-${topic.topic}`}
                    className="bg-[#F8FAFC] border border-[#DCE4EC] rounded-lg p-3.5"
                  >
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {topic.topic}{" "}
                      <span className="num text-[11px] font-semibold text-[#0F4C81]">
                        ({topic.category})
                      </span>
                    </p>
                    <p className="mt-1.5 text-sm leading-[1.6] text-[#475569]">
                      {topic.quickTrick}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="mt-6">
          <PdfSummary
            result={result}
            weakTopics={weakTopics}
            generatedAt={generatedAt}
            isFallback={session.isFallback}
            questions={session.questions}
            answers={session.answers}
          />
        </div>

        <p className="no-print mt-4 text-xs text-[#475569]">
          Tombol &quot;Download Ringkasan PDF&quot; akan membuka dialog cetak browser. Pilih &quot;Save as
          PDF&quot; untuk menyimpan.
        </p>
      </main>
    </div>
  );
}

function ScoreCell({
  cellClass,
  label,
  sublabel,
  score,
  maxScore,
  passed,
  passLabel,
  failLabel,
  footer,
}: {
  cellClass: string;
  label: React.ReactNode;
  sublabel: string;
  score: number;
  maxScore: number;
  passed: boolean;
  passLabel: string;
  failLabel: string;
  footer: React.ReactNode;
}) {
  return (
    <div className={cellClass}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0F4C81]">
            {label}
          </p>
          <p className="mt-0.5 truncate text-xs text-[#526179]">{sublabel}</p>
        </div>
        <span
          className={[
            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
            passed
              ? "bg-[#EBF3FA] text-[#0F4C81]"
              : "border border-[#DCE4EC] bg-white text-[#526179]",
          ].join(" ")}
        >
          {passed ? passLabel : failLabel}
        </span>
      </div>
      <p className="mt-3 flex items-baseline gap-1.5">
        <span className="num text-3xl font-semibold tabular-nums text-[#0F172A]">{score}</span>
        <span className="num text-sm font-medium tabular-nums text-[#526179]">/ {maxScore}</span>
      </p>
      <p className="mt-1.5 text-xs text-[#526179]">{footer}</p>
    </div>
  );
}

function ComparisonRow({
  code,
  description,
  passed,
  score,
  passingGrade,
  target,
  emphasized = false,
}: {
  code: string;
  description: string;
  passed: boolean;
  score: number;
  passingGrade: number;
  target: string;
  emphasized?: boolean;
}) {
  return (
    <div
      className={[
        "px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3",
        emphasized ? "bg-[#F8FAFC]" : "",
      ].join(" ")}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="num text-sm font-semibold tracking-wide text-[#0F4C81]">{code}</span>
          <span
            className={[
              "rounded px-1.5 py-0.5 text-[10px] font-semibold",
              passed
                ? "bg-[#EBF3FA] text-[#0F4C81]"
                : "border border-[#DCE4EC] bg-white text-[#526179]",
            ].join(" ")}
          >
            {passed ? "LULUS PG" : "DI BAWAH PG"}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-[#526179]">{description}</p>
      </div>
      <div className="flex items-center gap-5 sm:gap-9">
        <Metric label="Skor" value={String(score)} primary />
        <Metric label="PG" value={String(passingGrade)} />
        <Metric label="Target" value={target} />
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  primary = false,
}: {
  label: string;
  value: string;
  primary?: boolean;
}) {
  return (
    <div className="text-right">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#475569]">{label}</p>
      <p
        className={[
          "num mt-0.5 text-sm font-semibold tabular-nums",
          primary ? "text-[#0F4C81]" : "text-[#0F172A]",
        ].join(" ")}
      >
        {value}
      </p>
    </div>
  );
}
