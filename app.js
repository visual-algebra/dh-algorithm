"use strict";

(() => {
  const M = DHMath;
  const el = id => document.getElementById(id);
  const checked = id => el(id).checked;
  const zName = i => "z" + M.sub(i);
  const name = (symbol, i) => symbol + M.sub(i);
  const centerName = i => name("q", i) + "/" + name("p", i);
  const fmt = z => M.format(z, game.field, output);
  const pair = (a, b) => "(" + fmt(a) + ", " + fmt(b) + ")";
  const count = k => k + (k === 1 ? " inversion" : " inversions");
  const norm = a => M.normNumerator(game.field, a);
  const initialField = M.fieldFor(-19n);
  let game = new M.Game(initialField, M.defaultSeed(initialField));
  let output = "lattice", review = null, placing = false, edit = null;
  let solutions = new Map();

  const previewMode = () => document.querySelector('input[name="preview"]:checked').value;

  function boardState() {
    const restricted = checked("restrict");
    return { game, review, placing, draft: edit?.value ?? null, restricted,
      preview: previewMode() !== "none", geometry: previewMode() === "geometry", fadeMoves: checked("fade-moves"), showArrows: checked("show-arrows"),
      highlight: checked("highlight"), hint: checked("hint") && solutions.get(game.point)?.hint,
      canPlay: !(game.final && restricted) && !placing && !edit && review === null };
  }

  const plot = new DHPlot(el("plane"), boardState(), {
    pick: onPlotPick, hover: showHover, enter: turnAction,
  });

  // Cache each position for Undo. A search for the initial score may still
  // be running when a player moves. Discard stale work after a restart.
  function solve() {
    const run = game, point = run.point;
    if (solutions.has(point)) return;
    solutions.set(point, null);
    const search = M.shortest(run.field, point);
    function resume() {
      if (game !== run) return;
      if (game.point !== point && game.seed !== point) {
        solutions.delete(point);
        return;
      }
      const start = performance.now();
      do {
        const result = search.next();
        if (result.done) {
          solutions.set(point, result.value);
          return;
        }
      } while (performance.now() - start < 9);
      setTimeout(() => {
        resume();
        if (game === run && solutions.get(point)) refreshBoard();
      }, 0);
    }
    resume();
  }

  function showHover(hit) {
    if (!el("geometry").hidden) InversionGeometry.display(hit?.geometry);
    el("plot-readout").hidden = !hit;
    if (!hit) return;
    const target = el("readout-value");
    if (hit.kind === "center") {
      writeCenter(target, centerName(game.moves.length), hit.value);
    } else setNotation(target, hit.label + " = " + fmt(hit.value));
    const next = el("readout-next");
    next.hidden = !hit.destination;
    if (hit.destination) {
      setNotation(next, zName(game.moves.length + 1) + " = " + fmt(hit.destination) +
        (hit.offscreen ? " (outside view)" : ""));
    }
    const note = { inside: "Inside the disk", outside: "Outside the disk", boundary: "On the circle" };
    el("readout-decimal").textContent = hit.kind === "center"
      ? (M.equal(hit.value, game.point) ? "Exact division" : note[hit.where]) +
          (hit.blocked ? " · Unavailable" : "")
      : output === "cartesian" ? M.approximate(game.field, hit.value) : "";
  }

  function writeCenter(target, label, c) {
    target.replaceChildren();
    if (label) target.append(label + " = ");
    if (c.d === 1n || output === "cartesian") {
      const value = document.createElement("span");
      setNotation(value, fmt(c));
      target.append(value);
    } else {
      const math = document.createElementNS("http://www.w3.org/1998/Math/MathML", "math");
      const numerator = fmt(M.element(c.u, c.v));
      math.innerHTML = '<mfrac><mtext>' + numerator + '</mtext><mn>' + c.d + '</mn></mfrac>';
      math.setAttribute("aria-label", "(" + numerator + ")/" + c.d);
      target.append(math);
    }
  }

  function createLegend() {
    const layers = el("layers"), select = el("denominator");
    layers.replaceChildren();
    select.replaceChildren();
    for (let p = 1; p <= Number(game.field.limit); p++) {
      const item = document.createElement("span");
      const circle = document.createElement("i");
      circle.className = "disk-key";
      circle.style.borderColor = layerColor(p);
      circle.style.backgroundColor = layerColor(p, .12);
      item.append(circle, p === 1 ? "Unit disks" : "1/" + p);
      layers.append(item);
      select.add(new Option(String(p), String(p)));
    }
  }

  function setInputs(z) {
    el("seed-u").value = M.fractionText(z.u, z.d);
    el("seed-v").value = M.fractionText(z.v, z.d);
  }

  function readSeed() {
    try {
      const value = M.parseCoordinates(el("seed-u").value, el("seed-v").value);
      edit = M.equal(value, game.seed) ? null : { value };
    } catch (error) {
      edit = { error: error.message };
    }
    review = null;
    placing = false;
    refreshBoard();
    renderHistory();
  }

  function refreshBoard() {
    el("geometry").hidden = previewMode() !== "geometry";
    const f = game.field;
    const root = f.m === -1n ? "<mi>i</mi>" : "<msqrt><mrow><mo>−</mo><mn>" + (-f.m) + "</mn></mrow></msqrt>";
    const omega = f.trace ? "<mfrac><mrow><mn>1</mn><mo>+</mo>" + root + "</mrow><mn>2</mn></mfrac>" : root;
    el("basis").innerHTML = `<math displaystyle="true"><msub><mi>R</mi><mn>−${-f.m}</mn></msub><mo>=</mo><mi>ℤ</mi><mo>+</mo><mi>ℤ</mi><mi>ω</mi><mo>,</mo><mspace width="1.1em"/><mi>ω</mi><mo>=</mo>${omega}</math>`;
    el("apply-seed").disabled = placing || !!edit?.error || (!edit && !game.moves.length);
    el("apply-seed").textContent = !edit && game.moves.length ? "Restart" : "Apply";
    el("seed-error").textContent = edit?.error ?? "";
    const seed = edit?.value ?? game.seed;
    const number = M.choices(f, seed).length;
    el("seed-position").textContent = M.isCenter(f, seed) ? "Disk center" :
      "Inside " + number + (number === 1 ? " disk" : " disks");
    el("seed-position").hidden = !!edit?.error;
    el("place-seed").setAttribute("aria-pressed", String(placing));
    el("place-label").textContent = placing ? "Cancel pick" : "Pick on plot";
    el("undo").disabled = !game.moves.length || placing || !!edit || review !== null;
    el("plane").setAttribute("aria-label", "Complex plane for m = " + String(f.m).replace("-", "−") +
      ". " + count(game.moves.length) + ".");
    const state = boardState();
    const k = game.moves.length;
    el("initial").textContent = solutions.get(game.seed)?.distance ?? "…";
    el("taken").textContent = k;
    el("remaining").textContent = solutions.get(game.point)?.distance ?? "…";
    el("exploring").hidden = state.restricted;
    el("active-key").hidden = !state.canPlay || !state.highlight || !!game.final;
    el("hint-key").hidden = !state.hint || !state.canPlay;
    el("start-key").hidden = el("end-key").hidden = (review ?? k - 1) < 0 && !(state.preview && state.canPlay);
    plot.setState(state);
    renderTurn(state);
  }

  function displayTurn(title, detail, action) {
    el("turn-title").textContent = title;
    setNotation(el("turn-detail"), detail);
    el("turn-action").textContent = action;
  }

  function idealResult() {
    const generator = game.final.nextA;
    const ring = "R₋" + M.sub(-game.field.m);
    return "(" + fmt(generator) + ")" +
      (norm(generator) === 1n ? " = " + ring : "");
  }

  function renderTurn(state) {
    const k = game.moves.length, choices = el("choices");
    choices.replaceChildren();
    el("ideal-result").hidden = true;
    el("turn-values").hidden = true;
    if (placing) {
      displayTurn("Place the seed", "Click the plot to set both lattice coordinates, then choose Apply.", "Cancel pick");
    } else if (edit) {
      displayTurn("Edit the starting point", "Apply the seed coordinates to start a new run.", "Cancel edit");
    } else if (review !== null) {
      const move = game.moves[review];
      displayTurn(move ? "Viewing inversion " + (review + 1) : "Viewing the seed",
        move ? centerName(review) + " = " + fmt(move.center) + " took " + zName(review) + " to " + zName(review + 1) + "." :
          "The initial point lies at " + fmt(game.seed) + ".", "Back to play");
    } else if (game.final) {
      const minimum = solutions.get(game.seed)?.distance;
      const general = game.moves.some(move => move.norm >= move.startNorm);
      const title = general ? "Disk center reached in exploration" :
        minimum === k && k ? "Optimal solution!" : "Disk center reached!";
      displayTurn(title, zName(k) + " = " + fmt(game.point) +
        " is a disk center. The Dedekind–Hasse algorithm ended with zero remainder. " +
        count(k) + " · " + (general ? "Minimum with decreasing norms " : "Minimum ") + (minimum ?? "…") + ".",
        !state.restricted ? "Enter center" : k ? "Restart" : "Pick a new seed");
      el("ideal-result").hidden = !checked("show-ideal");
      setNotation(el("ideal-result"), "I = " + pair(game.a, game.b) + " = " + idealResult());
    } else {
      const status = state.restricted ? "Choose a disk center" : "Explore general inversions";
      const values = el("turn-values");
      values.hidden = false;
      values.replaceChildren();
      const point = document.createElement("span");
      setNotation(point, zName(k) + " = " + fmt(game.point) + ",");
      values.append(point);
      appendText(values, "turn-norm", "N(b" + M.sub(k) + ") = " + norm(game.currentB));
      const instruction = !state.restricted ? "Choose any center." :
        state.highlight ? "Click a marked center." : "Choose a disk containing the point.";
      displayTurn(status, instruction, "Enter center");
      // Sort spatially, without giving away the smallest remainder.
      const coords = c => M.cartesian(game.field, c);
      const centers = [...game.available].sort((a, b) => coords(a).x - coords(b).x || coords(b).y - coords(a).y);
      for (const center of centers) {
        const optimal = state.hint && M.equal(state.hint, center);
        if (!state.highlight && !optimal) continue;
        const button = document.createElement("button");
        button.className = "choice" + (optimal ? " best" : "");
        writeCenter(button, "", center);
        button.setAttribute("aria-label", (optimal ? "Optimal center " : "Center ") + fmt(center));
        if (optimal) button.title = "An optimal move";
        const preview = () => plot.setHover({ kind: "center", value: center, where: "inside" });
        button.addEventListener("mouseenter", preview);
        button.addEventListener("focus", preview);
        button.addEventListener("mouseleave", () => plot.setHover(null));
        button.addEventListener("blur", () => plot.setHover(null));
        button.addEventListener("click", () => commit(center));
        choices.append(button);
      }
    }
  }

  // Keep prose and operators wrappable. Typeset each fractional or radical
  // term from the exact formatter as a native MathML expression.
  function setNotation(target, text) {
    target.replaceChildren();
    const terms = /(\d*)(i√(\d+)|ω|i)(?:\/(\d+))?|(\d+)\/(\d+)/g;
    let offset = 0;
    for (const match of text.matchAll(terms)) {
      const [, scalar, unit, radicand, unitDenominator, integer, integerDenominator] = match;
      const coefficient = integer ?? scalar;
      const denominator = integerDenominator ?? unitDenominator;
      if (!radicand && !denominator) continue;
      target.append(text.slice(offset, match.index));
      const math = document.createElementNS("http://www.w3.org/1998/Math/MathML", "math");
      let numerator = coefficient ? "<mn>" + coefficient + "</mn>" : "";
      if (unit) numerator += "<mi>" + (radicand ? "i" : unit) + "</mi>";
      if (radicand) numerator += "<msqrt><mn>" + radicand + "</mn></msqrt>";
      math.innerHTML = denominator ? "<mfrac><mrow>" + numerator + "</mrow><mn>" + denominator + "</mn></mfrac>" : numerator;
      target.append(math);
      offset = match.index + match[0].length;
    }
    target.append(text.slice(offset));
  }

  function appendText(parent, className, text) {
    const span = document.createElement("span");
    span.className = className;
    if (className === "entry-math") setNotation(span, text);
    else span.textContent = text;
    parent.append(span);
  }

  function appendValue(row, name, value) {
    appendText(row, "entry-math", name + " = " + fmt(value));
    if (output === "cartesian") {
      const approx = M.approximate(game.field, value);
      if (approx) appendText(row, "entry-approx", approx);
    }
  }

  function renderHistory(scrollToLast = false) {
    const list = el("history-list");
    const scroll = list.scrollTop, focused = document.activeElement?.closest(".history-row")?.dataset.move;
    const atEnd = list.scrollHeight - list.clientHeight - scroll <= 2;
    const fragment = document.createDocumentFragment();
    const selected = review ?? game.moves.length - 1;
    const ideals = checked("show-ideal"), divisions = checked("show-division");
    function entry(index, title, b) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "history-row";
      row.dataset.move = String(index);
      row.setAttribute("aria-pressed", String(index === selected));
      const head = document.createElement("span");
      head.className = "history-line";
      appendText(head, "entry-label", title);
      appendText(head, "norm", "N(b" + M.sub(index + 1) + ") = " + norm(b));
      row.append(head);
      fragment.append(row);
      return row;
    }
    function showIdeal(row, a, b) {
      if (!ideals) return;
      const line = document.createElement("span");
      line.className = "history-line ideal-line";
      appendText(line, "entry-math", "I = " + (b ? pair(a, b) : idealResult()));
      appendText(line, "norm", "N(I) = " + game.idealNorm);
      row.append(line);
    }
    function showDivision(row, i, move) {
      if (checked("show-q")) {
        const center = document.createElement("span");
        center.className = "entry-math";
        writeCenter(center, centerName(i), move.center);
        row.append(center);
        if (output === "cartesian") appendText(row, "entry-approx", M.approximate(game.field, move.center));
      }
      if (checked("show-z") && move.after) appendValue(row, zName(i + 1), move.after);
      if (divisions) {
        appendText(row, "entry-division-label", "p" + M.sub(i) + "a" + M.sub(i) + " = q" + M.sub(i) +
          "b" + M.sub(i) + (move.norm ? " − b" + M.sub(i + 1) : ""));
        appendText(row, "entry-math", M.divisionText(game.field, move, output));
        const coefficients = document.createElement("span");
        coefficients.className = "coefficients";
        appendText(coefficients, "entry-math", name("s", i) + " = " + fmt(move.s) + ",");
        appendText(coefficients, "entry-math", name("t", i) + " = " + fmt(move.t));
        row.append(coefficients);
        appendText(row, "entry-math", name("a", i + 1) + " = " + fmt(move.nextA));
      }
      showIdeal(row, move.nextA, move.norm ? move.nextB : null);
    }
    const seed = entry(-1, "Starting point", game.b);
    if (checked("show-z")) appendValue(seed, "z₀", game.seed);
    if (divisions) appendText(seed, "entry-math", "a₀ = " + fmt(game.a) + ",  b₀ = " + fmt(game.b));
    showIdeal(seed, game.a, game.b);
    game.moves.forEach((move, i) => {
      const row = entry(i, "Inversion " + (i + 1), move.nextB);
      if (move.norm >= move.startNorm) {
        appendText(row, "general", move.norm === move.startNorm ? "Boundary · norm unchanged" : "Outside · norm increased");
      }
      showDivision(row, i, move);
    });
    if (game.final) {
      const i = game.moves.length;
      const final = document.createElement("div");
      final.className = "history-row exact";
      const head = document.createElement("span");
      head.className = "history-line";
      appendText(head, "entry-label", "Exact division");
      appendText(head, "norm", "N(b" + M.sub(i + 1) + ") = 0");
      final.append(head);
      showDivision(final, i, game.final);
      fragment.append(final);
    }
    list.replaceChildren(fragment);
    list.scrollTop = scrollToLast || (atEnd && review === null) ? list.scrollHeight : scroll;
    if (focused !== undefined) list.querySelector('[data-move="' + focused + '"]')?.focus({ preventScroll: true });
  }

  function refreshRun() {
    solve();
    refreshBoard();
    renderHistory(true);
    plot.showPoint(game.point);
  }

  function resetRun(field, seed) {
    game = new M.Game(field, seed);
    solutions = new Map();
    placing = false;
    edit = null;
    review = null;
    setInputs(seed);
    createLegend();
    refreshRun();
  }

  function commit(center) {
    if (!boardState().canPlay) return false;
    try {
      game.play(center, checked("restrict"));
    } catch (error) {
      if (!el("quotient-dialog").open) el("turn-detail").textContent = error.message;
      el("quotient-error").textContent = error.message;
      return false;
    }
    refreshRun();
    return true;
  }

  function undo() {
    game.undo();
    review = null;
    refreshRun();
  }

  function onPlotPick(hit) {
    if (placing && hit?.kind === "seed") {
      setInputs(hit.value);
      readSeed();
      if (window.matchMedia("(max-width: 750px)").matches) el("seed-form").scrollIntoView({ block: "nearest" });
      return;
    }
    if (hit?.kind === "center") commit(hit.value);
    else if (hit?.kind !== "point" && boardState().canPlay) {
      el("turn-detail").textContent = "Click a disk center, or use Enter center to type its coordinates.";
    }
  }

  function turnAction() {
    if (placing || edit || review !== null) {
      placing = false;
      edit = null;
      review = null;
      setInputs(game.seed);
      refreshRun();
    } else if (game.final && checked("restrict")) {
      if (game.moves.length) resetRun(game.field, game.seed);
      else el("place-seed").click();
    } else {
      el("denominator").value = "1";
      el("quotient-u").value = "";
      el("quotient-v").value = "0";
      el("quotient-error").textContent = "";
      el("quotient-dialog").showModal();
      el("quotient-u").focus();
    }
  }

  const challengeDialog = el("challenge-dialog");
  const lengthInput = el("challenge-length");
  lengthInput.max = String(M.maxChallenge);
  el("challenge-range").textContent = "Choose a whole number from 1 to " + M.maxChallenge + ".";
  el("new-challenge").addEventListener("click", () => {
    el("challenge-description").textContent = "Generate a seed in R₋" + M.sub(-game.field.m) +
      " whose shortest reducing route takes exactly this many inversions. The final exact division is automatic.";
    el("challenge-error").textContent = "";
    challengeDialog.showModal();
    lengthInput.focus();
    lengthInput.select();
  });

  let challengeFrame;
  function challengeBusy(busy) {
    el("challenge-start").disabled = lengthInput.disabled = busy;
    el("challenge-status").textContent = busy ? "Finding a seed…" : "";
  }
  challengeDialog.addEventListener("close", () => {
    cancelAnimationFrame(challengeFrame);
    challengeBusy(false);
  });
  el("challenge-cancel").addEventListener("click", () => challengeDialog.close());
  el("challenge-form").addEventListener("submit", event => {
    event.preventDefault();
    if (lengthInput.disabled) return;
    const search = M.challenge(game.field, lengthInput.valueAsNumber, game.seed);
    el("challenge-error").textContent = "";
    challengeBusy(true);
    function resume() {
      if (!challengeDialog.open) return;
      const start = performance.now();
      try {
        do {
          const result = search.next();
          if (result.done) {
            challengeDialog.close();
            resetRun(game.field, result.value);
            plot.resetView();
            if (window.matchMedia("(max-width: 750px)").matches) {
              el("plane").closest(".board").scrollIntoView({ block: "start" });
            }
            return;
          }
        } while (performance.now() - start < 9);
        challengeFrame = requestAnimationFrame(resume);
      } catch (error) {
        challengeBusy(false);
        el("challenge-error").textContent = error.message;
      }
    }
    challengeFrame = requestAnimationFrame(resume);
  });

  el("turn-action").addEventListener("click", turnAction);
  el("undo").addEventListener("click", undo);
  for (const input of document.querySelectorAll('input[name="preview"]')) {
    input.addEventListener("change", refreshBoard);
  }
  for (const id of ["fade-moves", "show-arrows", "restrict", "highlight", "hint"]) {
    el(id).addEventListener("change", refreshBoard);
  }
  el("quotient-form").addEventListener("submit", event => {
    event.preventDefault();
    try {
      const q = M.parseCoordinates(el("quotient-u").value, el("quotient-v").value);
      const p = BigInt(el("denominator").value);
      if (q.d !== 1n) throw new Error("The numerator needs two integer coefficients.");
      const center = M.element(q.u, q.v, p);
      if (center.d !== p || !M.isCenter(game.field, center)) {
        throw new Error("This row is omitted. Choose v relatively prime to p.");
      }
      if (commit(center)) el("quotient-dialog").close();
    } catch (error) { el("quotient-error").textContent = error.message; }
  });
  el("place-seed").addEventListener("click", () => {
    placing = !placing;
    review = null;
    refreshBoard();
    renderHistory();
    if (placing) {
      if (window.matchMedia("(max-width: 750px)").matches) el("plane").scrollIntoView({ block: "center" });
      el("plane").focus({ preventScroll: true });
    }
  });
  for (const id of ["seed-u", "seed-v"]) el(id).addEventListener("input", readSeed);
  el("seed-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!el("apply-seed").disabled) resetRun(game.field, edit?.value ?? game.seed);
  });

  el("history-list").addEventListener("click", event => {
    const row = event.target.closest("button[data-move]");
    if (!row || placing || edit) return;
    const index = Number(row.dataset.move);
    review = index === game.moves.length - 1 ? null : index;
    refreshBoard();
    renderHistory();
    plot.showPoint(index === -1 ? game.seed : game.moves[index].after ?? game.moves[index].before);
  });
  for (const id of ["show-q", "show-z", "show-division", "show-ideal"]) {
    el(id).addEventListener("change", () => { renderHistory(); refreshBoard(); });
  }
  for (const input of document.querySelectorAll('[name="output"]')) input.addEventListener("change", () => {
    output = input.value;
    refreshBoard();
    renderHistory();
  });

  el("field").addEventListener("change", () => {
    const field = M.fieldFor(BigInt(el("field").value));
    resetRun(field, M.defaultSeed(field));
  });

  el("zoom-in").addEventListener("click", () => plot.zoom(1.5));
  el("zoom-out").addEventListener("click", () => plot.zoom(1 / 1.5));
  el("reset-view").addEventListener("click", () => plot.resetView());
  el("open-guide").addEventListener("click", () => el("guide-dialog").showModal());
  for (const button of document.querySelectorAll(".close-dialog")) {
    button.addEventListener("click", () => button.closest("dialog").close());
  }
  el("open-bounds").addEventListener("click", () => {
    const box = plot.layout();
    const values = { xmin: box.xMin, xmax: box.xMax, ymin: box.yMin, ymax: box.yMax };
    for (const [id, value] of Object.entries(values)) el(id).value = String(Number(value.toPrecision(13)));
    el("bounds-error").textContent = "";
    el("bounds-dialog").showModal();
  });
  el("bounds-form").addEventListener("submit", event => {
    event.preventDefault();
    const bounds = ["xmin", "xmax", "ymin", "ymax"].map(id => el(id).valueAsNumber);
    const [xMin, xMax, yMin, yMax] = bounds;
    if (bounds.some(value => !Number.isFinite(value) || Math.abs(value) > 1e9)) {
      el("bounds-error").textContent = "Each coordinate must be between −1 billion and 1 billion.";
    } else if (xMax - xMin < 0.0001 || yMax - yMin < 0.0001) {
      el("bounds-error").textContent = "Each maximum must exceed its minimum by at least 0.0001.";
    } else {
      plot.setBounds(...bounds);
      el("bounds-dialog").close();
    }
  });
  resetRun(initialField, game.seed);
})();
