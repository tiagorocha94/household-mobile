// The geometry of the donut chart: SVG path data for each slice, so the
// component only draws it and the maths can be tested.

/** What the chart needs to know about one slice. */
export interface PieInput {
  category: string;
  color: string;
  /** Share of the whole, 0 to 1. The fractions of one chart add up to 1. */
  fraction: number;
}

/** One drawn slice. */
export interface Wedge {
  category: string;
  color: string;
  /** SVG path data. */
  d: string;
  /** Angles in radians, clockwise from the top. */
  startAngle: number;
  endAngle: number;
}

const TWO_PI = Math.PI * 2;

const round = (n: number) => Math.round(n * 1000) / 1000;

function point(cx: number, cy: number, r: number, angle: number): [number, number] {
  // Angle 0 is the top of the chart and angles grow clockwise.
  return [round(cx + r * Math.sin(angle)), round(cy - r * Math.cos(angle))];
}

/** A full ring, used when one slice is the whole chart (an arc cannot draw 360 degrees). */
function ring(cx: number, cy: number, outer: number, inner: number): string {
  const circle = (r: number) =>
    `M ${round(cx - r)} ${cy} A ${r} ${r} 0 1 1 ${round(cx + r)} ${cy} A ${r} ${r} 0 1 1 ${round(cx - r)} ${cy} Z`;
  return `${circle(outer)} ${circle(inner)}`;
}

/**
 * Turns slices into donut wedges starting at the top and going clockwise.
 * Slices with no share are left out. Draw the paths with `fill-rule="evenodd"`.
 */
export function pieWedges(
  slices: readonly PieInput[],
  cx: number,
  cy: number,
  outer: number,
  inner: number,
): Wedge[] {
  const drawn = slices.filter((s) => s.fraction > 0);
  const wedges: Wedge[] = [];
  let start = 0;
  for (const slice of drawn) {
    const end = Math.min(start + slice.fraction * TWO_PI, TWO_PI);
    if (slice.fraction >= 0.9999) {
      wedges.push({
        category: slice.category,
        color: slice.color,
        d: ring(cx, cy, outer, inner),
        startAngle: 0,
        endAngle: TWO_PI,
      });
      return wedges;
    }
    const large = end - start > Math.PI ? 1 : 0;
    const [x1, y1] = point(cx, cy, outer, start);
    const [x2, y2] = point(cx, cy, outer, end);
    const [x3, y3] = point(cx, cy, inner, end);
    const [x4, y4] = point(cx, cy, inner, start);
    wedges.push({
      category: slice.category,
      color: slice.color,
      d:
        `M ${x1} ${y1} A ${outer} ${outer} 0 ${large} 1 ${x2} ${y2} ` +
        `L ${x3} ${y3} A ${inner} ${inner} 0 ${large} 0 ${x4} ${y4} Z`,
      startAngle: start,
      endAngle: end,
    });
    start = end;
  }
  return wedges;
}

/** A whole percentage for the legend; a slice under half a percent is "<1 %". */
export function describePercent(percent: number, fraction: number): string {
  if (percent === 0 && fraction > 0) return '<1 %';
  return `${percent} %`;
}
