/** Items that are not adjusted, grouped by reason in first-seen order, so each reason is said once. */
export function groupByReason<T extends { reason: string }>(items: readonly T[]): { reason: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.reason, [...(groups.get(item.reason) ?? []), item]);
  return [...groups].map(([reason, grouped]) => ({ reason, items: grouped }));
}

/** «12 productos», «1 familia»: the count with the word that goes with it. */
export function countLabel(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}
