/**
 * Tipe data inti untuk Simulasi CAT SKD CPNS.
 * Nomor soal mengikuti aturan CAT BKN: 1-30 TWK, 31-65 TIU, 66-110 TKP.
 */

/** Kode subtes SKD. */
export type Subtest = "TWK" | "TIU" | "TKP";

/** Kunci jawaban yang dipakai CAT (lima opsi A-E). */
export type AnswerKey = "A" | "B" | "C" | "D" | "E";

/** Status siklus pengerjaan ujian. */
export type ExamStatus = "in_progress" | "submitted";

export interface Option {
  key: AnswerKey;
  text: string;
  /**
   * Bobot nilai khusus TKP (1-5). Untuk TWK/TIU tidak dipakai,
   * sehingga boleh diabaikan.
   */
  weight?: number;
}

/** Metadata satu subtes: rentang nomor, bobot, dan ambang batas. */
export interface SubtestInfo {
  category: Subtest;
  name: string;
  startNumber: number;
  endNumber: number;
  questionCount: number;
  maxScore: number;
  passingGrade: number;
  targetMin: number;
  targetMax: number;
}

export interface Question {
  /** ID unik, misalnya "twk-001". Dipakai sebagai kunci jawaban di localStorage. */
  id: string;
  /** Nomor urut global 1-110 sesuai aturan CAT BKN. */
  number: number;
  category: Subtest;
  topic: string;
  question: string;
  /** Selalu lima opsi A-E. */
  options: Option[];
  /** TWK/TIU: opsi benar. TKP: opsi dengan bobot 5. */
  correctAnswer: AnswerKey;
  explanation: string;
  quickTrick: string;
}

/** Sesi ujian yang disimpan di localStorage. */
export interface ExamSession {
  id: string;
  startedAt: number;
  /** Timestamp akhir (ms) agar timer tetap akurat setelah halaman di-refresh. */
  endTimestamp: number;
  questions: Question[];
  /** Kunci: question.id, nilai: pilihan peserta. */
  answers: Record<string, AnswerKey>;
  /** true jika sebagian soal berasal dari bank cadangan. */
  isFallback: boolean;
  status: ExamStatus;
  submittedAt?: number;
}
