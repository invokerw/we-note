export type Point = { x: number; y: number };
export const fit = { x: 0, y: 0, scale: 1 };
const center = { x: 0, y: 0 };

// Points are relative to the viewport center. Keep the same diagram point
// under the cursor (or between the fingers) as the gesture moves.
export function moveView(view: typeof fit, factor: number, from = center, to = from) {
  const scale = Math.max(.1, Math.min(8, view.scale * factor));
  const ratio = scale / view.scale;
  return { scale, x: to.x + (view.x - from.x) * ratio, y: to.y + (view.y - from.y) * ratio };
}

export function gesture(points: Map<number, Point>) {
  const [a, b] = points.values();
  if (!b) return { middle: a, distance: 1 };
  return {
    middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}
