# kruko-whisper-rn

[![CI](https://github.com/ggarembroo/kruko-whisper-rn/actions/workflows/ci.yml/badge.svg)](https://github.com/ggarembroo/kruko-whisper-rn/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/kruko-whisper-rn.svg)](https://www.npmjs.com/package/kruko-whisper-rn)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

A hardened fork of [`whisper.rn`](https://github.com/mybigday/whisper.rn) — the React Native binding of
`whisper.cpp` — maintained by **Kruko AI** for the Kruko AI mobile engine.

`whisper.rn` is MIT-licensed work by [Jhen-Jie Hong](https://github.com/mybigday). This fork keeps that
licence and that attribution; see [License](#license). Version `1.0.0` is based on upstream **`v0.7.4`**
(`4d750cb`). Upstream status and the upgrade path are in [`UPGRADING.md`](./UPGRADING.md); the full
change history is in [`CHANGELOG.md`](./CHANGELOG.md).

---

## Why this fork exists

`whisper.rn` requires **mono, 16 kHz, signed 16-bit PCM**. The native side reads the input buffer as
`int16` and divides by 32767. There is no float32 decoder on the JSI path.

That contract was easy to violate in a way that is nearly invisible, because the source disagreed with
itself about it:

| Source | Said |
|---|---|
| `WhisperContext.transcribeData` JSDoc | *"base64 encoded **float32** PCM data or ArrayBuffer"* |
| `ParakeetContext.transcribeData` JSDoc | *"base64-encoded signed **16-bit** PCM data"* |
| `README` | *"accepts raw signed **16-bit** PCM as a base64 string or `ArrayBuffer`"* |

Pass `float32.buffer` to the first one and nothing throws. The native side reads each pair of float bytes
as one `int16` sample, so you get twice as many samples of noise, and usually an empty transcription with
no error anywhere. We lost days to that on a real device before working out that our input was wrong and
the library was right.

So this fork's goal is narrow and specific: **make the input contract impossible to get wrong.**

## What this fork adds

**1. The documentation no longer lies.** Both `transcribeData` JSDoc comments now state the real
requirement, with the failure mode spelled out.

**2. `Float32Array` is accepted directly.** Samples in `-1..1` are converted to signed 16-bit PCM for you
(`src/utils/pcm.ts`). `Int16Array` and `ArrayBuffer` are taken as already being int16, exactly as before.

**3. Malformed input is rejected instead of truncated.** A buffer with an odd byte length cannot be int16
at all. It now throws a message naming the likely cause, rather than producing an empty transcription.

**4. An opt-in silence gate.** `silenceThreshold` drops a buffer whose peak sample is below the threshold
before inference runs:

```js
const { promise } = context.transcribeData(pcm16, {
  language: 'en',
  silenceThreshold: 0.01,
})

const { result, skipped } = await promise
// skipped === 'silence'  -> the buffer was dropped, result is ''
```

This matters because `whisper.cpp` does not return *nothing* on silence — it returns fluent,
confident-looking text. Measuring the buffer is the only way to tell "nothing was said" from "something
was said". The gate is opt-in: omit `silenceThreshold` and behaviour is unchanged.

## What this fork does **not** do

Worth stating plainly, because forks tend to overclaim:

- **Upstream does not have a float32 HAL bug, and this fork does not fix one.** The int16 requirement is
  upstream's documented contract and upstream is correct about it. Our original client code was wrong.
- **No native code is modified.** `android/`, `ios/`, `cpp/` and `whisper-rn.podspec` are upstream `0.7.4`
  untouched. Everything here is in the JavaScript/TypeScript layer.
- **The silence gate suppresses silence, not hallucinations in general.** It cannot tell you whether a
  non-silent buffer was transcribed correctly. We have not measured an effect on music or noise; on
  anything above the threshold, behaviour is upstream's.
- **No lifecycle or concurrency changes.** Upstream's `start`/`stop` handling is unchanged.
- **No performance work.** Nothing here makes inference faster.

If you need the fixes to audio *capture* (sample-rate, channel count, buffer format from the platform
recorder), those live in the application, not in this library — see
[Settings that are not in this fork](#settings-that-are-not-in-this-fork).

## What changed vs upstream `v0.7.4`

Exact delta of `1.0.0` (commit `34bf914`) against upstream tag `v0.7.4` (`4d750cb`):

| Path | Change |
|---|---|
| `src/index.ts` | +61 / −7: import of `pcm`, `TranscribeDataOptions` (`silenceThreshold`), `TranscribeDataResult` (`skipped?: 'silence'`), `transcribeData` signature/JSDoc/conversion/gate, one `detectSpeechData` JSDoc fix |
| `src/utils/pcm.ts` | new (87 lines): `floatToPcm16`, `toPcm16ArrayBuffer`, `pcmPeak` |
| `lib/` | rebuilt from the patched `src/` (CommonJS, ES modules, `.d.ts`) |
| `package.json`, `package-lock.json` | renamed to `kruko-whisper-rn@1.0.0`, own repo/homepage/bugs, npm lock file, `prepack` = `npm run build` only, typedoc removed |
| `README.md`, `CHANGELOG.md`, `UPGRADING.md`, `LICENSE` | fork docs; MIT notice retained |
| `babel.config.js`, tests, CI | added in the repo after 1.0.0 (see [Tests & CI](#tests--ci)); not part of the published JS delta |
| `android/`, `ios/`, `cpp/`, `whisper-rn.podspec`, `src/realtime-transcription/`, other `src/utils/*`, `src/{jsi,NativeRNWhisper,jest-mock}.ts`, `src/version.json`, `tsconfig*.json` | identical to upstream `v0.7.4` (whisper.cpp `1.9.3`) |

Upstream test suites and the `example/` app are **not** shipped in this repository (1.0.0 kept only the
library + rebuilt `lib/`); focused tests for the fork's delta were added separately.

## Upstream status & why 0.7.4

Checked on **2026-12-26**:

- Upstream npm dist-tags: `latest` = **`0.7.4`**, `rc` = **`0.8.0-rc.4`** (`6d8a094`, 2026-12-01). There is
  no stable `0.8.0` yet; `npm install whisper.rn` still gives `0.7.4`.
- Upstream `0.8.x` moves whisper.cpp into `vendor/`, switches to `postinstall`-downloaded native artifacts
  and new `cmake/`/`install/` layout, bumps whisper.cpp to `1.9.6`, replaces VAD with `vad.cpp` streaming
  and changes the realtime-transcription API — a native rebuild, not a JS-only bump.
- **The fork's patch was merged upstream as PR
  [#344](https://github.com/mybigday/whisper.rn/pull/344)** on 2026-11-30 (commit `b91287f`) and first
  shipped in `0.8.0-rc.4`. Upstream now converts `Float32Array` (and `Uint8Array`/`Int16Array`) itself.
  Only the opt-in `silenceThreshold` gate, the eager odd-length error, the asymmetric `-32768` scaling and
  the 0.7.4 native baseline remain fork-specific.

The full comparison table, caller-visible differences and step-by-step rebase plan are in
[`UPGRADING.md`](./UPGRADING.md).

## Install

```bash
npm install kruko-whisper-rn
```

Native setup is unchanged from `whisper.rn` `0.7.4` (autolinking; nothing to add by hand). Read the
[upstream README](https://github.com/mybigday/whisper.rn/tree/v0.7.4#readme) and the
[upstream API docs](https://github.com/mybigday/whisper.rn/tree/v0.7.4/docs/API) — they apply here too.

## Usage

Everything from `whisper.rn` `0.7.4` works unchanged:

```js
import { initWhisper } from 'kruko-whisper-rn'

const context = await initWhisper({ filePath: require('./ggml-base.bin') })

const { promise } = context.transcribeData(pcm16ArrayBuffer, { language: 'en' })
const { result } = await promise
```

New in this fork — hand it float samples and let it convert:

```js
const floatSamples = new Float32Array(/* -1..1, mono, 16 kHz */)

const { promise } = context.transcribeData(floatSamples, {
  language: 'en',
  silenceThreshold: 0.01,
})
```

## Settings that are not in this fork

These are application-level, and are listed only so nobody goes looking for them in the source:

| Concern | Where it belongs |
|---|---|
| Transcription language | `options.language` — `whisper.cpp` defaults to `en`, so pass `'auto'` or an explicit code, and set `translate: false` unless you want English output |
| Capture format (sample rate, channels) | Your recorder. Read the rate and channel count from the actual buffer, not from the stream configuration |
| Resampling to 16 kHz | Your recorder or a resampler before `transcribeData` |
| Guarding against double-submission | Your UI layer |

## Tests & CI

GitHub Actions (`.github/workflows/ci.yml`) runs on Node 20 and 22 on every push/PR to `main`:

```bash
npm ci --ignore-scripts --no-audit --no-fund   # JS-only; no native build
npm run typecheck                              # tsc --noEmit
npm test -- --ci                               # Jest: 2 suites, 17 tests
```

- `src/utils/__tests__/pcm.test.ts` — float→PCM16 conversion, clamping, `Int16Array` subarray copying,
  even/odd `ArrayBuffer` handling, `pcmPeak`.
- `src/__tests__/transcribeData.test.ts` — `Float32Array`/`Int16Array`/base64 input through a mocked JSI,
  odd-length rejection before the engine is called, opt-in `silenceThreshold` behaviour, and that
  `silenceThreshold` is not forwarded to native.

The tests do not build or run native code, and do not require a device or a model file.

## Version lineage

This package versions independently of upstream. `1.0.0` is based on `whisper.rn@0.7.4`; when upstream
moves, this fork rebases onto the new release rather than diverging. See [`UPGRADING.md`](./UPGRADING.md)
for the current plan and [`CHANGELOG.md`](./CHANGELOG.md) for released changes.

## License

MIT, as upstream. The original copyright notice is retained in [`LICENSE`](./LICENSE):

> Copyright (c) 2023 Jhen-Jie Hong

Original project: <https://github.com/mybigday/whisper.rn>

Maintained by Kruko AI.
