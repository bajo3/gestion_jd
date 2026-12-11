/** "0.1.0" < "0.2.0" < "0.10.0". Lo que no sea número cuenta como 0. */
export function isOlderVersion(installed: string | null | undefined, latest: string | null | undefined) {
  if (!installed || !latest) return false;
  const a = installed.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const b = latest.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff < 0;
  }
  return false;
}
