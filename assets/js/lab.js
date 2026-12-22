// The experiment on the ResNet page: trains two networks side by side.
(function () {
  'use strict';
  const { Net, spirals } = window.Solution2;
  const STEPS = 400;
  const GRID = 48;
  const FRAME_MS = 12;
  const COLORS = { zero: [42, 20, 200], one: [217, 116, 0] };

  const $ = (id) => document.getElementById(id);
  const data = spirals(160, 7);
  const cells = new Float32Array(GRID * GRID * 2);
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      cells[2 * (r * GRID + c)] = ((c + 0.5) / GRID) * 2.2 - 1.1;
      cells[2 * (r * GRID + c) + 1] = ((r + 0.5) / GRID) * 2.2 - 1.1;
    }
  }
  const small = document.createElement('canvas');
  small.width = small.height = GRID;

  const canvases = [$('map-1'), $('map-2')];
  const readouts = [$('error-1'), $('error-2')];
  const chart = $('chart');
  const trainButton = $('train');
  let seed = 1;
  let nets, history, running = false, frame = 0, picked = null;

  const depth = () => Number(document.querySelector('input[name="depth"]:checked').value);
  const percent = (v) => Math.round(v * 100) + '%';

  function reset() {
    nets = [false, true].map((shortcut) => new Net({ depth: depth(), shortcut, seed }));
    history = [[], []];
    picked = null;
    $('result').textContent = '';
    drawMaps();
    drawChart();
  }

  function drawMap(k) {
    const canvas = canvases[k];
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, size, size);
    if (nets[k].steps > 0) {
      const logits = nets[k].predict(cells, GRID * GRID);
      const sctx = small.getContext('2d');
      const image = sctx.createImageData(GRID, GRID);
      for (let i = 0; i < logits.length; i++) {
        const p = 1 / (1 + Math.exp(-logits[i]));
        const color = p > 0.5 ? COLORS.one : COLORS.zero;
        const strength = 0.4 * Math.abs(p - 0.5) * 2;
        for (let c = 0; c < 3; c++) image.data[4 * i + c] = 255 + (color[c] - 255) * strength;
        image.data[4 * i + 3] = 255;
      }
      sctx.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(small, 0, 0, size, size);
    }
    for (let i = 0; i < data.count; i++) {
      ctx.beginPath();
      ctx.arc(((data.x[2 * i] + 1.1) / 2.2) * size, ((data.x[2 * i + 1] + 1.1) / 2.2) * size, 7, 0, 7);
      ctx.fillStyle = `rgb(${data.y[i] ? COLORS.one : COLORS.zero})`;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
  }

  function drawMaps() {
    drawMap(0);
    drawMap(1);
    readouts.forEach((el, k) => {
      const h = history[k];
      el.textContent = h.length ? percent(h[h.length - 1]) : '–';
    });
  }

  const NS = 'http://www.w3.org/2000/svg';
  function add(parent, tag, attributes, text) {
    const el = document.createElementNS(NS, tag);
    for (const name in attributes) el.setAttribute(name, attributes[name]);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  }

  const box = { left: 44, right: 14, top: 12, bottom: 30, height: 240 };
  const xAt = (step, w) => box.left + ((step - 1) / (STEPS - 1)) * (w - box.left - box.right);
  let top = 0.6;
  const yAt = (error) => box.top + (1 - error / top) * (box.height - box.top - box.bottom);

  function drawChart() {
    const w = chart.clientWidth;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${box.height}`);
    top = Math.max(0.6, Math.ceil(Math.max(0, ...history.flat()) * 5) / 5);
    for (let v = 0; v < top + 0.01; v += 0.2) {
      add(svg, 'line', { class: 'grid', x1: box.left, x2: w - box.right, y1: yAt(v), y2: yAt(v) });
      add(svg, 'text', { x: box.left - 8, y: yAt(v) + 5, 'text-anchor': 'end' }, percent(v));
    }
    for (const s of [1, 100, 200, 300, 400]) {
      add(svg, 'text', { x: xAt(s, w), y: box.height - 6, 'text-anchor': s === 400 ? 'end' : 'middle' }, s);
    }
    history.forEach((h, k) => {
      if (!h.length) return;
      const points = h.map((v, i) => `${xAt(i + 1, w).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
      add(svg, 'polyline', { class: k ? 'two' : 'one', points });
    });
    const old = chart.firstChild;
    if (old) old.replaceWith(svg);
    else chart.append(svg);
    drawPick();
  }

  // Crosshair and readout, shared by the pointer and the arrow keys.
  function drawPick() {
    const svg = chart.firstChild;
    const before = svg.querySelector('.pick-step');
    if (before) before.remove();
    if (picked === null || !history[0][picked - 1] && history[0][picked - 1] !== 0) return;
    const w = chart.clientWidth;
    const x = xAt(picked, w);
    const g = add(svg, 'g', { class: 'pick-step' });
    add(g, 'line', { x1: x, x2: x, y1: box.top, y2: box.height - box.bottom });
    history.forEach((h, k) => add(g, 'circle', { class: k ? 'two' : 'one', cx: x, cy: yAt(h[picked - 1]), r: 5 }));
    const tipWidth = 178;
    const tx = x + 12 + tipWidth > w ? x - 12 - tipWidth : x + 12;
    add(g, 'rect', { x: Math.max(0, tx), y: box.top, width: tipWidth, height: 74, rx: 4 });
    add(g, 'text', { x: Math.max(0, tx) + 12, y: box.top + 21 }, `Step ${picked}`);
    history.forEach((h, k) => {
      const y = box.top + 42 + 20 * k;
      add(g, 'line', { class: k ? 'two' : 'one', x1: Math.max(0, tx) + 12, x2: Math.max(0, tx) + 26, y1: y - 5, y2: y - 5 });
      add(g, 'text', { x: Math.max(0, tx) + 34, y }, `${percent(h[picked - 1])} ${k ? 'with shortcuts' : 'stacked'}`);
    });
  }

  function pick(step) {
    if (!history[0].length) return;
    picked = Math.max(1, Math.min(history[0].length, step));
    drawPick();
  }

  chart.addEventListener('pointermove', (e) => {
    const r = chart.getBoundingClientRect();
    const share = (e.clientX - r.left - box.left) / (r.width - box.left - box.right);
    pick(Math.round(1 + share * (STEPS - 1)));
  });
  const unpick = () => { picked = null; drawPick(); };
  chart.addEventListener('pointerleave', unpick);
  chart.addEventListener('blur', unpick);
  chart.addEventListener('keydown', (e) => {
    const move = { ArrowLeft: -10, ArrowRight: 10 }[e.key];
    if (!move) return;
    e.preventDefault();
    pick((picked || history[0].length) + move);
    if (picked) $('result').textContent = `Step ${picked}: stacked ${percent(history[0][picked - 1])}, with shortcuts ${percent(history[1][picked - 1])}`;
  });

  function fillTable() {
    const table = document.createElement('table');
    const row = (values, tag) => {
      const tr = table.insertRow();
      for (const v of values) {
        const cell = document.createElement(tag);
        cell.textContent = v;
        tr.append(cell);
      }
    };
    row(['Step', 'Stacked', 'With shortcuts'], 'th');
    for (const s of [1, 50, 100, 200, 300, 400]) {
      if (history[0].length >= s) row([s, percent(history[0][s - 1]), percent(history[1][s - 1])], 'td');
    }
    $('table').replaceChildren(table);
  }

  function setRunning(on) {
    running = on;
    const done = nets[0].steps >= STEPS;
    trainButton.textContent = on ? 'Pause' : done ? 'Train again' : nets[0].steps ? 'Continue' : 'Train both';
    if (!on) fillTable();
  }

  function tick() {
    if (!running) return;
    const start = performance.now();
    do {
      nets.forEach((net, k) => history[k].push(net.step(data).error));
    } while (nets[0].steps < STEPS && performance.now() - start < FRAME_MS);
    const done = nets[0].steps >= STEPS;
    if (done || frame++ % 5 === 0) {
      drawMaps();
      drawChart();
    }
    if (done) {
      setRunning(false);
      const [a, b] = history.map((h) => percent(h[h.length - 1]));
      $('result').textContent = `Finished. Stacked network: ${a} of points wrong. With shortcuts: ${b}.`;
    } else {
      requestAnimationFrame(tick);
    }
  }

  function start() {
    if (running) return;
    setRunning(true);
    requestAnimationFrame(tick);
  }

  trainButton.addEventListener('click', () => {
    if (running) { setRunning(false); drawMaps(); drawChart(); return; }
    if (nets[0].steps >= STEPS) reset();
    start();
  });
  $('reseed').addEventListener('click', () => { seed++; reset(); start(); });
  document.querySelectorAll('input[name="depth"]').forEach((el) => el.addEventListener('change', () => { reset(); start(); }));
  new ResizeObserver(drawChart).observe(chart);

  reset();
  fillTable();
})();
