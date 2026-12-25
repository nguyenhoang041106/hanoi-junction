// Plane geometry for rectangles. A box is { x, y, heading, length, width },
// where x and y are its centre and heading is in radians.

/** True when two rotated boxes share any area (separating axis test). */
export function boxesOverlap(a, b, gap = 0) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const la = a.length / 2 + gap;
  const wa = a.width / 2 + gap;
  const lb = b.length / 2;
  const wb = b.width / 2;
  const reach = la + wa + lb + wb;
  if (dx * dx + dy * dy > reach * reach) return false;

  const ca = Math.cos(a.heading), sa = Math.sin(a.heading);
  const cb = Math.cos(b.heading), sb = Math.sin(b.heading);
  const c = Math.abs(ca * cb + sa * sb);
  const s = Math.abs(ca * sb - sa * cb);
  if (Math.abs(dx * ca + dy * sa) >= la + lb * c + wb * s) return false;
  if (Math.abs(-dx * sa + dy * ca) >= wa + lb * s + wb * c) return false;
  if (Math.abs(dx * cb + dy * sb) >= lb + la * c + wa * s) return false;
  if (Math.abs(-dx * sb + dy * cb) >= wb + la * s + wa * c) return false;
  return true;
}
