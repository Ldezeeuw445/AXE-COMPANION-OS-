/**
 * Label collision avoidance for chart tags (level pills, session / killzone
 * names, pattern tags). Shared and dependency-free: Trading OS
 * (`packages/trading-core/src/ta`) and AXE Companion (`src/lib/chart/ta`)
 * carry byte-identical copies, pinned by `parity/manifest.json`.
 *
 * Greedy: labels are placed by priority (then top to bottom). A label that
 * overlaps one already placed is stacked one row up or down (alternating,
 * up to `maxSteps` rows away, never outside `top`..`bottom`); if every row is
 * taken it is hidden. `fixed` labels (anchored to a wick or bar) never move:
 * they either fit where they are or hide.
 */

export type LabelBox = {
  x: number;
  /** Top edge. */
  y: number;
  w: number;
  h: number;
  /** Higher is placed first (wins its spot). Default 0. */
  priority?: number;
  fixed?: boolean;
};

export type LabelPlacement = { y: number; hidden: boolean; moved: boolean };

export function layoutLabels(
  boxes: readonly LabelBox[],
  opts: { top?: number; bottom?: number; gap?: number; maxSteps?: number } = {},
): LabelPlacement[] {
  const { top = -Infinity, bottom = Infinity, gap = 2, maxSteps = 3 } = opts;
  const order = boxes
    .map((_, i) => i)
    .sort((a, b) => (boxes[b].priority ?? 0) - (boxes[a].priority ?? 0) || boxes[a].y - boxes[b].y || a - b);
  const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
  const out: LabelPlacement[] = new Array(boxes.length);
  const free = (x: number, y: number, w: number, h: number) => {
    for (const p of placed) if (x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y) return false;
    return true;
  };
  for (const i of order) {
    const b = boxes[i];
    const step = b.h + gap;
    const tries = [0];
    if (!b.fixed) for (let k = 1; k <= maxSteps; k++) tries.push(-k * step, k * step);
    out[i] = { y: b.y, hidden: true, moved: false };
    for (const dy of tries) {
      const y = b.y + dy;
      if (y < top || y + b.h > bottom) continue;
      if (!free(b.x, y, b.w, b.h)) continue;
      placed.push({ x: b.x, y, w: b.w, h: b.h });
      out[i] = { y, hidden: false, moved: dy !== 0 };
      break;
    }
  }
  return out;
}
