// How many transactions the server left out because the rate service does not know their
// currency. A missing or odd value counts as none, so an answer from an older server still works.
export function toUnconvertedCount(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}
