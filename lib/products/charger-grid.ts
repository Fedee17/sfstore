/** Heads by cables: how many combos each crossing can make today, and which piece limits it. */
export type ChargerPiece = { id: string; name: string; stock: number };
export type ChargerCell = { connector: "cc" | "lightning"; cable: ChargerPiece; combos: number; limit: string | null };
export type ChargerRow = { recipeId: string; head: ChargerPiece; cells: ChargerCell[] };
export type ChargerGrid = { rows: ChargerRow[]; cables: ChargerPiece[]; total: number | null; missing: ChargerPiece[] };
type Recipe = { id: string; head_product: string; cable_cc_product: string; cable_lightning_product: string };

/** What stops the crossing, in the owner's words; nothing when both pieces have the same stock. */
export function chargerLimit(head: number, cable: number): string | null {
  if (head <= 0 && cable <= 0) return "faltan las dos piezas";
  if (cable <= 0) return "falta el cable";
  if (head <= 0) return "falta el cabezal";
  return head === cable ? null : head < cable ? "limita el cabezal" : "limita el cable";
}

/** Fail-closed: a recipe whose piece was not read throws, the page shows its error instead of a wrong zero. */
export function chargerGrid(recipes: readonly Recipe[], products: readonly ChargerPiece[]): ChargerGrid {
  const byId = new Map(products.map(p => [p.id, { ...p, stock: Math.max(0, Math.trunc(Number(p.stock) || 0)) }]));
  const piece = (id: string) => { const found = byId.get(id); if (!found) throw new Error("No se pudieron leer las piezas de los cargadores."); return found; };
  const cables = new Map<string, ChargerPiece>();
  const rows = recipes.map(recipe => {
    const head = piece(recipe.head_product);
    const cells = ([["cc", recipe.cable_cc_product], ["lightning", recipe.cable_lightning_product]] as const).map(([connector, id]) => {
      const cable = piece(id); cables.set(cable.id, cable);
      return { connector, cable, combos: Math.min(head.stock, cable.stock), limit: chargerLimit(head.stock, cable.stock) };
    });
    return { recipeId: recipe.id, head, cells };
  });
  // The total only adds up when every head shares the same two cables: then each charger uses one head and one cable.
  const shared = recipes.every(r => r.cable_cc_product === recipes[0]?.cable_cc_product && r.cable_lightning_product === recipes[0]?.cable_lightning_product);
  const heads = new Map(rows.map(r => [r.head.id, r.head.stock]));
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const total = rows.length && shared ? Math.min(sum([...heads.values()]), sum([...cables.values()].map(c => c.stock))) : null;
  return { rows, cables: [...cables.values()], total, missing: [...cables.values()].filter(c => c.stock === 0) };
}
