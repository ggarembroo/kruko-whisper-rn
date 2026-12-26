# Changelog

All notable changes to `kruko-whisper-rn` are documented here. Versions are
this package's own and are independent of upstream `whisper.rn` versions.

## [Unreleased]

### Added
- Focused Jest tests for the fork's delta: `src/utils/__tests__/pcm.test.ts`
  (PCM conversion, clamping, odd-length rejection, peak measurement) and
  `src/__tests__/transcribeData.test.ts` (`Float32Array`/`Int16Array`/base64
  input, odd-length rejection, `silenceThreshold` gate, opt-in behaviour).
- `babel.config.js` restored from upstream `v0.7.4` so Jest can transform the
  TypeScript sources.
- GitHub Actions CI workflow (`typecheck` + `jest` on Node 20 and 22).
- `UPGRADING.md` with the fork-vs-upstream diff and a plan for moving to
  upstream `0.8.x`; this changelog.

### Changed
- `README.md`: exact list of files changed against upstream `v0.7.4`, current
  upstream release status, tests/CI instructions.

## [1.0.0] - 2026-09-21

Initial public release, published to npm as `kruko-whisper-rn@1.0.0`
(git tag `v1.0.0`, commit `34bf914`). Based on upstream `whisper.rn` `v0.7.4`
(`4d750cb`).

### Added
- `src/utils/pcm.ts` with `floatToPcm16`, `toPcm16ArrayBuffer` and `pcmPeak`.
- `WhisperContext.transcribeData()` now accepts `Float32Array` samples in
  `-1..1` and `Int16Array` samples in addition to an `ArrayBuffer` or base64
  string. Float samples are converted to signed 16-bit PCM before the JSI call.
- `TranscribeDataOptions.silenceThreshold` — an opt-in peak-amplitude gate in
  `0..1`. A buffer whose peak sample is below the threshold is not sent to the
  engine; the promise resolves with `result: ''`, `segments: []`,
  `isAborted: false` and `skipped: 'silence'`.
- `TranscribeDataResult` type (`TranscribeResult & { skipped?: 'silence' }`).
- An `ArrayBuffer` with an odd byte length is rejected with an explanatory
  error instead of being silently truncated by the native int16 reader.

### Changed
- `WhisperContext.transcribeData()` JSDoc now documents the real contract
  (mono, 16 kHz, signed 16-bit PCM) and the failure mode of passing float32
  bytes; `WhisperVadContext.detectSpeechData()` JSDoc corrected to signed
  16-bit PCM.
- Package metadata: `kruko-whisper-rn@1.0.0`, own repository/homepage/bugs,
  contributor attribution to Jhen-Jie Hong, MIT licence retained.
- `lib/` rebuilt from the patched `src/` (CommonJS, ES modules, TypeScript
  declarations); `prepack` runs `npm run build` only.
- `package-lock.json` committed for npm installs.

### Removed (relative to the upstream `v0.7.4` tree)
- Upstream test suites (`src/__tests__`, `src/realtime-transcription/**/__tests__`)
  are not shipped in 1.0.0.
- Upstream `example/` app and typedoc-based API-doc generation are not part of
  this repository.

### Unchanged from upstream `v0.7.4`
- Native layer (`android/`, `ios/`, `cpp/`, `whisper-rn.podspec`).
- `src/realtime-transcription/`, `src/utils/{common,WavFileReader,WavFileWriter}.ts`,
  `src/{jsi,NativeRNWhisper,jest-mock}.ts`.
- `src/version.json` (whisper.cpp `1.9.3`) and `tsconfig*.json`.

[Unreleased]: https://github.com/ggarembroo/kruko-whisper-rn/compare/v1.0.0...main
[1.0.0]: https://github.com/ggarembroo/kruko-whisper-rn/releases/tag/v1.0.0
