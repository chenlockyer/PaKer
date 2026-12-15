/**
 * Ellipse geometry for the colosseum.
 *
 * A Roman amphitheatre is an ellipse with concentric *offset* rings, not scaled
 * copies: every ring has the same plan width (one card deep), which is what makes
 * the corridors and the seating terraces keep their width all the way round.
 *
 *   point(t)          a point on the base ellipse
 *   offsetPoint(t, d) that point pushed `d` metres inwards along the normal
 *   sampleUniform(n)  n parameters spaced by equal arc length, so bays are even
 *
 * Angles are in the XZ plane; a positive offset moves towards the centre.
 */

const TAU = Math.PI * 2;

/** Fine sampling used to measure arc length; 4096 is plenty for a 100 m ring. */
const MEASURE_SAMPLES = 4096;

export const createEllipse = ({ a = 20, b = 16 } = {}) => {
  if (!(a > 0) || !(b > 0)) throw new Error('ellipse needs positive semi-axes');
  if (b > a) throw new Error('keep a >= b so the major axis runs along x');

  /** Outward unit normal of the base ellipse at parameter `t`. */
  const normal = t => {
    const x = Math.cos(t) / a;
    const z = Math.sin(t) / b;
    const length = Math.hypot(x, z);
    return [x / length, z / length];
  };

  const basePoint = t => [a * Math.cos(t), b * Math.sin(t)];

  /** Point on the curve offset inwards by `d`. Negative `d` grows outwards. */
  const offsetPoint = (t, d = 0) => {
    const [px, pz] = basePoint(t);
    const [nx, nz] = normal(t);
    return [px - nx * d, pz - nz * d];
  };

  /** Unit tangent, running counter-clockwise seen from above. */
  const tangent = t => {
    const x = -a * Math.sin(t);
    const z = b * Math.cos(t);
    const length = Math.hypot(x, z);
    return [x / length, z / length];
  };

  /**
   * Inwards offset at which the curve starts to fold (the minor axis radius of
   * curvature). Beyond this an offset ring self-intersects, which would make
   * cards interpenetrate, so callers can assert against it.
   */
  const foldOffset = b * b / a;

  /** Arc length of the ring offset by `d`. */
  const perimeter = (d = 0) => {
    let total = 0;
    let previous = offsetPoint(0, d);
    for (let index = 1; index <= MEASURE_SAMPLES; index += 1) {
      const point = offsetPoint((index / MEASURE_SAMPLES) * TAU, d);
      total += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      previous = point;
    }
    return total;
  };

  /** Cumulative arc length table for one offset ring, used to invert t(s). */
  const arcTable = (d = 0) => {
    const ts = new Float64Array(MEASURE_SAMPLES + 1);
    const lengths = new Float64Array(MEASURE_SAMPLES + 1);
    let total = 0;
    let previous = offsetPoint(0, d);
    ts[0] = 0;
    lengths[0] = 0;
    for (let index = 1; index <= MEASURE_SAMPLES; index += 1) {
      const t = (index / MEASURE_SAMPLES) * TAU;
      const point = offsetPoint(t, d);
      total += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      previous = point;
      ts[index] = t;
      lengths[index] = total;
    }
    return { ts, lengths, total };
  };

  /** Parameter at arc length `s` along the offset-by-`d` ring. */
  const parameterAtLength = (s, d = 0, table = arcTable(d)) => {
    const { lengths } = table;
    const target = ((s % table.total) + table.total) % table.total;
    let low = 0;
    let high = lengths.length - 1;
    while (low + 1 < high) {
      const middle = (low + high) >> 1;
      if (lengths[middle] <= target) low = middle;
      else high = middle;
    }
    const span = lengths[high] - lengths[low];
    const ratio = span > 1e-12 ? (target - lengths[low]) / span : 0;
    return (low + ratio) / MEASURE_SAMPLES * TAU;
  };

  /** `count` parameters evenly spaced by arc length on the offset ring. */
  const sampleUniform = (count, d = 0, phase = 0) => {
    const table = arcTable(d);
    return Array.from({ length: count }, (_, index) => (
      parameterAtLength(((index / count) + phase) * table.total, d, table)
    ));
  };

  /** `count` parameters at a fixed arc-length spacing on the offset ring. */
  const sampleBySpacing = (spacing, d = 0, phase = 0) => {
    const table = arcTable(d);
    const count = Math.max(3, Math.round(table.total / spacing));
    return {
      count,
      spacing: table.total / count,
      parameters: Array.from({ length: count }, (_, index) => (
        parameterAtLength(((index / count) + phase) * table.total, d, table)
      )),
    };
  };

  return {
    a,
    b,
    normal,
    tangent,
    basePoint,
    offsetPoint,
    perimeter,
    arcTable,
    parameterAtLength,
    sampleUniform,
    sampleBySpacing,
    foldOffset,
  };
};
