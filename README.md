# Study OS

A single-user study system + accountability log, built as a static web app you can host free.
No backend, no accounts, no API keys. Everything lives in your browser.

Built with **Vite + React + TypeScript + Tailwind CSS**, and designed desktop-first (generous
layout, keyboard-friendly), with touch-friendly note-upload and quick-review screens for the iPad.
Includes a full light/dark theme — toggle in the top bar, remembered across visits.

---

## What it does

**The study engine (the point of the app).** It reconstructs *your* lecture — as taught, in your
course's notation and scope, from *your* notes — instead of falling back to generic outside sources.

- **Course profiles** — name/code, lecturer, period, textbooks, full syllabus topic list, notation
  conventions, assessment structure, and "what's examinable". Every generated prompt embeds this,
  which is what keeps output faithful to the course.
- **Session entries** — one per lecture/tutorial/self-study: date, type, number, topic, typed notes
  and/or iPad photos/PDFs, "what the lecturer emphasised", "what I didn't understand", a 1–5
  confidence rating, and an auto-linked previous session.
- **"Build lesson"** — one click generates the lesson via a server-side DeepSeek call (your key stays
  on the server), or copies a fully-assembled prompt to your clipboard as an offline fallback. Either
  way the app parses the returned JSON into 8 structured sections (prerequisites, core concepts, worked
  examples, common mistakes, gaps in notes, retrieval questions, practice problems, connection) and
  files the questions into a per-course/session question bank. Parsing is tolerant: it strips
  ` ```json ` fences, trims surrounding prose, and finds the first balanced JSON object as a fallback —
  and if it still can't parse, it stores the raw text and tells you it fell back.
- **Other prompt buttons** — "I'm stuck" (targeted help with full course context), "Quiz me" (a quiz
  across a chosen course + session range), "Exam prep" (a revision plan weighted by your confidence
  ratings and the assessment structure).
- **Spaced review** — completed lessons enter a 1 / 3 / 7 / 21 / 60-day schedule. The Today screen
  tells you what's due; reviewing means answering the retrieval questions and re-rating confidence,
  with a low rating pulling it back sooner.
- **Course view** — sessions in order with confidence, a syllabus-coverage visual, search/filter, a
  stats strip (sessions, average confidence, coverage, due), a collapsible "Course details" panel to
  review everything you set, and a **Course AI** assistant (study guide, weak-spot analysis, exam
  prep, quizzes, and free-form questions) whose answers you can save as persistent course notes.

**The accountability log (secondary, kept small and fast).** Built around *returns*, not hours:

- Under-30-second daily log, one screen, no scrolling.
- Explicit floor: a **bad day = 1 focus block**, a **terrible day = 10 minutes at the desk** — both
  keep the streak. It only breaks on a true zero. No scolding language, no red "FAILED" states.
- Headline metrics are **blocks this week** and **current streak**; hours is small and secondary.
- Exactly three trends, drawn inline with SVG (no CDN, fully offline): blocks per day, wake-time
  consistency, nicotine mg over time.

---

## Getting started

Prerequisites: Node 18+ (built and tested on Node 26) and npm.

```bash
cd study-os
npm install
npm run dev        # local dev server with hot reload
```

Open the URL Vite prints (usually http://localhost:5173). The first time you open it you'll set a
master password; after that you'll enter it to unlock (see "Access gate" below).

### Production build

```bash
npm run build      # type-checks, then builds to ./dist
npm run preview    # serve the production build locally to check it
```

`npm run build` runs `tsc --noEmit` first, so it will fail loudly on type errors.

---

## Deploying free

The build output in `dist/` is fully static. `vite.config.ts` sets `base: './'` so the same build
works at a domain root **or** a GitHub Pages sub-path.

**Netlify**
1. Push the repo to GitHub/GitLab.
2. In Netlify: "Add new site → Import an existing project".
3. Build command: `npm run build` · Publish directory: `dist`.
4. Add the DeepSeek env vars (see "Server-side AI setup" below) — `netlify.toml` already points
   Netlify at the `netlify/functions` directory.

**Vercel**
1. Import the repo.
2. Framework preset: Vite (auto-detected). Build command `npm run build`, output `dist`.

**GitHub Pages**
1. Push the repo to GitHub.
2. In **Settings → Pages → Build and deployment → Source = GitHub Actions**, or use any static
   deploy Action with `npm run build` and publish `dist/`.
3. Because `base: './'` is set, it works under `https://<user>.github.io/<repo>/` with no config
   change.

One note: the app uses the Web Crypto API for password hashing, which requires a secure context
(`https://` or `localhost`). All three hosts serve over HTTPS, so this is a non-issue in production.
A non-secure fallback hash is included anyway.

---

## Photo storage ceiling (IndexedDB, honest answer)

Photos/PDFs are stored in **IndexedDB**, never `localStorage` (localStorage would overflow within
weeks with images). IndexedDB quota is per-origin and browser-dependent, so treat these as
approximations:

| Browser | Rough ceiling | Notes |
| --- | --- | --- |
| Chrome / Edge (desktop) | Very large — typically up to ~60% of free disk, often tens of GB | Your laptop's daily driver; effectively "won't be the bottleneck". |
| Firefox (desktop) | Large (multiple GB) | Fine. |
| Safari (macOS / iOS) | **Smaller — historically ~1 GB, and iOS may evict data after ~7 days of inactivity** | The real risk if you switch to Safari/iPad for the app. |

Practical guidance:

- **Export weekly.** The Settings screen shows your last-export date and flags it when stale. Keep
  the JSON file in iCloud/Drive. The export is one JSON file that includes the images (base64).
- The app shows live storage usage and warns at >80%.
- If you're on Safari, or if you start uploading many high-res photos, export more often — that's the
  whole safety net.

---

## Architecture

Everything is split into small, single-purpose modules so a real backend can be dropped in later.

```
src/
  types.ts               # the data model (courses, sessions, lessons, daily logs, export bundle)
  storage/
    db.ts                # thin IndexedDB promise wrapper (the only file touching indexedDB)
    store.ts             # THE storage gateway — all get/set/list/delete, export/import, quota
  ai/
    gateway.ts           # THE AI gateway — prompt assembly + result parsing + question extraction
    client.ts            # browser caller for the server-side AI (no key held client-side)
    images.ts            # downscale/prepare note photos for the server call
    schema.ts            # the lesson JSON contract + tolerant normaliser
  auth/password.ts       # hash/verify for the cosmetic master password
  context/AppContext.tsx # in-memory app data + optimistic write-through actions
  context/nav.tsx        # tiny typed view router (no URL dependency)
  lib/                   # dates, streak, spaced review, syllabus matching, formatting, clipboard
  components/            # screens + reusable UI
netlify/functions/ai.ts  # Netlify Function that proxies to DeepSeek (the only place the key lives)
```

Two design decisions worth calling out:

- **Storage is isolated behind `src/storage/store.ts`.** The UI never touches IndexedDB directly; it
  calls `store.*` (or the app context that wraps it). Swap `store.ts` for `fetch()` calls and the UI
  doesn't change.
- **AI is isolated behind `src/ai/gateway.ts`** (plus `src/ai/client.ts`). Prompt assembly and result
  parsing live in `gateway.ts`; the actual model call lives in `client.ts` (browser → Netlify Function
  → DeepSeek). The clipboard bridge and the server call share the same parsed output, so swapping the
  transport never touches the UI.

### AI: server call + clipboard fallback (why the key never ships)

The hard rule stands: **the API key never goes in the client.** There are two paths behind one
"Generate" surface:

1. **Server path (default when deployed).** "Generate with DeepSeek" calls a Netlify Function
   (`netlify/functions/ai.ts`) that holds `DEEPSEEK_API_KEY` in Netlify environment variables. It
   calls DeepSeek and returns the text; the app parses it exactly like a paste-back. Note photos are
   downscaled and sent too, when your model supports vision.
2. **Clipboard fallback (always available).** "Copy prompt" assembles the exact prompt (course
   profile + session + notes + your "didn't understand" + the JSON schema), you paste it into
   DeepSeek, then paste the reply back and the app parses it.

If DeepSeek can't read images (or the function isn't deployed), the app never blocks — it falls back
to text + the clipboard path, and for photo-only sessions offers an OCR hint (iPad Live Text, or
GoodNotes/Notability "convert handwriting to text").

### Server-side AI setup (Netlify Functions)

1. Get a DeepSeek API key.
2. In Netlify: **Site configuration → Environment variables**, add:
   - `DEEPSEEK_API_KEY` — your key (required)
   - `DEEPSEEK_MODEL` — model id. Defaults to `deepseek-chat`, DeepSeek's stable alias for the
     current non-reasoning chat model (best for fast, clean-JSON lessons). If your account uses a
     specific "V4 Pro" id, set this to that exact string — check the
     [DeepSeek API docs](https://api-docs.deepseek.com/) for the current model ids.
   - `DEEPSEEK_BASE_URL` — optional, defaults to `https://api.deepseek.com`.
3. Redeploy.

Local testing with the function:

```bash
npm i -g netlify-cli
netlify dev      # serves the app AND the function together
```

Put `DEEPSEEK_API_KEY` in a local `.env` (copy `.env.example`) for `netlify dev`. Plain `npm run dev`
also works — the "Generate" button just reports the function as unavailable and you use Copy prompt.

Notes:

- **Model choice:** use a non-reasoning chat model for "Build lesson" (it needs clean JSON, and
  reasoning models are slower). `deepseek-chat` is the right default.
- **Timeout:** the function streams DeepSeek's reply back as it arrives, so a slow generation isn't
  cut off by Netlify's serverless-function time limit. No special timeout config is needed.
- **Images & PDFs:** photos are downscaled and PDFs are rendered page-by-page to JPEG (first 8 pages)
  before sending, so handwritten iPad notes exported as PDF work too. If your model rejects image
  input, the app falls back to the clipboard path — the same guarantee as before.

### Access gate (be honest about it)

One master password on load, hash stored locally, unlocks for the session, with a "Lock" button in
the sidebar. This is **client-side and cosmetic** — it stops casual snooping, not a determined
attacker with your device. The lock screen says so. It's built as requested and not oversold.

---

## Known stubs, heuristics, and honest limitations

- **Syllabus → session coverage is heuristic.** A syllabus line counts as "covered" when the majority
  of its significant words appear in a session's topic/notes/emphasis (or the line matches verbatim).
  It's a visual aid to spot bare topics, not a grader. False positives/negatives are possible,
  especially with notation-heavy topic names.
- **JSON parsing is tolerant but not magic.** It handles ` ```json ` fences, surrounding prose, and
  the first balanced `{...}`. If DeepSeek returns something the parser can't recover, the app stores
  the raw text, marks the lesson as "raw", and tells you — it never silently loses your reply.
- **Server AI needs the function + key.** The client never holds the key. Until you add
  `DEEPSEEK_API_KEY` in Netlify and deploy, "Generate" reports the function as unavailable and the
  app uses the clipboard path.
- **No real OCR in-app.** Reading handwriting is delegated to the iPad's built-in OCR (Live Text) or
  GoodNotes/Notability, then pasted in. This is intentional — the spec says never to hard-assume
  image reading works.
- **The password gate is cosmetic.** As above.
- **Single device by design.** There's no sync; export/import is the migration path between devices.

### Explicit non-goals (kept out on purpose)

No pomodoro timer/stopwatch, no notifications, no gamification beyond the streak, no accounts, no
sharing, no backend. Nothing beyond the spec was added.
