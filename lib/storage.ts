import type { AnswerKey, ExamSession } from "@/types/cat";

const SESSION_KEY = "cat-bps:session:v1";

/** localStorage hanya boleh dipakai di browser; aman saat SSR. */
function canUseStorage(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

/** Baca JSON dengan aman. Mengembalikan fallback saat gagal atau rusak. */
export function readJSON<T>(key: string, fallback: T): T {
  if (!canUseStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Tulis JSON dengan aman. Mengembalikan false saat storage penuh/terblokir. */
export function writeJSON<T>(key: string, value: T): boolean {
  if (!canUseStorage()) return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Hapus kunci dengan aman. */
export function removeKey(key: string): boolean {
  if (!canUseStorage()) return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function isAnswerMap(value: unknown): value is Record<string, AnswerKey> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  return Object.values(value).every(
    (answer) =>
      answer === "A" ||
      answer === "B" ||
      answer === "C" ||
      answer === "D" ||
      answer === "E",
  );
}

/** Validasi ringan agar data localStorage yang korup tidak merusak UI. */
export function isExamSession(value: unknown): value is ExamSession {
  if (typeof value !== "object" || value === null) return false;
  const session = value as Partial<ExamSession>;
  return (
    typeof session.id === "string" &&
    typeof session.startedAt === "number" &&
    typeof session.endTimestamp === "number" &&
    Array.isArray(session.questions) &&
    session.questions.length > 0 &&
    isAnswerMap(session.answers) &&
    typeof session.isFallback === "boolean" &&
    (session.status === "in_progress" || session.status === "submitted")
  );
}

export function saveSession(session: ExamSession): boolean {
  return writeJSON(SESSION_KEY, session);
}

export function loadSession(): ExamSession | null {
  const value = readJSON<unknown>(SESSION_KEY, null);
  return isExamSession(value) ? value : null;
}

export function clearSession(): boolean {
  return removeKey(SESSION_KEY);
}

/** Helper khusus timer: akhir ujian tetap akurat setelah refresh. */
export function loadEndTimestamp(): number | null {
  return loadSession()?.endTimestamp ?? null;
}

/** Simpan satu jawaban tanpa menimpa field sesi lainnya. */
export function saveAnswer(questionId: string, answer: AnswerKey): boolean {
  const session = loadSession();
  if (!session) return false;
  return saveSession({
    ...session,
    answers: { ...session.answers, [questionId]: answer },
  });
}

/** Simpan seluruh jawaban sekaligus (dipakai saat submit akhir). */
export function saveAnswers(answers: Record<string, AnswerKey>): boolean {
  const session = loadSession();
  if (!session) return false;
  return saveSession({ ...session, answers });
}

export function markSessionSubmitted(submittedAt = Date.now()): boolean {
  const session = loadSession();
  if (!session) return false;
  return saveSession({ ...session, status: "submitted", submittedAt });
}
