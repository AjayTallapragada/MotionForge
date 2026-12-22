export function getFrameIndexAtTime(
  frames: Array<{ timestamp_ms: number }>,
  timestampMs: number,
): number {
  if (!frames.length) return 0

  let low = 0
  let high = frames.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (frames[middle].timestamp_ms <= timestampMs) low = middle
    else high = middle - 1
  }
  return low
}
