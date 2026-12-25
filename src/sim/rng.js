// Repeatable random numbers. Each part of the simulation gets its own stream,
// so changing one part does not change what the others draw.

/** A generator of numbers in [0, 1) that depends only on the seed and name. */
export function randomStream(seed, name) {
  let h = 2166136261 ^ seed;
  for (const ch of name) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  let a = h >>> 0;
  return function next() {            // mulberry32
    a = (a + 0x6d2b79f5) | 0;
    let z = Math.imul(a ^ (a >>> 15), 1 | a);
    z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z;
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

/** A normal draw, cut off at two standard deviations. */
export function normal(random, mean, sd) {
  for (;;) {
    const z = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    if (Math.abs(z) <= 2) return mean + sd * z;
  }
}
