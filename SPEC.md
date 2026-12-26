# Spesifikasi Proyek: Simulasi CAT SKD CPNS (Target BPS)

## 1. Peran & Tujuan
Bertindaklah sebagai Senior Full-Stack Engineer (Next.js + TypeScript + Tailwind CSS).
Bangun aplikasi web **Simulasi CAT SKD CPNS** yang menyerupai sistem CAT BKN asli untuk penggunaan pribadi dan beberapa teman, siap di-deploy ke **Vercel** tanpa database eksternal.

## 2. Tech Stack & Aturan Teknis
- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS
- **Validasi Data:** `zod` (wajib memvalidasi output JSON dari Gemini API)
- **AI Provider:** Google Gemini API (`gemini-2.5-flash` atau model Flash terbaru) via SDK resmi `@google/genai`
- **Penyimpanan State:** `localStorage` browser (tidak menggunakan MySQL/Supabase/database eksternal)
- **Environment Variables (di Vercel / `.env.local`):**
  - `GEMINI_API_KEY` (wajib di sisi server saja, dilarang diekspos ke client)
  - `APP_ACCESS_PIN` (opsional, untuk membatasi siapa yang bisa memicu generate soal via AI)

## 3. Aturan Ujian Asli (SKD CPNS & Target BPS)
- **Total Soal:** 110 soal
  - No. 1–30: **TWK** (Tes Wawasan Kebangsaan)
  - No. 31–65: **TIU** (Tes Intelegensi Umum)
  - No. 66–110: **TKP** (Tes Karakteristik Pribadi)
- **Waktu Ujian:** 100 menit (6.000 detik). Gunakan `endTimestamp` di `localStorage` agar timer tetap akurat meskipun halaman di-refresh. Saat waktu habis (`00:00`), otomatis submit dan arahkan ke `/hasil`.
- **Sistem Penilaian:**
  - **TWK & TIU:** Benar = `5`, Salah / Kosong = `0`.
  - **TKP:** Setiap opsi A–E memiliki bobot nilai `1` sampai `5`, Kosong = `0`.
- **Ambang Batas (Passing Grade) & Target Aman BPS:**
  - Passing Grade: TWK ≥ `65`, TIU ≥ `80`, TKP ≥ `166` (Total minimal `311`, wajib lulus ketiga subtes).
  - Target Aman BPS: Total skor `420–450` (TWK `100–110`, TIU `130–140`, TKP `190–200`).
  - Aturan tie-breaker (seri): TKP lebih tinggi diprioritaskan, lalu TIU, lalu TWK.

## 4. Arsitektur Folder
```text
simulasi-cat-bps/
├── app/
│   ├── api/
│   │   └── generate-soal/route.ts   # Jembatan ke Gemini API + validasi zod + fallback JSON
│   ├── ujian/page.tsx               # Antarmuka CAT BKN (110 soal, timer, navigasi, grid)
│   ├── hasil/page.tsx               # Ringkasan skor, evaluasi kelemahan, trik cepat, cetak PDF
│   ├── layout.tsx
│   ├── page.tsx                     # Landing page + input PIN opsional + progress bar batching
│   └── globals.css                  # Tailwind + @media print (layout A4 1-2 halaman)
├── components/
│   ├── Timer.tsx
│   ├── QuestionGrid.tsx
│   ├── QuestionCard.tsx
│   └── PdfSummary.tsx
├── data/
│   └── fallback-questions.json      # Bank soal cadangan lengkap (TWK, TIU, TKP)
├── lib/
│   ├── scoring.ts                   # Logika perhitungan skor & status BPS
│   └── storage.ts                   # Helper aman baca/tulis localStorage
├── types/
│   └── cat.ts                       # Interface Question, Option, ExamSession, Subtest
├── .env.example
└── .env.local                       # Jangan di-commit ke GitHub
```

## 5. Strategi Generate 110 Soal (Anti-Timeout & Anti-Rate Limit)
Jangan meminta 110 soal dalam 1 request API. Gunakan mekanisme **Batch Request Berurutan** dari client ke `/api/generate-soal`:
- **TWK (30 soal):** 2 batch × 15 soal
- **TIU (35 soal):** 3 batch (12 + 12 + 11 soal)
- **TKP (45 soal):** 3 batch × 15 soal
- Total: **8 request kecil**. Tampilkan progress bar yang jelas di layar (misal: *"Menyiapkan soal 15 / 110..."*).

**Aturan Fallback Otomatis:**
- Jika `GEMINI_API_KEY` belum diisi, terjadi timeout, error `429` (rate limit), atau validasi `zod` gagal setelah 1x retry:
  - Server otomatis mengambil soal dari `data/fallback-questions.json` untuk melengkapi jumlah yang diminta.
  - Kirim penanda `isFallback: true` di response JSON agar UI bisa menampilkan badge tipis *"Mode Cadangan — sebagian soal diambil dari bank soal"*.
  - Aplikasi **tidak boleh crash** dalam kondisi apa pun.

## 6. Spesifikasi Halaman Hasil & Cetak PDF (`@media print`)
- **Tidak perlu mencetak seluruh 110 soal** agar PDF tetap ringkas dan padat (**1–2 halaman A4**).
- Isi wajib pada halaman `/hasil` dan `PdfSummary.tsx`:
  1. **Ringkasan Skor Resmi:** Kartu skor TWK, TIU, TKP, Total Skor, status Lulus/Tidak Passing Grade, dan jarak menuju Target Aman BPS (420–450).
  2. **Analisis Kelemahan per Topik:** Rekap topik yang akurasinya paling rendah (misal: Silogisme, Perbandingan Pekerja, UUD 1945, dll.).
  3. **Cara Pengerjaan Lebih Mudah / Trik Cepat:** Berikan rumus singkat atau pola pikir praktis khusus untuk topik-topik yang masih lemah.
  4. **Tombol "Download Ringkasan PDF":** Memanggil `window.print()` dengan aturan CSS `@media print` yang menyembunyikan tombol navigasi web, memakai ukuran kertas A4, dan menambahkan `break-inside: avoid` pada kartu/tabel agar tidak terpotong di tengah halaman.

## 7. Urutan Eksekusi di OpenCode
Kerjakan proyek ini secara berurutan dan jalankan pengecekan di setiap tahap:

- **Tahap 1:** Inisialisasi tipe data (`types/cat.ts`), logika penilaian (`lib/scoring.ts`), helper storage (`lib/storage.ts`), dan contoh awal `data/fallback-questions.json` (minimal 30 soal variatif TWK/TIU/TKP lengkap dengan `topic`, `explanation`, dan `quickTrick`).
- **Tahap 2:** Install `@google/genai` dan `zod`. Buat API Route `app/api/generate-soal/route.ts` yang mendukung parameter `{ category, count, pin }`, memanggil Gemini API dengan JSON schema terstruktur, validasi `zod`, dan fallback otomatis. Buat juga `.env.example`.
- **Tahap 3:** Buat halaman `/` (landing page + pilihan mulai dengan AI atau langsung pakai Bank Soal Cadangan + progress bar 8 batch) dan halaman `/ujian` dengan antarmuka mirip CAT BKN (`Timer.tsx`, `QuestionGrid.tsx`, `QuestionCard.tsx`).
- **Tahap 4:** Buat halaman `/hasil` beserta komponen `PdfSummary.tsx` dan styling `@media print` di `app/globals.css`. Terakhir jalankan `npm run build` untuk memastikan siap deploy ke Vercel.

## 8. Prompt Cepat Per Tahap (Copy-Paste ke OpenCode)
- **Tahap 1:** `Baca @SPEC.md lalu kerjakan Tahap 1 saja: buat types/cat.ts, lib/scoring.ts, lib/storage.ts, dan data/fallback-questions.json (minimal 30 soal variatif TWK, TIU, TKP lengkap dengan topic, explanation, dan quickTrick). Setelah selesai, jalankan pengecekan TypeScript.`
- **Tahap 2:** `Install @google/genai dan zod, lalu kerjakan Tahap 2 sesuai @SPEC.md: buat app/api/generate-soal/route.ts lengkap dengan validasi zod, pengecekan APP_ACCESS_PIN opsional, dan fallback otomatis ke fallback-questions.json. Buat juga .env.example.`
- **Tahap 3:** `Kerjakan Tahap 3 sesuai @SPEC.md: buat app/page.tsx, components/Timer.tsx, components/QuestionGrid.tsx, components/QuestionCard.tsx, dan app/ujian/page.tsx.`
- **Tahap 4:** `Kerjakan Tahap 4 sesuai @SPEC.md: buat components/PdfSummary.tsx, app/hasil/page.tsx, dan tambahkan aturan @media print (A4, break-inside: avoid) di app/globals.css. Terakhir jalankan npm run build.`