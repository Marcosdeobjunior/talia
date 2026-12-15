/**
 * Roda `fn` para cada item com no máximo `limit` ao mesmo tempo (as chamadas ao
 * Drive esperam mais pela rede que pelo processador). Se uma falha, as que ainda
 * não começaram não começam, e o erro é repassado depois que as em andamento terminam.
 */
export async function runPool<T>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  let failed = false;
  let error: unknown;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++]!;
      try {
        await fn(item);
      } catch (err) {
        if (!failed) error = err;
        failed = true;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  if (failed) throw error;
}

/** Quantas chamadas ao Google Drive a sincronização faz ao mesmo tempo. */
export const DRIVE_CONCURRENCY = 6;
