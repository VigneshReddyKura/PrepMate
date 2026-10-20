# Communication assessment verification — 20 October 2026

Status: full communication practice flow implemented locally. Migration 004 was applied to the configured live Supabase project after the user's explicit approval. No remote code push or deployment was performed.

## User flow

Choose a curated everyday/interview topic, Surprise me, or enter a custom topic. Choose 60/90/120 seconds and optional 15-second preparation. Record, replay, and press Assess my answer. Existing WebM, MP4/M4A, Ogg and WAV recordings can also be uploaded, including another take of the same topic. The browser retains the audio if assessment fails.

Results include an explained score out of 100, strengths, a specific next practice focus, category explanations with actual transcript excerpts, approximate timestamps, a transcript, and recording measurements. Saved attempts reopen without retaining audio. The same-topic retry preserves duration and preparation time and shows before/after scores, category changes, and the previous focus. History shows the latest 20 attempts with their actual database timestamps, scores or failure state.

## Scoring and evidence

Rubric `communication-v1`:

| Area | Maximum | Basis |
|---|---:|---|
| Relevance | 25 | AI rubric evaluation of whether the response addresses the topic |
| Structure | 25 | Main point, progression and ending |
| Clarity | 25 | Understandable, concise explanation |
| Supporting examples | 15 | Concrete examples or reasoning supporting the point |
| Pace and pauses | 10 | Explicit backend rules using measured duration, transcript word count and quiet audio intervals |

The backend sums all category points. It rejects string/boolean/out-of-range scores, unsupported languages, unclear/non-speech recordings, insufficient speech, and invalid model output. It does not infer confidence, emotion, intelligence, employability, or accent quality. It does not deduct points simply for ending before the target duration. Accepted audio must be 8–130 seconds and contain at least 15 understandable English words, otherwise no score is produced.

Every content category must cite a contiguous word span in the transcript. The backend resolves punctuation/case differences and incorrect segment numbers by locating that same word span, then slices the displayed quotation directly from the transcript. Added words, invented examples and paraphrases fail validation. Transcription itself can contain recognition errors, so the UI invites replay and describes timestamps as approximate.

Delivery is an intentionally narrow coaching estimate. Pace contributes six points, with full points at 110–180 words/minute and lower bands shown in the UI. Quiet intervals of at least 1.5 seconds contribute four points according to their share of the recording; leading/trailing silence is excluded from pause detection. RMS thresholds are approximate and noise-sensitive. Transcribed fillers are shown but do not reduce the score. Pronunciation and personal confidence are not assessed.

## Audio and persistence

- Authenticated multipart upload, maximum 10 MB. Container signatures are sniffed rather than trusting filename/MIME alone. FFmpeg is forced to the identified demuxer, network protocols are excluded, decoder execution has a timeout, and decoded output/duration are bounded. Audio is normalised to 16 kHz mono WAV before the provider call.
- Temporary input is removed before model calls. The application saves topic, settings, transcript, assessment and an audio hash for duplicate detection; it does not save recordings or create Storage buckets. The UI states that audio is sent to PrepMate and its AI provider when Assess is pressed. This describes application retention, not a promise about the provider's independent retention policies.
- Native structured JSON plus local Pydantic validation. The live model was `gemini-3.5-flash-lite`, with temperature zero; `COMMUNICATION_MODEL` can override it. Up to two retries handle transient 500/503 errors. Exhausted provider/validation failures produce a failed attempt with no assessment and a safe message, without logging recordings/transcripts/provider payloads.
- Duplicate POSTs use the same UUID and audio hash and return the saved result. A changed payload with the same ID is rejected. A partial unique index allows only one processing attempt per account; a bounded semaphore permits two processing jobs per server process. Requests are synchronous; no audio queue is retained across server restarts. Interrupted processing rows become failed after five minutes, allowing a new submission.
- All API reads/updates explicitly filter by owner because the backend key bypasses RLS. Database clients can read only their own attempts and cannot insert/update/delete scores. Previous-attempt ownership/topic/settings/rubric are checked before comparison. Auth user deletion cascades into attempt history.

## Completed verification

- **46 backend tests passed**, including real FFmpeg decoding of WAV, WebM/Opus, Ogg and fragmented MP4; silence/corrupt/short/oversize rejection; pause measurement; fabricated citations and invalid scores; owner-scoped reads; duplicate submissions; concurrent-attempt rejection; safe failure states; and stale-attempt recovery.
- **29 frontend tests passed**, including all prior session/date/recorder lifecycle checks plus assessment form construction, same-ID polling, failed results and abort handling. Lint and production build passed.
- **7 live provider checks passed** with locally synthesised English speech. The vague answer scored 84, the more detailed version 100, the unrelated answer 47, and a repeat of the first audio scored 79. Relevant speech received more relevance points than off-topic speech; the detailed version scored higher; repeat variation was five points. [Provider report](communication-provider-2026-10-20.json).
- **15 live API/database checks passed** with two disposable accounts: first assessment, duplicate idempotency, linked retry comparison, reopened feedback, API and direct-database isolation, non-speech receiving no score, own database reads, and rejection of client inserts/updates/deletes. API scores were 79 and 100 in that separate run. Both accounts and their attempts were removed; account deletion cleanup passed. [API report](communication-api-2026-10-20.json).
- A separate SQL metadata query confirmed RLS enabled, authenticated SELECT only, the ownership policy, account-deletion cascade, and zero remaining communication-test identities. [Database metadata](communication-database-2026-10-20.json).
- Real application browser verification reopened the saved score, all category explanations, transcript, no-score failure state and before/after comparison. Narrow-screen comparison at 390×844 had no horizontal overflow; header/cell spacing was corrected and rechecked. The original supplied app account was restored after signing out the temporary account.
- The separate development fixture replays recorded provider test outputs, with a visible synthetic-test banner. It tested upload/playback, an unknown-outcome connection failure, same-ID recovery, and complete feedback rendering without submitting human audio. Fixtures are excluded from the production bundle.

## Defects resolved during verification

- The provider rejected the large segment-array bound in the initial constrained-output request. The new wrapper sends native JSON Schema without that decoder bound while retaining the strict 100-segment limit locally.
- The model occasionally changed punctuation or segment numbers in quotations. Citation anchoring now restores actual transcript spans while rejecting invented/paraphrased evidence.
- A real transient provider overload was observed; bounded retries now handle 500/503 responses, with safe failure results if the provider remains unavailable.
- The initial Windows sandbox run could not write temporary decoder files. The decoder tests passed with normal subprocess/temp access. An incorrect test word-count expectation was corrected from 25 to the fixture's actual 23 words.
- Automatic approval review initially blocked the live migration. The user then explicitly approved migration 004 and its storage/access scope; it was applied successfully afterward.

## Limits and remaining device checks

These tests establish that the implemented flow works for the tested examples and that saved data is isolated. They do not establish perfect transcription, universally accurate coaching or a psychometrically validated communication score. Synthetic speech tests cover only a small English sample; human recordings across accents, noise levels, microphones and mobile Safari still need device testing. Browser timers may be delayed in suspended/background tabs. Provider availability, network latency and transcription errors can affect an attempt. Low-quality recordings and failed assessments receive no score; the recording remains available in its tab for retry.

## Reproduce

From `backend`, after installing requirements and applying migration 004:

```powershell
.\venv\Scripts\python.exe -m unittest discover -s tests -v
.\tests\create_communication_audio.ps1
.\venv\Scripts\python.exe -u tests/live_communication_provider.py --run
.\venv\Scripts\python.exe -u tests/live_communication_api.py --run
```

The two live checks are opt-in, use synthetic speech and consume provider quota. The API check creates/deletes only its own temporary identities. If using `--keep-browser-account` for UI verification, finish with `--cleanup`; its ignored credential ledger is removed after cleanup. Do not run a second retained-account check until the first is cleaned up.

From `frontend`, run `npm test`, `npm run lint`, and `npm run build`. The development-only `/tests/communication-browser.html` uses generated audio and replayed feedback fixtures. It is not the live assessment API.

Implementation references: [Gemini audio input](https://ai.google.dev/gemini-api/docs/generate-content/audio), [imageio-ffmpeg binary packaging](https://github.com/imageio/imageio-ffmpeg).
