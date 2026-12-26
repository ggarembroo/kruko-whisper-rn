# Upgrading notes: upstream `whisper.rn` 0.7.4 vs 0.8.x

Status checked on **2026-12-26** via the GitHub API and the npm registry.

| | upstream `whisper.rn` | `kruko-whisper-rn` |
|---|---|---|
| Base | `v0.7.4` (`4d750cb`) | `v0.7.4` + JS-only patch |
| npm `latest` | `0.7.4` | `1.0.0` |
| npm `rc` | `0.8.0-rc.4` (`6d8a094`, 2026-12-01) | — |
| Recent tags | `v0.7.4`, `v0.8.0-rc.0` … `v0.8.0-rc.4` | `v1.0.0` (`34bf914`, 2026-09-21) |

Upstream `main` is 23 commits ahead of the `v0.8.0-rc.2` point; the latest
release is the release candidate `0.8.0-rc.4`. There is no stable `0.8.0` on
npm yet — `npm install whisper.rn` still resolves to `0.7.4`.

## Why the fork stays on 0.7.4

- **0.8.0 is still an RC.** Upstream's npm `latest` dist-tag is `0.7.4`;
  `0.8.0-rc.4` lives under the `rc` tag.
- **0.8.x is not a JS-only update.** Between `rc.2` and `rc.4` upstream:
  - moved whisper.cpp vendoring to `vendor/whisper.cpp` + `scripts/patches`
    with a sync script (`yarn sync:vendor`, later npm), replaced the old
    `cpp/` layout, and added `cmake/` + `install/` (prebuilt native artifacts
    are downloaded in `postinstall`);
  - synced whisper.cpp from `1.9.4` (`rc.2`) to `1.9.6` (`rc.4`, commit
    `9f255e3`); the fork ships `1.9.3` from `v0.7.4`;
  - switched VAD to `vad.cpp` stateful streaming detection (#345, rc.3);
  - added decoding controls (#353), token-level results / DTW timestamps /
    decode-quality signals (#354), `cpu_mask`/`cpu_strict` (#351),
    `audioCtx` (#350), and a breaking `realtime-transcription` segmentation
    change (#355);
  - switched the package manager from yarn to npm (#346, rc.3) and changed
    artifact packaging (`bin/`, `install/native-artifacts.json`, Hexagon v85
    library, #358).
  All of that changes native binaries and the install flow, so an upgrade needs
  a native rebuild and on-device validation, not just a JS rebase.
- **The fork's input-contract fix already landed upstream** — see the next
  section.

## What upstream 0.8.0-rc.4 already contains from this fork

The fork's patch was submitted upstream as
[`mybigday/whisper.rn#344`](https://github.com/mybigday/whisper.rn/pull/344)
("feat(whisper): accept typed array PCM in transcribeData"), opened
2026-10-26 from the `ggarembroo/whisper.rn` branch `feat/pcm-input-hardening`
and **merged on 2026-11-30** as commit `b91287f`. It first shipped in
`0.8.0-rc.4` (`6d8a094`, 2026-12-01).

Upstream `0.8.0-rc.4` therefore has:

- `src/utils/pcm.ts` with `floatToPcm16` and `toPcm16ArrayBuffer`;
- `WhisperContext.transcribeData(data)` accepting
  `string | ArrayBuffer | Uint8Array | Int16Array | Float32Array`;
- corrected JSDoc for `transcribeData`;
- upstream tests `src/utils/__tests__/pcm.test.ts` and
  `src/__tests__/transcribeData.test.ts`.

### What is still fork-only

| Aspect | `kruko-whisper-rn@1.0.0` (base 0.7.4) | upstream `0.8.0-rc.4` |
|---|---|---|
| Accepted `transcribeData` input | `string`, `ArrayBuffer`, `Int16Array`, `Float32Array` | same **+ `Uint8Array`** |
| Float32 → PCM16 scaling | negatives `× 0x8000` (`-1 → -32768`), positives `× 0x7fff` | `round(clamp(-1..1) × 0x7fff)` (`-1 → -32767`) |
| Typed-array detection | `instanceof` | realm-safe `Object.prototype.toString` tag |
| Odd byte length | throws an explanatory `Error` | passed through; native reads whole samples only |
| Silence gate | opt-in `silenceThreshold` → `{ skipped: 'silence', result: '' }` | none — uses `noSpeechProb` / `avgLogprob` decode signals (#354) and VAD |
| Native base | `v0.7.4` layout (`cpp/`, prebuilt `ios/rnwhisper.xcframework`, `jniLibs`) | vendored whisper.cpp `1.9.6`, `vendor/`, `cmake/`, `install/`, `postinstall` artifact download |
| Package manager | npm (`package-lock.json`) | npm (switched from yarn in #346) |

`pcmPeak`, `TranscribeDataOptions.silenceThreshold`,
`TranscribeDataResult.skipped` and the eager odd-length rejection exist only
in this fork.

## Recommended upgrade plan to 0.8.x

Do this only after at least one `0.8.0` release is on a tag you are
comfortable shipping (today: `0.8.0-rc.4`), or earlier on a throwaway branch
to measure the native impact.

1. **Decide whether the fork still needs to exist.** If your app can use
   upstream `noSpeechProb` / `avgLogprob` (#354) or VAD instead of
   `silenceThreshold`, depend on upstream `whisper.rn@0.8.x` directly and
   retire this fork (keep `1.0.x` on npm for old apps).
2. **Start from upstream, not from this history.** Branch from upstream
   `v0.8.0-rc.4` (or the final `0.8.0`) in a clean checkout; do not merge or
   rebase the single 0.7.4 fork commit across the native/vendor layout change.
3. **Re-apply only the fork-only delta** on top of upstream:
   - reuse upstream `toPcm16ArrayBuffer` / `floatToPcm16` instead of the
     fork's copy (it already accepts `Uint8Array`, handles cross-realm values
     and matches upstream's conversion);
   - add a `pcmPeak` helper (the fork's 8-line loop over `Int16Array` works
     unchanged) and keep the gate in `WhisperContext.transcribeData`:
     compute `audioData` first, then return the `skipped: 'silence'` result
     before calling `runTranscription`; keep `silenceThreshold` destructured
     out of the options forwarded to native;
   - port the fork's tests (`src/utils/__tests__/pcm.test.ts`,
     `src/__tests__/transcribeData.test.ts`) and adapt expected numbers to
     upstream's `-32767` scaling and its odd-length behaviour.
4. **Rebuild and validate natively.** Run `npm ci`, `npm run typecheck`,
   `npm test`, `npm run lint`, `npm run build`, then build the example app on
   Android and iOS and smoke-test transcription on a device. Note upstream's
   `postinstall` downloads native artifacts (or builds from `vendor/`).
5. **Version and publish as a new major** (e.g. `2.0.0`): native baseline,
   peer/native behaviour and VAD APIs changed. Do not reuse `1.0.x`.
6. Update `README.md`, this file and `CHANGELOG.md` with the new base commit.

## Caller-visible differences to keep in mind today

- `-1.0` maps to `-32768` here and `-32767` upstream; `+1.0` maps to `32767`
  in both. The difference is one LSB.
- Passing `float32.buffer` (odd/even length varies) instead of the
  `Float32Array` is rejected only when the byte length is odd; even-length
  float buffers are still reinterpreted as int16, exactly like upstream 0.7.4.
- A gated result resolves with `language: ''` and `skipped: 'silence'`; the
  returned `stop()` is a no-op.
- `silenceThreshold: 0` never skips, and omitting the option keeps the
  upstream 0.7.4 behaviour.

## How the 1.0.0 diff was verified

- Fork commit `34bf914` compared against upstream tag `v0.7.4` (`4d750cb`):
  - `src/index.ts`: +61 / −7 (import of `pcm`, new option/result types,
    `transcribeData` signature + JSDoc + conversion/gate, one `detectSpeechData`
    JSDoc line);
  - `src/utils/pcm.ts`: new file, 87 lines;
  - `src/realtime-transcription/*`, `src/utils/{common,WavFileReader,WavFileWriter}.ts`,
    `src/{jsi,NativeRNWhisper,jest-mock}.ts`, `src/version.json` and
    `whisper-rn.podspec`: identical content hashes to upstream `v0.7.4`;
  - `android/`, `ios/`, `cpp/`: 0.7.4 layout (version.json `1.9.3`).
- Upstream PR #344: `merged: true`, merged at `2026-11-30T11:31:07Z`,
  merge commit `b91287f`, files changed: `README.md`, `src/index.ts`,
  `src/utils/pcm.ts`, `src/utils/__tests__/pcm.test.ts`,
  `src/__tests__/transcribeData.test.ts`.
- npm registry: `whisper.rn` dist-tags `latest=0.7.4`, `rc=0.8.0-rc.4`;
  `kruko-whisper-rn` versions `['1.0.0']` (published 2026-09-21).
