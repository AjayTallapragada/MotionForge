import { describe, expect, it } from 'vitest'
import { getFrameIndexAtTime } from './playback'

describe('frame lookup by timestamp', () => {
  const frames = [{ timestamp_ms: 0 }, { timestamp_ms: 80 }, { timestamp_ms: 210 }]

  it('selects the most recent sample at or before the playback time', () => {
    expect(getFrameIndexAtTime(frames, 0)).toBe(0)
    expect(getFrameIndexAtTime(frames, 79)).toBe(0)
    expect(getFrameIndexAtTime(frames, 100)).toBe(1)
    expect(getFrameIndexAtTime(frames, 500)).toBe(2)
  })

  it('handles empty frame lists', () => {
    expect(getFrameIndexAtTime([], 100)).toBe(0)
  })
})
