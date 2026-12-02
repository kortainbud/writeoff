/**
 * Writeoff mark: a bold pixel W on the brand green (option D). One source for the nav, footer
 * and app icon (app/icon.svg mirrors these exact pixels).
 */
const W = ["X...X", "X...X", "X.X.X", "X.X.X", ".X.X."];
export const MARK_PIXELS = W.flatMap((row, y) => [...row].flatMap((c, x) => (c === "X" ? [[x, y] as const] : [])));

export function BrandMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden shapeRendering="crispEdges">
      <rect x="1" y="1" width="22" height="22" rx="6" fill="#a7e68f" shapeRendering="geometricPrecision" />
      {MARK_PIXELS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={4 + x * 3.2} y={4.5 + y * 3} width="3.2" height="3" fill="#0b1d0b" />
      ))}
    </svg>
  );
}
