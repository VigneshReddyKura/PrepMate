# Communication practice — recording milestone

Historical recording-only checkpoint. The complete assessment/history/retry flow was subsequently implemented and verified: [current feature report](communication-verification-2026-10-20.md).

The first milestone adds the protected `/communication` page, a sidebar link, and a dashboard toolkit card. It covers topic selection, recording, and playback. There are no backend or database changes, no provider calls, and no audio uploads.

## Behavior

- Everyday ideas and interview practice each have six curated prompts. Surprise me chooses a topic in the current category without immediately repeating the selected prompt. Users can also enter a topic of up to 500 characters; blank topics cannot start an attempt.
- Speaking time is 60, 90, or 120 seconds. Optional preparation lasts 15 seconds, with the microphone off. The browser requests audio permission after preparation, or immediately when preparation is disabled.
- Recording begins after permission is granted. The countdown uses a monotonic deadline rather than counting interval ticks. Users can stop early, discard, or let it stop automatically. Browser scheduling can delay callbacks in suspended/background tabs; this is a practice timer, not a strict server-enforced recording quota.
- Playback uses the actual encoded audio and the browser's native controls. Download uses the recorded MIME type, with MP4/M4A, WebM and Ogg handling. The recorder negotiates formats supported by the browser and otherwise tries its default encoder.
- Retry preserves the topic and settings. Choosing another topic discards the previous recording. Object URLs, media tracks, listeners and timers are released on reset, retry, device failure, and component unmount. Late permission responses cannot revive a cancelled recording or overwrite a newer attempt.
- Recordings are temporary browser memory. Leaving/reloading the page discards them; downloading is the way to keep a copy in this milestone. No transcripts, AI scores, or fake feedback are displayed.

## Verification

- All 25 frontend tests passed: 15 new recorder/topic cases and 10 existing session/timestamp cases.
- Lint and production build passed. No new package dependencies were introduced.
- The development-only fixture at `/tests/communication-browser.html` uses a generated audio tone and the browser's real MediaRecorder/Blob/player. It does not request a person's microphone, is not a production route, and is excluded from the production build. It includes controls for synthetic permission denial and unmounting the practice component to inspect cleanup.
- Chromium browser verification passed with real browser encoding and generated audio: automatic stop after a full 60-second recording, 15-second preparation before stream acquisition, early stop, native playback (readyState 4, playback time advancing, no media error), download to a WebM file, retry with the same topic, preparation cancellation, simulated permission denial followed by recovery, and unmount cleanup. Live synthetic stream counts returned to zero on stop/unmount.
- The normal protected page opened using the browser's existing app session. Custom-topic validation disabled Start when blank, and category/duration selection worked. Narrow-screen inspection at 390×844 showed no horizontal overflow. The selected prompt is repeated as wrapped text on small screens so native dropdown truncation does not hide the full topic. Temporary viewport overrides were reset.
- Browser tests used a generated tone, not a live microphone or human speech. Physical microphone input, hardware disconnection, and mobile Safari have not been verified on actual devices. Cancellation races, disconnected tracks, empty output and codec startup failures are covered by the automated recorder tests. No claim is made about speech quality or scoring in this milestone.

Run from `frontend`:

```powershell
npm test
npm run lint
npm run build
npm run dev -- --host 127.0.0.1 --port 5173
```

Open the normal page after sign-in to use a real microphone. For safe encoder/lifecycle checks without microphone access, open `http://127.0.0.1:5173/tests/communication-browser.html`. The fixture banner identifies synthetic audio and displays the number of live test streams. Test it with an active foreground tab; do not edit source files during recording, since Vite hot reload can intentionally restart component effects.

## Next milestone

Add authenticated audio submission, validated transcription, and evidence-based content feedback. Verify provider/model behavior with synthetic speech before handling user recordings. Add delivery scoring only once audio measurements are implemented; then compute the rubric total on the backend and save attempts with ownership policies and deletion cascades.
