import type {
  AnswerKey,
  Question,
  Subtest,
  SubtestInfo,
} from "@/types/cat";

/** Urutan resmi subtes SKD. */
export const SUBTEST_ORDER = ["TWK", "TIU", "TKP"] as const satisfies readonly Subtest[];

/** Prioritas saat skor total seri: TKP > TIU > TWK. */
export const TIE_BREAKER_ORDER = ["TKP", "TIU", "TWK"] as const satisfies readonly Subtest[];

export const TOTAL_QUESTIONS = 110;
export const EXAM_DURATION_MS = 100 * 60 * 1000;

export const PASSING_TOTAL = 311;
export const TARGET_BPS_MIN = 420;
export const TARGET_BPS_MAX = 450;

export const SUBTESTS: Record<Subtest, SubtestInfo> = {
  TWK: {
    category: "TWK",
    name: "Tes Wawasan Kebangsaan",
    startNumber: 1,
    endNumber: 30,
    questionCount: 30,
    maxScore: 150,
    passingGrade: 65,
    targetMin: 100,
    targetMax: 110,
  },
  TIU: {
    category: "TIU",
    name: "Tes Intelegensi Umum",
    startNumber: 31,
    endNumber: 65,
    questionCount: 35,
    maxScore: 175,
    passingGrade: 80,
    targetMin: 130,
    targetMax: 140,
  },
  TKP: {
    category: "TKP",
    name: "Tes Karakteristik Pribadi",
    startNumber: 66,
    endNumber: 110,
    questionCount: 45,
    maxScore: 225,
    passingGrade: 166,
    targetMin: 190,
    targetMax: 200,
  },
};

export interface SubtestResult {
  category: Subtest;
  score: number;
  maxScore: number;
  correct: number;
  answered: number;
  total: number;
  passed: boolean;
  targetMin: number;
  targetMax: number;
  meetsTarget: boolean;
  /** Berapa poin lagi yang dibutuhkan untuk mencapai batas bawah target aman. */
  gapToTarget: number;
}

export interface ExamResult {
  perSubtest: Record<Subtest, SubtestResult>;
  totalScore: number;
  maxTotalScore: number;
  /** Lulus jika ketiga subtes memenuhi passing grade dan total minimal 311. */
  passed: boolean;
  /** Total skor mencapai batas bawah target aman BPS (420). */
  targetReached: boolean;
  /** Total skor berada di rentang 420-450. */
  inTargetRange: boolean;
  gapToTarget: number;
}

export interface TopicAccuracy {
  topic: string;
  category: Subtest;
  total: number;
  answered: number;
  score: number;
  maxScore: number;
  /** Akurasi 0-1 (skor dibagi skor maksimal topik). */
  accuracy: number;
  quickTrick: string;
}

export function getSubtestInfo(category: Subtest): SubtestInfo {
  return SUBTESTS[category];
}

/** Tentukan subtes berdasarkan nomor soal global 1-110. */
export function getSubtestByNumber(number: number): Subtest {
  if (number <= SUBTESTS.TWK.endNumber) return "TWK";
  if (number <= SUBTESTS.TIU.endNumber) return "TIU";
  return "TKP";
}

function normalizeWeight(weight: number | undefined): number {
  if (typeof weight !== "number" || !Number.isFinite(weight)) return 0;
  return Number.isInteger(weight) && weight >= 1 && weight <= 5 ? weight : 0;
}

/** Nilai satu soal: TWK/TIU biner 5/0, TKP memakai bobot opsi 1-5. */
export function scoreQuestion(
  question: Question,
  answer: AnswerKey | undefined,
): number {
  if (!answer) return 0;

  if (question.category === "TKP") {
    const chosen = question.options.find((option) => option.key === answer);
    return chosen ? normalizeWeight(chosen.weight) : 0;
  }

  return answer === question.correctAnswer ? 5 : 0;
}

/** Hitung seluruh skor ujian beserta status passing grade dan target BPS. */
export function calculateScores(
  questions: readonly Question[],
  answers: Readonly<Record<string, AnswerKey | undefined>>,
): ExamResult {
  const perSubtest = {} as Record<Subtest, SubtestResult>;

  for (const category of SUBTEST_ORDER) {
    const info = SUBTESTS[category];
    const items = questions.filter((question) => question.category === category);
    let score = 0;
    let correct = 0;
    let answered = 0;

    for (const question of items) {
      const answer = answers[question.id];
      if (answer) answered += 1;
      const point = scoreQuestion(question, answer);
      score += point;
      if (point === 5) correct += 1;
    }

    perSubtest[category] = {
      category,
      score,
      maxScore: info.maxScore,
      correct,
      answered,
      total: items.length,
      passed: score >= info.passingGrade,
      targetMin: info.targetMin,
      targetMax: info.targetMax,
      meetsTarget: score >= info.targetMin && score <= info.targetMax,
      gapToTarget: Math.max(0, info.targetMin - score),
    };
  }

  const totalScore = SUBTEST_ORDER.reduce(
    (sum, category) => sum + perSubtest[category].score,
    0,
  );
  const maxTotalScore = SUBTEST_ORDER.reduce(
    (sum, category) => sum + SUBTESTS[category].maxScore,
    0,
  );

  return {
    perSubtest,
    totalScore,
    maxTotalScore,
    passed:
      SUBTEST_ORDER.every((category) => perSubtest[category].passed) &&
      totalScore >= PASSING_TOTAL,
    targetReached: totalScore >= TARGET_BPS_MIN,
    inTargetRange: totalScore >= TARGET_BPS_MIN && totalScore <= TARGET_BPS_MAX,
    gapToTarget: Math.max(0, TARGET_BPS_MIN - totalScore),
  };
}

/** Rekap akurasi per topik, diurutkan dari yang paling lemah. */
export function getTopicAccuracy(
  questions: readonly Question[],
  answers: Readonly<Record<string, AnswerKey | undefined>>,
): TopicAccuracy[] {
  const buckets = new Map<string, TopicAccuracy>();

  for (const question of questions) {
    const key = `${question.category}:${question.topic}`;
    let bucket = buckets.get(key);

    if (!bucket) {
      bucket = {
        topic: question.topic,
        category: question.category,
        total: 0,
        answered: 0,
        score: 0,
        maxScore: 0,
        accuracy: 0,
        quickTrick: question.quickTrick,
      };
      buckets.set(key, bucket);
    }

    const answer = answers[question.id];
    bucket.total += 1;
    bucket.maxScore += 5;
    if (answer) bucket.answered += 1;
    bucket.score += scoreQuestion(question, answer);
  }

  const topics = Array.from(buckets.values());
  for (const topic of topics) {
    topic.accuracy = topic.maxScore === 0 ? 0 : topic.score / topic.maxScore;
  }

  return topics.sort(
    (a, b) => a.accuracy - b.accuracy || a.topic.localeCompare(b.topic),
  );
}

/** Ambil sejumlah topik terlemah untuk ditampilkan di halaman hasil. */
export function getWeakTopics(
  topics: readonly TopicAccuracy[],
  limit = 5,
): TopicAccuracy[] {
  return topics.slice(0, Math.max(0, limit));
}

/** Pembanding untuk tie-breaker: TKP, lalu TIU, lalu TWK. */
export function compareByTieBreaker(a: ExamResult, b: ExamResult): number {
  for (const category of TIE_BREAKER_ORDER) {
    const diff = b.perSubtest[category].score - a.perSubtest[category].score;
    if (diff !== 0) return diff;
  }
  return b.totalScore - a.totalScore;
}

/** Urutkan hasil ujian dengan tie-breaker TKP > TIU > TWK. */
export function sortByTieBreaker(results: readonly ExamResult[]): ExamResult[] {
  return [...results].sort(compareByTieBreaker);
}
