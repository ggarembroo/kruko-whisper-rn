import { floatToPcm16, pcmPeak, toPcm16ArrayBuffer } from '../pcm'

describe('floatToPcm16', () => {
  it('converts a Float32Array in -1..1 to signed 16-bit PCM', () => {
    const out = floatToPcm16(new Float32Array([0, 1, -1, 0.5, -0.5]))

    expect(Array.from(out)).toEqual([0, 32767, -32768, 16384, -16384])
  })

  it('clamps samples outside -1..1 instead of overflowing', () => {
    const out = floatToPcm16(new Float32Array([2, -2, 1.5, -1.5]))

    expect(Array.from(out)).toEqual([32767, -32768, 32767, -32768])
  })
})

describe('toPcm16ArrayBuffer', () => {
  it('converts Float32Array to an int16 ArrayBuffer', () => {
    const input = new Float32Array([0, 0.25, -1])
    const buffer = toPcm16ArrayBuffer(input)

    // Not toBeInstanceOf: under Jest the typed array's buffer comes from
    // another realm, so instanceof would fail even for a real ArrayBuffer.
    expect(Object.prototype.toString.call(buffer)).toBe('[object ArrayBuffer]')
    expect(buffer.byteLength).toBe(input.length * 2)
    expect(Array.from(new Int16Array(buffer))).toEqual([0, 8192, -32768])
  })

  it('passes an even-length ArrayBuffer through unchanged', () => {
    const buffer = new Int16Array([7, -7]).buffer

    expect(toPcm16ArrayBuffer(buffer)).toBe(buffer)
  })

  it('copies only the viewed samples of an Int16Array subarray', () => {
    const view = new Int16Array([1, 2, 3, 4]).subarray(1, 3)
    const buffer = toPcm16ArrayBuffer(view)

    expect(buffer).not.toBe(view.buffer)
    expect(Array.from(new Int16Array(buffer))).toEqual([2, 3])
  })

  it('rejects an odd byte length instead of silently truncating it', () => {
    // e.g. someone passed float32.buffer instead of the Float32Array
    const odd = new Uint8Array([1, 2, 3]).buffer

    expect(() => toPcm16ArrayBuffer(odd)).toThrow(
      /expected signed 16-bit PCM, but the buffer has an odd byte length/,
    )
  })
})

describe('pcmPeak', () => {
  it('returns 0 for an empty buffer', () => {
    expect(pcmPeak(new ArrayBuffer(0))).toBe(0)
  })

  it('normalises the largest absolute sample to 0..1', () => {
    expect(pcmPeak(new Int16Array([0, 100, 16384]).buffer)).toBe(0.5)
    expect(pcmPeak(new Int16Array([0, -32768, 100]).buffer)).toBe(1)
    expect(pcmPeak(new Int16Array([-16384, 100]).buffer)).toBe(0.5)
  })
})
