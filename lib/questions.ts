import fallbackData from "@/data/fallback-questions.json";
import type { AnswerKey, Question, Subtest } from "@/types/cat";

export const ANSWER_KEYS: readonly AnswerKey[] = ["A", "B", "C", "D", "E"];

const SUBTEST_LIST: readonly Subtest[] = ["TWK", "TIU", "TKP"];

/** Bank cadangan tervalidasi (dipakai server maupun client). */
export const FALLBACK_QUESTIONS: Question[] = (Array.isArray(fallbackData) ? fallbackData : []).filter(
  (q): q is Question =>
    typeof q === "object" &&
    q !== null &&
    typeof q.id === "string" &&
    typeof q.number === "number" &&
    SUBTEST_LIST.includes(q.category as Subtest) &&
    typeof q.topic === "string" &&
    typeof q.question === "string" &&
    Array.isArray(q.options) &&
    q.options.length === 5 &&
    q.options.every(
      (o) =>
        typeof o === "object" &&
        o !== null &&
        ANSWER_KEYS.includes(o.key as AnswerKey) &&
        typeof o.text === "string",
    ) &&
    ANSWER_KEYS.includes(q.correctAnswer as AnswerKey) &&
    typeof q.explanation === "string" &&
    typeof q.quickTrick === "string",
);

export function normalizeQuestionText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Fisher-Yates shuffle murni: tidak memutasi array asal. */
export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Acak urutan opsi A-E dan petakan ulang kunci serta kunci jawaban.
 * Untuk TKP, bobot (weight) ikut berpindah bersama teks opsi sehingga
 * penilaian tetap 100% akurat; correctAnswer diarahkan ke opsi berbobot 5.
 */
export function shuffleQuestionOptions(question: Question): Question {
  const indexed = fisherYatesShuffle(
    question.options.map((option, originalIndex) => ({ option, originalIndex })),
  );

  const options = indexed.map(({ option }, index) => ({
    ...option,
    key: ANSWER_KEYS[index],
  }));

  let correctAnswer: AnswerKey;
  if (question.category === "TKP") {
    const bestIndex = indexed.findIndex(({ option }) => option.weight === 5);
    correctAnswer = bestIndex >= 0 ? ANSWER_KEYS[bestIndex] : question.correctAnswer;
  } else {
    const originalCorrectIndex = question.options.findIndex(
      (option) => option.key === question.correctAnswer,
    );
    const mappedIndex = indexed.findIndex(({ originalIndex }) => originalIndex === originalCorrectIndex);
    correctAnswer = mappedIndex >= 0 ? ANSWER_KEYS[mappedIndex] : question.correctAnswer;
  }

  return { ...question, options, correctAnswer };
}

/**
 * Bangun bank soal acak untuk SATU sesi baru:
 * urutan soal diacak di dalam tiap kategori (TWK, TIU, TKP),
 * lalu opsi A-E tiap soal diacak dengan pemetaan jawaban yang benar.
 */
export function createSessionQuestionBank(): Question[] {
  return SUBTEST_LIST.flatMap((category) =>
    fisherYatesShuffle(FALLBACK_QUESTIONS.filter((q) => q.category === category)).map(
      shuffleQuestionOptions,
    ),
  );
}

export interface TakeFallbackOptions {
  bank: readonly Question[];
  category: Subtest;
  startNumber: number;
  count: number;
  /** Cuplikan soal yang sudah dipakai di batch sebelumnya (API). */
  excludePrompts?: readonly string[];
  /** ID bank yang sudah dipakai sesi ini. */
  usedIds?: Set<string>;
  /** Kunci teks soal yang sudah dipakai sesi ini. */
  usedQuestionKeys?: Set<string>;
  /** Prefix ID unik: "local" (client) atau "fallback" (API). */
  idPrefix?: "local" | "fallback";
}

/**
 * Ambil sejumlah soal dari bank yang sudah diacak untuk sesi ini,
 * hindari duplikat, beri ID unik, dan nomori ulang sesuai batch.
 */
export function takeFallback({
  bank,
  category,
  startNumber,
  count,
  excludePrompts = [],
  usedIds = new Set<string>(),
  usedQuestionKeys = new Set<string>(),
  idPrefix = "local",
}: TakeFallbackOptions): Question[] {
  const pool = bank.filter((question) => question.category === category);
  if (pool.length === 0 || count <= 0) return [];

  const keyOf = (q: Question) => normalizeQuestionText(q.question);
  const exclude = new Set(excludePrompts.map(normalizeQuestionText).filter(Boolean));

  const preferred = pool.filter(
    (q) => !usedIds.has(q.id) && !usedQuestionKeys.has(keyOf(q)) && !exclude.has(keyOf(q)),
  );
  const rest = pool.filter((q) => !preferred.includes(q));
  const ordered = [...preferred, ...rest];

  const picked: Question[] = [];
  const seen = new Set<string>();

  for (const template of ordered) {
    const key = keyOf(template);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(template);
    if (picked.length >= count) break;
  }

  // Jika bank lebih kecil dari permintaan, isi sisa dengan siklus (tetap ber-ID unik).
  for (let i = 0; picked.length < count && i < ordered.length; i += 1) {
    picked.push(ordered[i % ordered.length]);
  }

  return picked.slice(0, count).map((template, index) => {
    const number = startNumber + index;
    usedIds.add(template.id);
    usedQuestionKeys.add(keyOf(template));
    return {
      ...template,
      id: `${idPrefix}-${category.toLowerCase()}-${number}-${template.id}`,
      number,
    };
  });
}
