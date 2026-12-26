import { randomUUID } from "node:crypto";

import { GoogleGenAI, Type } from "@google/genai";
import { NextResponse } from "next/server";
import { z } from "zod";

import { createSessionQuestionBank, normalizeQuestionText, takeFallback } from "@/lib/questions";
import { SUBTESTS } from "@/lib/scoring";
import type { AnswerKey, Question, Subtest } from "@/types/cat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Model Flash tervalidasi; env kosong/invalid selalu jatuh ke gemini-3.5-flash-lite. */
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const ENV_MODEL = process.env.GEMINI_MODEL?.trim();
const MODEL = ENV_MODEL && /^[a-z0-9._-]+$/i.test(ENV_MODEL) ? ENV_MODEL : DEFAULT_MODEL;
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 45_000) || 45_000;
const MAX_COUNT = 15;

const answerKeySchema = z.enum(["A", "B", "C", "D", "E"]);

const optionSchema = z.object({
  key: answerKeySchema,
  text: z.string().min(1),
  weight: z.number().int().min(1).max(5).optional(),
});

const requestSchema = z.object({
  category: z.enum(["TWK", "TIU", "TKP"]),
  count: z.number().int().min(1).max(MAX_COUNT).default(10),
  pin: z.string().optional(),
  /** Nomor global pertama untuk batch ini. Dipakai client saat mengirim 8 batch. */
  startNumber: z.number().int().min(1).max(110).optional(),
  /** Fokus subtopik batch ini agar tidak duplikat antar batch. */
  subtopics: z.array(z.string().min(1).max(80)).max(8).optional(),
  /** Cuplikan soal sebelumnya untuk mencegah duplikasi. */
  excludePrompts: z.array(z.string().min(1).max(220)).max(40).optional(),
});

type AiQuestion = {
  topic: string;
  question: string;
  options: Array<{ key: AnswerKey; text: string; weight?: number }>;
  correctAnswer: AnswerKey;
  explanation: string;
  quickTrick: string;
};

function buildAiQuestionSchema(category: Subtest) {
  return z
    .object({
      topic: z.string().min(1),
      question: z.string().min(1),
      options: z.array(optionSchema).length(5),
      correctAnswer: answerKeySchema,
      explanation: z.string().min(1),
      quickTrick: z.string().min(1),
    })
    .superRefine((item, ctx) => {
      const keys = item.options.map((option) => option.key);
      const expectedKeys: AnswerKey[] = ["A", "B", "C", "D", "E"];
      if (expectedKeys.some((key) => !keys.includes(key))) {
        ctx.addIssue({ code: "custom", message: "Opsi wajib tepat A-E", input: item });
      }

      if (category === "TKP") {
        const weights = item.options
          .map((option) => option.weight ?? 0)
          .sort((a, b) => a - b)
          .join(",");
        if (weights !== "1,2,3,4,5") {
          ctx.addIssue({
            code: "custom",
            message: "Bobot TKP wajib 1-5 sekali tiap opsi",
            input: item,
          });
        }
        const best = item.options.find((option) => option.weight === 5);
        if (!best || best.key !== item.correctAnswer) {
          ctx.addIssue({
            code: "custom",
            message: "Kunci TKP wajib opsi berbobot 5",
            input: item,
          });
        }
      }
    });
}

function buildPrompt(
  category: Subtest,
  count: number,
  startNumber: number,
  subtopics: string[] = [],
  excludePrompts: string[] = [],
): string {
  const info = SUBTESTS[category];
  const guides: Record<Subtest, string> = {
    TWK:
      "UUD 1945, Pancasila, Sejarah Indonesia, Wawasan Nusantara, Ketahanan Nasional, Hak Asasi Manusia, nasionalisme, dan sistem pemerintahan.",
    TIU:
      "Silogisme, penalaran verbal, deret angka, perbandingan pekerja, analitis, hitung cepat, logika matematika, serta sinonim/antonim.",
    TKP:
      "Integritas, disiplin, tanggung jawab, kerja sama, inisiatif, empati, komunikasi, problem solving, adaptabilitas, dan pengabdian.",
  };

  const tkpRule =
    category === "TKP"
      ? "Berikan weight 1-5 pada kelima opsi, masing-masing dipakai sekali. Acak urutan bobotnya. Field correctAnswer HARUS kunci opsi yang berweight 5."
      : "Jangan sertakan field weight. Field correctAnswer adalah kunci opsi yang benar.";

  const focusLine =
    subtopics.length > 0
      ? `Fokus subtopik batch ini (wajib diprioritaskan): ${subtopics.join(", ")}.`
      : `Cakupan topik: ${guides[category]}`;

  const avoidLine =
    excludePrompts.length > 0
      ? `JANGAN membuat soal yang mirip/duplikat dengan cuplikan soal berikut:\n- ${excludePrompts
          .slice(-20)
          .join("\n- ")}`
      : "Pastikan semua soal unik dan tidak saling duplikat.";

  return [
    "Kamu adalah penyusun soal Simulasi CAT SKD CPNS berkualitas tinggi untuk persiapan seleksi CPNS.",
    `Buat tepat ${count} soal baru untuk subtes ${category} (${info.name}).`,
    focusLine,
    `Server akan menomori soal mulai ${startNumber} sampai ${startNumber + count - 1}, JANGAN sertakan id, number, atau category.`,
    "Setiap soal wajib memiliki: topic, question, options, correctAnswer, explanation, quickTrick.",
    "options wajib berisi tepat lima objek dengan key A, B, C, D, E dan urutan tersebut.",
    tkpRule,
    avoidLine,
    "Buat soal variatif, tidak mengulang soal umum yang terlalu mudah, dan sertakan penjelasan serta trik cepat dalam bahasa Indonesia.",
    "Kembalikan HANYA JSON valid berbentuk objek dengan satu field bernama questions berupa array.",
  ].join("\n");
}

function buildResponseSchema(category: Subtest) {
  const optionProperties: Record<string, unknown> = {
    key: { type: Type.STRING, enum: ["A", "B", "C", "D", "E"] },
    text: { type: Type.STRING },
  };
  if (category === "TKP") {
    optionProperties.weight = { type: Type.INTEGER, minimum: 1, maximum: 5 };
  }

  return {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            topic: { type: Type.STRING },
            question: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: optionProperties,
                required: category === "TKP" ? ["key", "text", "weight"] : ["key", "text"],
              },
            },
            correctAnswer: { type: Type.STRING, enum: ["A", "B", "C", "D", "E"] },
            explanation: { type: Type.STRING },
            quickTrick: { type: Type.STRING },
          },
          required: ["topic", "question", "options", "correctAnswer", "explanation", "quickTrick"],
        },
      },
    },
    required: ["questions"],
  };
}

function normalizeAiQuestions(
  items: AiQuestion[],
  category: Subtest,
  startNumber: number,
): Question[] {
  const batchId = randomUUID().slice(0, 8);
  return items.map((item, index) => {
    const number = startNumber + index;
    return {
      id: `${category.toLowerCase()}-${batchId}-${number}`,
      number,
      category,
      topic: item.topic,
      question: item.question,
      options: item.options.map((option) =>
        category === "TKP"
          ? { key: option.key, text: option.text, weight: option.weight }
          : { key: option.key, text: option.text },
      ),
      correctAnswer: item.correctAnswer,
      explanation: item.explanation,
      quickTrick: item.quickTrick,
    };
  });
}

/** Hapus markdown fence (```json / ```) dan teks di luar objek JSON sebelum parse. */
function stripMarkdownFences(rawText: string): string {
  const trimmed = rawText.trim();
  const withoutOuterFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();
  const innerFence = withoutOuterFences.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (innerFence) return innerFence[1].trim();

  const start = withoutOuterFences.indexOf("{");
  const end = withoutOuterFences.lastIndexOf("}");
  return start >= 0 && end > start
    ? withoutOuterFences.slice(start, end + 1)
    : withoutOuterFences;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    const extras: string[] = [];
    const detail = error as Error & { status?: number; response?: { text?: () => string } };
    if (typeof detail.status === "number") extras.push(`status=${detail.status}`);
    if (typeof detail.response?.text === "function") {
      try {
        const body = detail.response.text();
        if (body) extras.push(body.slice(0, 1000));
      } catch {
        // Abaikan bila body tidak bisa dibaca.
      }
    }
    return [error.message, ...extras].filter(Boolean).join(" | ");
  }
  return String(error);
}

function isRateLimited(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  const message = errorMessage(error).toLowerCase();
  return status === 429 || message.includes("429") || message.includes("rate limit") || message.includes("quota");
}

function isTimedOut(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name;
  return name === "AbortError" || errorMessage(error).toLowerCase().includes("timeout");
}

async function callGemini(
  category: Subtest,
  count: number,
  startNumber: number,
  subtopics: string[] = [],
  excludePrompts: string[] = [],
): Promise<Question[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY belum diisi");

  const ai = new GoogleGenAI({ apiKey });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: buildPrompt(category, count, startNumber, subtopics, excludePrompts),
      config: {
        responseMimeType: "application/json",
        responseSchema: buildResponseSchema(category),
        temperature: 0.8,
        maxOutputTokens: 16384,
        abortSignal: controller.signal,
      },
    });

    const rawText = response.text;
    if (!rawText) throw new Error("Respons Gemini kosong");

    const cleaned = stripMarkdownFences(rawText);
    const json: unknown = JSON.parse(cleaned);
    const schema = z.object({
      questions: z.array(buildAiQuestionSchema(category)).min(1),
    });
    const parsed = schema.safeParse(json);

    if (!parsed.success) {
      const detail = parsed.error.issues.map((issue) => issue.message).join("; ");
      throw new Error(`Validasi zod gagal: ${detail}`);
    }

    return normalizeAiQuestions(parsed.data.questions, category, startNumber);
  } finally {
    clearTimeout(timer);
  }
}

/** Satu retry hanya untuk kegagalan validasi; 429/timeout/key kosong langsung ke fallback. */
async function generateWithRetry(
  category: Subtest,
  count: number,
  startNumber: number,
  subtopics: string[] = [],
  excludePrompts: string[] = [],
): Promise<{ questions: Question[]; reason: string | null }> {
  try {
    return { questions: await callGemini(category, count, startNumber, subtopics, excludePrompts), reason: null };
  } catch (firstError) {
    const firstMessage = errorMessage(firstError);
    if (isRateLimited(firstError)) {
      console.error(`[generate-soal] ${category} rate limit: ${firstMessage}`);
      return { questions: [], reason: `Gemini rate limit (429): ${firstMessage}` };
    }
    if (isTimedOut(firstError)) {
      console.error(`[generate-soal] ${category} timeout: ${firstMessage}`);
      return { questions: [], reason: `Gemini timeout: ${firstMessage}` };
    }
    if (firstMessage.includes("GEMINI_API_KEY")) {
      return { questions: [], reason: firstMessage };
    }

    try {
      return { questions: await callGemini(category, count, startNumber, subtopics, excludePrompts), reason: null };
    } catch (secondError) {
      const secondMessage = errorMessage(secondError);
      console.error(`[generate-soal] ${category} gagal: ${secondMessage}`);
      if (isRateLimited(secondError)) {
        return { questions: [], reason: `Gemini rate limit (429): ${secondMessage}` };
      }
      if (isTimedOut(secondError)) {
        return { questions: [], reason: `Gemini timeout: ${secondMessage}` };
      }
      return { questions: [], reason: `Gemini gagal (model ${MODEL}): ${secondMessage}` };
    }
  }
}

export async function POST(request: Request) {
  try {
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
    }

    const parsedBody = requestSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Parameter tidak valid. Kirim category, count, dan opsional pin/startNumber." },
        { status: 400 },
      );
    }

    const { category, count, pin } = parsedBody.data;
    const info = SUBTESTS[category];

    const expectedPin = process.env.APP_ACCESS_PIN?.trim();
    if (expectedPin && pin !== expectedPin) {
      return NextResponse.json({ error: "PIN akses tidak valid." }, { status: 401 });
    }

    const startNumber = Math.max(
      info.startNumber,
      Math.min(parsedBody.data.startNumber ?? info.startNumber, info.endNumber - count + 1),
    );
    const subtopics = parsedBody.data.subtopics ?? [];
    const excludePrompts = (parsedBody.data.excludePrompts ?? []).map((s) => s.trim()).filter(Boolean);
    const excludeSet = new Set(excludePrompts.map(normalizeQuestionText));

    const generated = await generateWithRetry(category, count, startNumber, subtopics, excludePrompts);
    const dedupedAi: Question[] = [];
    const seen = new Set<string>(excludeSet);
    for (const q of generated.questions) {
      const key = normalizeQuestionText(q.question);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      dedupedAi.push({ ...q, number: startNumber + dedupedAi.length });
      if (dedupedAi.length >= count) break;
    }

    const aiQuestions = dedupedAi;
    const missing = count - aiQuestions.length;
    const usedIds = new Set<string>();
    const fallbackQuestions = takeFallback({
      bank: createSessionQuestionBank(),
      category,
      startNumber: startNumber + aiQuestions.length,
      count: missing,
      excludePrompts,
      usedIds,
      idPrefix: "fallback",
    });
    const questions = [...aiQuestions, ...fallbackQuestions].map((q, index) => ({
      ...q,
      number: startNumber + index,
    }));
    const isFallback = missing > 0 || questions.length < count;
    const fallbackReason = isFallback
      ? generated.reason ?? "Soal Gemini tidak cukup/duplikat, dilengkapi bank cadangan"
      : null;
    if (fallbackReason) console.error(`[generate-soal] fallback (${category}): ${fallbackReason}`);

    return NextResponse.json({
      questions,
      count: questions.length,
      category,
      startNumber,
      model: MODEL,
      isFallback,
      generatedCount: aiQuestions.length,
      fallbackCount: fallbackQuestions.length,
      reason: fallbackReason,
      fallbackReason,
    });
  } catch (error) {
    // Lapisan terakhir: respons tetap valid, aplikasi tidak crash.
    const reason = errorMessage(error);
    console.error(`[generate-soal] error tak tertangani: ${reason}`);
    return NextResponse.json({
      questions: [],
      count: 0,
      model: MODEL,
      isFallback: true,
      generatedCount: 0,
      fallbackCount: 0,
      reason,
      fallbackReason: reason,
    });
  }
}
