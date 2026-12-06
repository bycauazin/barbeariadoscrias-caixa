import { cn } from "@/lib/cn";

/*
 * The scissors of the landing (cursor, intro, dividers, side rail, page cut). Drawn once: one piece is
 * a blade and the handle of the other side; the second piece is the same, mirrored. Both turn on the
 * pin at (60, 30). The tip points right (x = 118 of 120), so "forward" is +x.
 * Opening is set from code (setOpen in cut.ts) or by the .snip class (landing.css).
 */

const PIECE = (
  <>
    <path className="sc-blade" d="M52 31.6 C70 27.6 94 25.2 118 27.4 C96 30.4 76 33.4 58 34.2 Z" />
    <path className="sc-shank" d="M60 32 L37 42.5" />
    <circle className="sc-ring" cx="27" cy="47" r="9.5" />
  </>
);

export function Scissors({ className, snip }: { className?: string; snip?: boolean }) {
  return (
    <svg viewBox="0 0 120 60" className={cn("sc", snip && "snip", className)} aria-hidden="true" focusable="false">
      <g className="sc-b">
        <g transform="matrix(1 0 0 -1 0 60)">{PIECE}</g>
      </g>
      <g className="sc-a">{PIECE}</g>
      <circle className="sc-pin" cx="60" cy="30" r="2.6" />
    </svg>
  );
}
