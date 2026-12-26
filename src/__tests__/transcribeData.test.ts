import { initWhisper, releaseAllWhisper } from '..'
import type { WhisperContext } from '..'

jest.mock('..', () => require('../jest-mock'))

// Captured before the first initWhisper(): installJsi() binds and removes the
// global JSI functions.
const transcribeDataMock = global.whisperTranscribeData as jest.MockedFunction<
  typeof global.whisperTranscribeData
>
const abortMock = global.whisperAbortTranscribe as jest.MockedFunction<
  typeof global.whisperAbortTranscribe
>

let context: WhisperContext

beforeEach(async () => {
  jest.clearAllMocks()
  context = await initWhisper({ filePath: 'test.bin' })
})

afterAll(async () => {
  await releaseAllWhisper()
})

const lastAudioSentToEngine = () => {
  const call = transcribeDataMock.mock.calls[transcribeDataMock.mock.calls.length - 1]
  return call?.[2] as ArrayBuffer
}

describe('WhisperContext.transcribeData input handling', () => {
  it('converts Float32Array samples to signed 16-bit PCM before inference', async () => {
    const { promise } = context.transcribeData(new Float32Array([0, 0.25, -1]), {
      language: 'en',
    })

    await promise

    expect(transcribeDataMock).toHaveBeenCalledTimes(1)
    const [contextId, options] = transcribeDataMock.mock.calls[0]!
    expect(contextId).toBe(context.id)
    expect(options.language).toBe('en')
    const audio = lastAudioSentToEngine()
    expect(Object.prototype.toString.call(audio)).toBe('[object ArrayBuffer]')
    expect(Array.from(new Int16Array(audio))).toEqual([0, 8192, -32768])
  })

  it('accepts an Int16Array and forwards its samples', async () => {
    const { promise } = context.transcribeData(new Int16Array([1, -2, 3]))
    await promise

    expect(Array.from(new Int16Array(lastAudioSentToEngine()))).toEqual([1, -2, 3])
  })

  it('still accepts a base64 string of PCM16 bytes', async () => {
    const pcm = new Int16Array([100, -100])
    const base64 = Buffer.from(pcm.buffer).toString('base64')

    const { promise } = context.transcribeData(base64)
    await promise

    expect(Array.from(new Int16Array(lastAudioSentToEngine()))).toEqual([100, -100])
  })

  it('rejects an odd-length ArrayBuffer before calling the engine', () => {
    const odd = new Uint8Array([1, 2, 3]).buffer

    expect(() => context.transcribeData(odd)).toThrow(/odd byte length/)
    expect(transcribeDataMock).not.toHaveBeenCalled()
  })

  it('returns the upstream-shaped result for regular input', async () => {
    const { promise } = context.transcribeData(new Int16Array([1000]))
    const result = await promise

    expect(result).toEqual({
      language: 'en',
      result: ' Test',
      segments: [{ text: ' Test', t0: 0, t1: 33 }],
      isAborted: false,
    })
  })
})

describe('WhisperContext.transcribeData silenceThreshold gate', () => {
  it('drops a silent buffer without inference and resolves skipped:"silence"', async () => {
    const silent = new Float32Array([0, 0.001, -0.001])

    const { promise, stop } = context.transcribeData(silent, {
      language: 'en',
      silenceThreshold: 0.01,
    })
    const result = await promise

    expect(result).toEqual({
      result: '',
      language: '',
      segments: [],
      isAborted: false,
      skipped: 'silence',
    })
    expect(transcribeDataMock).not.toHaveBeenCalled()
    await expect(stop()).resolves.toBeUndefined()
    expect(abortMock).not.toHaveBeenCalled()
  })

  it('runs inference for non-silent input and does not leak silenceThreshold to native', async () => {
    const loud = new Float32Array([0.5, -0.5])

    const { promise } = context.transcribeData(loud, {
      language: 'auto',
      silenceThreshold: 0.01,
    })
    const result = await promise

    expect(transcribeDataMock).toHaveBeenCalledTimes(1)
    const [, options] = transcribeDataMock.mock.calls[0]!
    expect(options.language).toBe('auto')
    expect(options).not.toHaveProperty('silenceThreshold')
    expect(result.result).toBe(' Test')
  })

  it('is opt-in: silent input is transcribed when silenceThreshold is omitted', async () => {
    const { promise } = context.transcribeData(new Float32Array([0, 0, 0]), {
      language: 'en',
    })
    const result = await promise

    expect(transcribeDataMock).toHaveBeenCalledTimes(1)
    expect(result).not.toHaveProperty('skipped')
  })

  it('a threshold of 0 never drops input', async () => {
    const { promise } = context.transcribeData(new Float32Array([0, 0, 0]), {
      silenceThreshold: 0,
    })
    await promise

    expect(transcribeDataMock).toHaveBeenCalledTimes(1)
  })
})
