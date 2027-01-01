const PAGE = 1000;
const MAX_ROWS = 50_000;

type Page<T> = (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

/** Every row of a paged read; any error or an unexpected size throws, so nothing is cut silently. */
export async function readAll<T>(page: Page<T>, code: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(code);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
    if (rows.length > MAX_ROWS) throw new Error(`${code}_TOO_MANY_ROWS`);
  }
}
