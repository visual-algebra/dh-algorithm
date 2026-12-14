"use strict";

const DHMath = (() => {
  function gcd(a, b) {
    a = a < 0n ? -a : a;
    b = b < 0n ? -b : b;
    while (b) [a, b] = [b, a % b];
    return a;
  }

  // Every field element is (u + vω)/d in lowest terms, with d positive.
  function element(u, v = 0n, d = 1n) {
    if (!d) throw new RangeError("A denominator must be nonzero.");
    if (d < 0n) return element(-u, -v, -d);
    const g = gcd(gcd(u, v), d);
    return { u: u / g, v: v / g, d: d / g };
  }

  function fraction(n, d) {
    const r = element(n, 0n, d);
    return { n: r.u, d: r.d };
  }

  function parseFraction(input) {
    const s = input.trim().replaceAll("−", "-");
    const pair = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(s);
    if (pair) return fraction(BigInt(pair[1]), BigInt(pair[2]));
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) {
      throw new RangeError("Enter an integer, fraction, or decimal in each box.");
    }
    const [whole, decimals = ""] = s.replace(/^[+-]/, "").split(".");
    const sign = s.startsWith("-") ? -1n : 1n;
    return fraction(sign * BigInt(whole + decimals), 10n ** BigInt(decimals.length));
  }

  function fromFractions(u, v) {
    const d = u.d / gcd(u.d, v.d) * v.d;
    return element(u.n * (d / u.d), v.n * (d / v.d), d);
  }

  function parseCoordinates(u, v) {
    return fromFractions(parseFraction(u), parseFraction(v));
  }

  function equal(a, b) {
    return a.u === b.u && a.v === b.v && a.d === b.d;
  }

  // The fixed Minkowski covers use consecutive inert products through
  // these bounds. The first five rings use only the unit disks.
  const rings = new Map([
    [-1n, 1n], [-2n, 1n], [-3n, 1n], [-7n, 1n], [-11n, 1n],
    [-19n, 2n], [-43n, 3n], [-67n, 4n], [-163n, 7n],
  ]);

  function fieldFor(m) {
    if (!rings.has(m)) throw new RangeError("Choose one of the nine imaginary quadratic PIDs.");
    const half = (m % 4n + 4n) % 4n === 1n;
    const limit = rings.get(m);
    const rows = Array.from({ length: Number(limit) + 1 }, (_, p) =>
      Array.from({ length: p }, (_, r) => gcd(BigInt(r), BigInt(p)) === 1n));
    return {
      m, limit, rows, trace: half ? 1n : 0n, norm: half ? (1n - m) / 4n : -m,
      shift: half ? 0.5 : 0, height: Math.sqrt(Number(-m)) / (half ? 2 : 1),
    };
  }

  function defaultSeed({ m }) {
    switch (m) {
      case -19n: return element(-2n, 3n, 6n);
      case -43n: return element(-2n, 4n, 9n);
      case -67n: return element(2n, 5n, 13n);
      case -163n: return element(-4n, 3n, 10n);
      default: return element(-2n, 1n, 5n);
    }
  }

  function subtract(a, b) {
    return element(a.u * b.d - b.u * a.d, a.v * b.d - b.v * a.d, a.d * b.d);
  }

  function multiply(f, a, b) {
    const vv = a.v * b.v;
    return element(a.u * b.u - f.norm * vv,
      a.u * b.v + a.v * b.u + f.trace * vv, a.d * b.d);
  }

  function normNumerator(f, a) {
    return a.u * a.u + f.trace * a.u * a.v + f.norm * a.v * a.v;
  }

  function divide(f, a, b) {
    const norm = normNumerator(f, b);
    const inverse = element((b.u + f.trace * b.v) * b.d, -b.v * b.d, norm);
    return multiply(f, a, inverse);
  }

  function diskPosition(f, z) {
    const diff = normNumerator(f, z) - z.d * z.d;
    return diff < 0n ? "inside" : diff === 0n ? "boundary" : "outside";
  }

  function floorRatio(n, d) {
    return n < 0n ? -((-n + d - 1n) / d) : n / d;
  }

  function isCenter(f, z) {
    // On these filtered rows the represented denominator is already reduced.
    return z.d <= f.limit && gcd(z.v, z.d) === 1n;
  }

  function position(f, z, c) {
    return diskPosition(f, subtract(element(c.u, c.v), multiply(f, element(c.d), z)));
  }

  // Enumerate exactly the open disks containing z. Scaling by p makes
  // the radius one. Four rows suffice even for ω = (1 + √−3)/2.
  function choices(f, z) {
    const list = [];
    for (let p = 1n; p <= f.limit; p++) {
      const row = floorRatio(p * z.v, z.d);
      for (let v = row - 1n; v <= row + 2n; v++) {
        if (gcd(v, p) !== 1n) continue;
        const y = z.d * v - p * z.v;
        const left = floorRatio(2n * p * z.u - f.trace * y, 2n * z.d);
        for (let u = left; u <= left + 1n; u++) {
          const x = z.d * u - p * z.u;
          const norm = normNumerator(f, { u: x, v: y });
          if (norm < z.d * z.d) list.push({ center: element(u, v, p), norm });
        }
      }
    }
    list.sort((a, b) => a.norm < b.norm ? -1 : a.norm > b.norm ? 1 : 0);
    return list.map(item => item.center);
  }

  function bezout(f, c) {
    const p = c.d, q = element(c.u, c.v);
    if (p === 1n) return { q, p, s: element(0n), t: element(1n) };
    // The primes dividing p are inert and gcd(v,p)=1, so N(q) is
    // invertible modulo p. Take s to be the conjugate of q/N(q) mod p.
    // Signed remainders keep s small and reproduce the manuscript examples.
    const nq = normNumerator(f, q);
    let inv = 1n;
    while (inv < p && (inv * nq) % p !== 1n) inv++;
    if (inv === p) throw new Error("This center has no Bézout coefficients.");
    const v = (inv * q.v) % p;
    const s = element((inv * q.u) % p + f.trace * v, -v);
    const sq = multiply(f, s, q);
    const t = element((1n - sq.u) / p, -sq.v / p);
    return { q, p, s, t };
  }

  // Keep actual pairs for history. Reducing a/b at each step would
  // silently change the ideal and the norm sequence.
  function division(f, a, b, center) {
    const { q, p, s, t } = bezout(f, center);
    const sa = multiply(f, s, a), tb = multiply(f, t, b);
    const nextA = element(sa.u + tb.u, sa.v + tb.v);
    const nextB = subtract(multiply(f, q, b), multiply(f, element(p), a));
    const norm = normNumerator(f, nextB);
    return { a, b, center, q, p, s, t, nextA, nextB, norm,
      startNorm: normNumerator(f, b), endCenter: element(-s.u, -s.v, p),
      after: norm ? divide(f, nextA, nextB) : null };
  }

  class Game {
    constructor(field, seed) {
      this.field = field;
      this.seed = seed;
      this.a = element(seed.u, seed.v);
      this.b = element(seed.d);
      // The index of (a,d) is the gcd of the 2×2 minors of the columns
      // a, ωa, d, ωd in the integral basis. Since gcd(u,v,d)=1, the
      // minors involving d or ωd have gcd d. The other minor is N(a).
      // Each Bézout update is unimodular, so the index stays constant.
      this.idealNorm = gcd(normNumerator(field, this.a), seed.d);
      this.moves = [];
      this.refresh();
    }

    refresh() {
      const last = this.moves.at(-1);
      this.point = last?.after ?? this.seed;
      this.currentA = last?.nextA ?? this.a;
      this.currentB = last?.nextB ?? this.b;
      this.final = isCenter(this.field, this.point)
        ? division(this.field, this.currentA, this.currentB, this.point) : null;
      this.available = this.final ? [] : choices(this.field, this.point);
    }

    play(center, restricted = true) {
      if (!isCenter(this.field, center)) throw new Error("Choose a center in the displayed cover.");
      if (equal(this.point, center)) throw new Error("The division is exact here. There is no inversion at the center.");
      const move = division(this.field, this.currentA, this.currentB, center);
      if (restricted && this.final) throw new Error("This run is complete.");
      if (restricted && move.norm >= move.startNorm) {
        throw new Error(move.norm === move.startNorm
          ? "The point is on this circle. Choose a disk containing it strictly inside."
          : "The point lies outside this disk. Choose one containing it.");
      }
      move.before = this.point;
      this.moves.push(move);
      this.refresh();
      return move;
    }

    undo() {
      this.moves.pop();
      this.refresh();
    }
  }

  // The cover is invariant under translations by R_m. Translating the
  // input and the center together gives the same image up to translation
  // (a different Bézout lift only adds a lattice vector). Negation and
  // conjugation also preserve distances and the filtered rows.
  function key(f, z) {
    const d = z.d;
    const mod = x => ((x % d) + d) % d;
    const x = mod(z.u), y = mod(z.v), v = mod(-y), u = mod(x + f.trace * y);
    const a = y < v ? y : v;
    const b = y === a ? x : mod(-x), c = y === a ? mod(-u) : u;
    return d + ":" + a + ":" + (b < c ? b : c);
  }

  // Breadth-first search counts inversions only. The last, exact division
  // has cost zero. Yield periodically so long custom seeds remain cancellable.
  function* shortest(f, seed, suffixLength = 0) {
    if (isCenter(f, seed)) return { distance: 0, hint: null };
    const seen = new Set([key(f, seed)]);
    let queue = [{ z: seed, hint: null }], depth = 0, work = 0;
    while (queue.length) {
      depth++;
      const next = [];
      for (const node of queue) {
        const { z, hint } = node;
        for (const center of choices(f, z)) {
          const { after } = division(f, element(z.u, z.v), element(z.d), center);
          const first = hint ?? center;
          if (isCenter(f, after)) {
            const result = { distance: depth, hint: first };
            // Every suffix of a shortest route is shortest from its own
            // start. Only the challenge generator needs the parent links.
            if (suffixLength && depth >= suffixLength) {
              let start = node;
              for (let i = 1; i < suffixLength; i++) start = start.parent;
              result.suffix = start.z;
            }
            return result;
          }
          const id = key(f, after);
          if (!seen.has(id)) {
            seen.add(id);
            next.push({ z: element(after.u % after.d, after.v % after.d, after.d),
              hint: first, parent: suffixLength ? node : null });
          }
        }
        if (++work % 64 === 0) yield;
      }
      queue = next;
    }
    throw new Error("No route through this cover.");
  }

  // Keep the opening point close to the origin without changing its
  // distance. Whole lattice translations preserve the filtered cover.
  function inPeriod(z) {
    const { u, v, d } = z;
    return element(u - d * floorRatio(2n * u + d, 2n * d), v - d * floorRatio(v, d), d);
  }

  const maxChallenge = 50;

  function* challenge(f, length, previous, random = Math.random) {
    if (!Number.isInteger(length) || length < 1 || length > maxChallenge) {
      throw new RangeError("Enter a whole number from 1 to " + maxChallenge + ".");
    }
    // Begin with small denominators, then widen the search if the
    // candidates are too easy. Draw all bits even beyond Number precision.
    const draw = bits => {
      let n = 0n;
      for (let i = 0; i < bits; i += 32) {
        n = (n << 32n) + BigInt(Math.floor(random() * 2 ** 32));
      }
      return n % (1n << BigInt(bits));
    };
    let bits = Math.max(2, Math.floor(1.2 * length));
    const old = previous && inPeriod(previous);
    let candidate = null;
    for (let attempt = 0; attempt < 64; attempt++) {
      yield;
      const d = (1n << BigInt(bits)) + draw(bits);
      const z = element(draw(bits + 1) % d, 1n + draw(bits + 1) % (d - 1n), d);
      const result = yield* shortest(f, z, length);
      if (result.distance < length) {
        if (candidate && attempt >= 5) return candidate;
        bits = Math.min(2 * length + 8, bits + Math.max(1, length - result.distance));
        continue;
      }
      const seed = inPeriod(result.suffix);
      bits = Math.max(2, bits - (result.distance - length));
      if (old && equal(seed, old)) continue;
      // Prefer puzzles with a choice to make on the very first turn.
      if (attempt < 5 && (seed.v === 0n || choices(f, seed).length < 2)) continue;
      // Direct hits usually have shorter, easier-to-read coordinates.
      if (!candidate || seed.d < candidate.d) candidate = seed;
      if (length > 12 || result.distance === length || attempt >= 5) return candidate;
    }
    if (candidate) return candidate;
    throw new Error("Could not find a fresh seed. Try generating again.");
  }

  // Convert only for plotting or an explicitly approximate readout. Even when
  // both integers overflow binary64 their quotient can be near the origin.
  function toNumber(n, d) {
    const top = Number(n), bottom = Number(d);
    if (Number.isFinite(top) && Number.isFinite(bottom)) return top / bottom;
    if (!n) return 0;
    const numerator = (n < 0n ? -n : n).toString(), denominator = d.toString();
    const leading = s => Number(s.slice(0, 16)) / 10 ** (Math.min(16, s.length) - 1);
    const magnitude = leading(numerator) / leading(denominator);
    return (n < 0n ? -1 : 1) * Number(magnitude + "e" + (numerator.length - denominator.length));
  }

  function cartesian(f, z) {
    return {
      x: toNumber(2n * z.u + f.trace * z.v, 2n * z.d),
      y: z.v === 0n ? 0 : toNumber(z.v, z.d) * f.height,
    };
  }

  function coefficientAt(value, scale) {
    // Favor a simple fraction when it is indistinguishable at this zoom.
    for (const d of [1, 2, 3, 4, 5, 6, 8, 10, 12, 16]) {
      const n = Math.round(value * d);
      if (Math.abs(value - n / d) * scale <= 0.4) return fraction(BigInt(n), BigInt(d));
    }
    const digits = Math.min(16, Math.max(0, Math.ceil(Math.log10(scale * 2))));
    return parseFraction(value.toFixed(digits));
  }

  function seedAt(f, x, y, scale) {
    const v = y / f.height;
    return fromFractions(coefficientAt(x - f.shift * v, scale),
      coefficientAt(v, scale * Math.hypot(f.shift, f.height)));
  }

  function fractionText(n, d) {
    const r = fraction(n, d);
    return String(r.n) + (r.d === 1n ? "" : "/" + r.d);
  }

  function format(z, f, mode) {
    const cart = mode === "cartesian";
    const real = cart ? fraction(2n * z.u + f.trace * z.v, 2n * z.d) : fraction(z.u, z.d);
    const imag = fraction(z.v, z.d * (cart ? 1n + f.trace : 1n));
    const text = real.n ? fractionText(real.n, real.d).replace("-", "−") : "";
    if (!imag.n) return text || "0";
    const unit = cart ? (f.m === -1n ? "i" : "i√" + (-f.m)) : "ω";
    const n = imag.n < 0n ? -imag.n : imag.n;
    const term = (n === 1n ? "" : String(n)) + unit + (imag.d === 1n ? "" : "/" + imag.d);
    if (!text) return (imag.n < 0n ? "−" : "") + term;
    return text + (imag.n < 0n ? " − " : " + ") + term;
  }

  function approximate(f, z) {
    const { x, y } = cartesian(f, z);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return "";
    const fmt = n => (Math.abs(n) >= 1e7 || (n !== 0 && Math.abs(n) < 0.0001)
      ? n.toExponential(3) : n.toFixed(4)).replaceAll("-", "−");
    return "≈ " + fmt(x) + (y < 0 ? " − " : " + ") + fmt(Math.abs(y)) + "i";
  }

  function divisionText(f, move, mode) {
    const fmt = z => format(z, f, mode);
    const group = s => s.startsWith("−") || s.includes(" + ") || s.includes(" − ") ? "(" + s + ")" : s;
    const left = move.p === 1n ? fmt(move.a) : move.p + " · " + group(fmt(move.a));
    return left + " = " + group(fmt(move.q)) + " · " + group(fmt(move.b)) +
      (move.norm ? " − " + group(fmt(move.nextB)) : "");
  }

  const sub = index => String(index).replace(/\d/g, d => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]);
  return { element, parseFraction, parseCoordinates, equal, fieldFor, defaultSeed, subtract,
    multiply, divide, normNumerator, position, isCenter, choices, division, shortest,
    Game, challenge, maxChallenge, cartesian, seedAt, fractionText, format, approximate, divisionText, sub };
})();

if (typeof module !== "undefined" && module.exports) module.exports = DHMath;
