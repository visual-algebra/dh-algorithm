"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const M = require("../math.js");
const { fieldFor, element: e, equal, multiply, subtract, choices, isCenter, Game } = M;
const rings = [-1n, -2n, -3n, -7n, -11n, -19n, -43n, -67n, -163n];
const halfOmega = e(0n, 1n, 2n);
const plus = (a, b) => e(a.u + b.u, a.v + b.v);
const start = f => new Game(f, M.defaultSeed(f));
function solve(f, z) {
  return finish(M.shortest(f, z));
}

test("Nine rings and the Minkowski covers, including composite layers", () => {
  assert.deepEqual(rings.map(m => fieldFor(m).limit), [1n,1n,1n,1n,1n,2n,3n,4n,7n]);
  assert.throws(() => fieldFor(-5n));
  const f = fieldFor(-163n);
  assert.ok(isCenter(f, e(-3n, -5n, 6n)));
  assert.ok(!isCenter(f, e(1n, -2n, 6n)));
  assert.ok(!isCenter(f, e(1n, 0n, 2n)));
  assert.ok(!isCenter(f, e(1n, 1n, 8n)));
  assert.ok(!isCenter(fieldFor(-1n), halfOmega));
});

test("The two manuscript routes keep the original pairs and end with generator 1", () => {
  for (const m of [-19n, -43n]) {
    const g = start(fieldFor(m)), small = m === -19n;
    const one = g.play(halfOmega);
    assert.deepEqual(one.nextA, small ? e(1n,2n) : e(-3n,2n));
    assert.deepEqual(one.nextB, small ? e(4n) : e(4n,1n));
    assert.deepEqual(one.endCenter, e(-1n,1n,2n));
    assert.deepEqual(one.after, small ? e(1n,2n,4n) : e(7n,11n,31n));
    const two = g.play(e(1n, 1n, small ? 2n : 3n));
    assert.deepEqual(two.nextA, e(0n,1n));
    assert.deepEqual(two.nextB, e(2n));
    assert.deepEqual(g.point, halfOmega);
    assert.equal(g.moves.length, 2);
    assert.deepEqual([one.startNorm, one.norm, two.norm, g.final.norm],
      small ? [36n,16n,4n,0n] : [81n,31n,4n,0n]);
    assert.deepEqual(g.final.nextA, e(1n));
    assert.equal(g.final.after, null);
    g.undo();
    assert.ok(!g.final);
    assert.deepEqual(g.point, one.after);
    assert.equal(solve(g.field, g.point).distance, 1);
  }
});

test("An exact division is automatic and takes zero inversions, even at the seed", () => {
  for (const z of [e(0n), e(-3n, 7n), halfOmega]) {
    const f = fieldFor(-19n), g = new Game(f, z);
    assert.equal(g.moves.length, 0);
    assert.equal(g.final.norm, 0n);
    assert.deepEqual(solve(f, z), { distance: 0, hint: null });
    assert.throws(() => g.play(z, false), /exact/);
    assert.throws(() => g.play(e(12n)));
    g.play(e(12n), false);
    g.undo();
    assert.ok(g.final);
  }
});

test("Boundary and exterior inversions require exploration and preserve or increase the norm", () => {
  const f = fieldFor(-43n), g = start(f);
  g.play(halfOmega);
  assert.equal(M.position(f, g.point, halfOmega), "boundary");
  assert.throws(() => g.play(halfOmega), /circle/);
  assert.equal(g.moves.length, 1);
  const boundary = g.play(halfOmega, false);
  assert.equal(boundary.norm, 31n);
  assert.equal(M.position(f, g.point, boundary.endCenter), "boundary");
  g.undo();
  assert.throws(() => g.play(e(0n)), /outside/);
  const outside = g.play(e(0n), false);
  assert.ok(outside.norm > outside.startNorm);
  assert.equal(M.position(f, g.point, outside.endCenter), "inside");
  assert.throws(() => g.play(e(1n, 0n, 2n), false), /cover/);
  assert.ok(g.final || g.available.length > 0);
});

test("All nine puzzles have the expected shortest paths, including the shortcut at −19", () => {
  const minima = [1,2,2,2,1,1,2,2,2];
  for (const [i,m] of rings.entries()) {
    const f = fieldFor(m), g = start(f);
    for (let n = minima[i]; n > 0; n--) {
      const { distance, hint } = solve(f, g.point);
      assert.equal(distance, n);
      assert.ok(g.available.some(c => equal(c, hint)));
      if (m === -19n) assert.deepEqual(hint, e(-1n,1n,2n));
      const move = g.play(hint);
      assert.ok(move.norm < move.startNorm);
      assert.equal(M.position(f, g.point, move.endCenter), "outside");
    }
    assert.ok(g.final);
  }
});

test("At −67 the smallest next remainder costs an extra inversion", () => {
  const f = fieldFor(-67n), g = start(f);
  const routes = g.available.map(c => {
    const move = g.play(c);
    const length = 1 + solve(f, g.point).distance;
    g.undo();
    return [move.norm, length];
  });
  assert.deepEqual(routes, [[103n,3], [116n,2], [157n,3]]);
  assert.deepEqual(solve(f, g.point).hint, e(0n,1n,3n));
});

test("Bézout, inverse identities, and the ideal hold across every retained residue class", () => {
  for (const m of rings) {
    const f = fieldFor(m);
    for (let p = 1n; p <= f.limit; p++) {
      for (let v = -p; v <= p; v++) for (let u = -p; u <= p; u++) {
        const c = e(u,v,p);
        if (!isCenter(f,c) || c.d !== p) continue;
        const a = e(3n,-5n), b = e(2n,6n);
        const move = M.division(f,a,b,c);
        const { s, q, t, nextA, nextB } = move;
        assert.deepEqual(plus(multiply(f,s,q), multiply(f,t,e(p))), e(1n));
        assert.deepEqual(subtract(multiply(f,q,nextA), multiply(f,t,nextB)), a);
        assert.deepEqual(plus(multiply(f,e(p),nextA), multiply(f,s,nextB)), b);
        assert.equal(move.endCenter.d, p);
      }
    }
  }
});

test("Exact decimals and strict comparisons are independent of plotting precision", () => {
  const f = fieldFor(-19n), zero = e(0n);
  assert.deepEqual(M.parseCoordinates("−1/3", ".500"), e(-2n,3n,6n));
  assert.throws(() => M.parseCoordinates("1/0", "1"));
  const d = 10n ** 45n;
  assert.ok(choices(f, e(d - 1n,0n,d)).some(c => equal(c,zero)));
  assert.ok(!choices(f, e(d + 1n,0n,d)).some(c => equal(c,zero)));
  assert.ok(!choices(f, e(1n)).some(c => equal(c,zero)));
});

// Independent bounded scan and unmerged search as a check on row bounds
// and the solver's symmetry reduction.
test("Small rational seeds agree with exhaustive enumeration in all nine rings", () => {
  for (const m of rings) {
    const f = fieldFor(m);
    function brute(z, depth) {
      if (isCenter(f, z)) return 0;
      if (!depth) return Infinity;
      let best = Infinity;
      for (const c of choices(f, z)) {
        const g = new Game(f, z);
        g.play(c);
        best = Math.min(best, 1 + brute(g.point, depth - 1));
      }
      return best;
    }
    for (let u = -2n; u <= 2n; u++) for (let v = 0n; v < 4n; v++) {
      const z = e(u, v, 5n);
      const available = choices(f,z);
      assert.ok(available.length > 0);
      let total = 0;
      for (let p = 1n; p <= f.limit; p++) {
        for (let x = -p - 2n; x <= p + 2n; x++) for (let y = -2n; y <= p + 2n; y++) {
          const center = e(x,y,p);
          if (center.d !== p || !isCenter(f,center)) continue;
          if (M.position(f,z,center) !== "inside") continue;
          total++;
          assert.ok(available.some(c => equal(c,center)));
        }
      }
      assert.equal(total, available.length);
      const { distance } = solve(f,z);
      assert.equal(brute(z,distance), distance);
    }
  }
});

function finish(search) {
  let r;
  do { r = search.next(); } while (!r.done);
  return r.value;
}

test("The ideal index stays fixed through exploration, reductions and exact division", () => {
  // In the Gaussian opening the generated ideal is proper, of index 5.
  assert.equal(start(fieldFor(-1n)).idealNorm, 5n);
  for (const m of rings) {
    const f = fieldFor(m);
    for (const seed of [M.defaultSeed(f), e(0n), e(4n,-3n,11n), e(-3n,2n,7n)]) {
      const g = new Game(f, seed), index = g.idealNorm;
      g.play(e(5n,1n), false);
      while (!g.final) {
        assert.equal(g.idealNorm, index);
        g.play(g.available[0]);
      }
      assert.equal(M.normNumerator(f,g.final.nextA), index);
      assert.equal(g.idealNorm, index);
    }
  }
});

test("New challenges have the requested minimum in every ring and do not repeat the seed", () => {
  let state = 142;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  for (const m of rings) {
    const f = fieldFor(m);
    let previous = M.defaultSeed(f);
    for (const n of [1, 2, 5, 5, 10, 15]) {
      const seed = finish(M.challenge(f, n, previous, random));
      assert.ok(!equal(seed, previous));
      const g = new Game(f, seed);
      for (let k = n; k > 0; k--) {
        const { distance, hint } = solve(f, g.point);
        assert.equal(distance, k);
        g.play(hint);
      }
      assert.equal(g.final.norm, 0n);
      previous = seed;
    }
  }
  const f = fieldFor(-19n);
  const z = finish(M.challenge(f, M.maxChallenge, null, random));
  assert.equal(solve(f,z).distance, M.maxChallenge);
  for (const n of [0, -1, 1.5, NaN, Infinity, M.maxChallenge + 1]) {
    assert.throws(() => finish(M.challenge(f,n)), RangeError);
  }
});

test("An inversion preview matches the next move without mutating the run", () => {
  for (const m of rings) {
    const f = fieldFor(m), g = start(f);
    for (const center of [...g.available, e(5n)]) {
      const preview = M.division(f, g.currentA, g.currentB, center);
      assert.equal(g.moves.length, 0);
      assert.deepEqual(g.point, g.seed);
      assert.deepEqual(g.play(center, false).after, preview.after);
      g.undo();
    }
  }
});
