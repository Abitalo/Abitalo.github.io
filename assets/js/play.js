(function () {
  'use strict';

  const WIDTH = 48;
  const HEIGHT = 84;
  const MAX_LAYERS = 20;
  const POSITIVE = [19, 0, 152];
  const NEGATIVE = [200, 50, 31];
  const FLOOR = 1e-36; // smallest strength the chart draws

  const $ = (id) => document.getElementById(id);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const defaults = () => ({
    shortcuts: Array(12).fill(true),
    relu: 'before',
    size: 0.3,
    seed: 49,
  });
  let state = defaults();
  let image;       // the TARDIS, as numbers
  let layers = []; // the latest result from Network.run
  let cells = [];  // one per picture in the stack: { canvas, shown, wire, value }
  const result = { canvas: $('result'), shown: new Float32Array(WIDTH * HEIGHT) };

  // ---- Text ----

  function percent(value) {
    const p = value * 100;
    if (p === 0) return '0%';
    if (p < 0.01) return '<0.01%';
    if (p < 1) return p.toFixed(2) + '%';
    if (p < 10) return p.toFixed(1) + '%';
    return p < 1e5 ? Math.round(p).toLocaleString('en') + '%' : '>100,000%';
  }

  const plural = (n) => n + (n === 1 ? ' layer' : ' layers');

  function verdict(last) {
    if (last.signal < 0.05) return 'It’s gone. Almost nothing got through.';
    if (last.likeness < 0.6) {
      return state.shortcuts.includes(false)
        ? 'Something got through, but it isn’t a TARDIS any more.'
        : 'It’s in there somewhere, but the layers have drowned it out.';
    }
    if (last.signal > 5) return 'It’s still a TARDIS, but far too loud.';
    if (last.signal < 0.4) return 'It’s fading. You can just about see it.';
    return last.likeness < 0.85 ? 'It made it, a little worse for wear.' : 'It made it through.';
  }

  function equation() {
    const depth = state.shortcuts.length;
    const lastOff = state.shortcuts.lastIndexOf(false);
    const rough = state.relu === 'after'
      ? ' The ReLU after each add clips the result, so read this as approximate.' : '';
    if (lastOff === -1) {
      return [`x_{${depth}} = x_0 + \\sum_{i=0}^{${depth - 1}} F(x_i, W_i)`,
        'Equation 5 of the note. The input x₀ is still there, added to everything the layers did.' + rough];
    }
    if (!state.shortcuts.includes(true)) {
      return [`x_{${depth}} = \\Big(\\prod_{i=0}^{${depth - 1}} W_i\\Big)\\, x_0`,
        'Equation 6 of the note: a plain network, leaving out the ReLUs. The input is multiplied by every layer’s weights, so small weights shrink it again and again.'];
    }
    const sum = lastOff === depth - 1 ? ''
      : ` + \\sum_{i=${lastOff + 1}}^{${depth - 1}} F(x_i, W_i)`;
    return [`x_{${depth}} = F(x_{${lastOff}}, W_{${lastOff}})${sum}`,
      `The sum only reaches back to layer ${lastOff + 1}, the last one without a shortcut. The picture had to go through that layer’s weights to get any further.` + rough];
  }

  // ---- Pictures ----

  function paint({ canvas, shown }) {
    const context = canvas.getContext('2d');
    const data = context.createImageData(WIDTH, HEIGHT);
    for (let i = 0; i < shown.length; i++) {
      const colour = shown[i] < 0 ? NEGATIVE : POSITIVE;
      const amount = Math.min(1, Math.abs(shown[i]));
      for (let c = 0; c < 3; c++) data.data[i * 4 + c] = 255 + (colour[c] - 255) * amount;
      data.data[i * 4 + 3] = 255;
    }
    context.putImageData(data, 0, 0);
  }

  // Pictures change one after another, so a change is seen travelling down the network.
  let frame = 0;
  function animate() {
    cancelAnimationFrame(frame);
    const jobs = cells.map((cell, l) => ({ cell, to: layers[l].pixels, delay: l * 35 }));
    jobs.push({ cell: result, to: layers[layers.length - 1].pixels, delay: layers.length * 35 });
    for (const job of jobs) job.from = job.cell.shown.slice();
    const began = performance.now();
    const step = (now) => {
      let busy = false;
      for (const job of jobs) {
        if (job.done) continue;
        const t = still.matches ? 1 : Math.min(1, Math.max(0, (now - began - job.delay) / 350));
        if (t > 0) {
          for (let i = 0; i < job.to.length; i++) {
            job.cell.shown[i] = job.from[i] + (job.to[i] - job.from[i]) * t;
          }
          paint(job.cell);
        }
        job.done = t === 1;
        busy = busy || !job.done;
      }
      if (busy) frame = requestAnimationFrame(step);
    };
    step(began);
  }

  // ---- The stack of layers ----

  function addCell(l) {
    const item = document.createElement('li');
    const wire = document.createElement(l ? 'button' : 'span');
    wire.className = l ? 'wire' : 'wire start';
    if (l) {
      wire.type = 'button';
      wire.setAttribute('aria-label', `Shortcut past layer ${l}`);
      wire.append(document.createElement('i'));
      wire.addEventListener('click', () => {
        state.shortcuts[l - 1] = !state.shortcuts[l - 1];
        update();
      });
    }
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', l ? `Picture after layer ${l}` : 'The input picture');
    const caption = document.createElement('p');
    const value = document.createElement('b');
    caption.append(value, l ? `Layer ${l}` : 'Input');
    item.append(wire, canvas, caption);
    $('stack').append(item);
    cells.push({ item, wire, canvas, value, shown: new Float32Array(WIDTH * HEIGHT) });
  }

  // Even rows, with cells of at least 64px.
  function arrange() {
    const fits = Math.max(2, Math.floor($('stack').clientWidth / 64));
    const rows = Math.ceil(cells.length / fits);
    const columns = Math.max(Math.ceil(cells.length / rows), Math.min(fits, 7));
    $('stack').style.setProperty('--columns', columns);
  }

  // ---- Chart ----

  function drawChart() {
    const box = $('chart');
    const width = box.clientWidth;
    const height = box.clientHeight;
    if (!width || !layers.length) return;
    const depth = layers.length - 1;
    const left = 62, right = 14, top = 12, bottom = 40;
    const log = (v) => Math.log10(Math.max(FLOOR, v));
    const all = layers.flatMap((layer) => [log(layer.signal), log(layer.gradient)]);
    const high = Math.max(1, Math.ceil(Math.max(...all)));
    const low = Math.min(-2, Math.floor(Math.min(...all)));
    const x = (l) => left + (l / depth) * (width - left - right);
    const y = (v) => top + ((high - log(v)) / (high - low)) * (height - top - bottom);
    const line = (key) => layers.map((layer, l) => `${l ? 'L' : 'M'}${x(l).toFixed(1)},${y(layer[key]).toFixed(1)}`).join('');

    let svg = '';
    const every = Math.ceil((high - low) / 6);
    for (let e = high; e >= low; e--) {
      if (e % every) continue;
      const at = y(10 ** e);
      const label = e >= -4 ? (10 ** (e + 2)).toLocaleString('en', { maximumFractionDigits: 6 }) + '%'
        : `10<tspan dy="-5" font-size="10">${e + 2 < 0 ? '−' : ''}${Math.abs(e + 2)}</tspan><tspan dy="5">%</tspan>`;
      svg += `<line x1="${left}" x2="${width - right}" y1="${at}" y2="${at}" stroke="${e ? '#e4e1f0' : '#8f8aa8'}"/>`
        + `<text x="${left - 8}" y="${at + 4}" text-anchor="end">${label}</text>`;
    }
    const skip = Math.ceil(depth / (width < 500 ? 6 : 12));
    for (let l = 0; l <= depth; l += skip) {
      svg += `<text x="${x(l)}" y="${height - bottom + 20}" text-anchor="middle">${l || 'Input'}</text>`;
    }
    svg += `<text x="${width - right}" y="${height - 3}" text-anchor="end">Layer</text>`;
    svg += `<path d="${line('gradient')}" fill="none" stroke="var(--gradient)" stroke-width="2.5" stroke-linejoin="round"/>`
      + `<path d="${line('signal')}" fill="none" stroke="var(--signal)" stroke-width="2.5" stroke-linejoin="round"/>`
      + `<g id="cursor" visibility="hidden"><line y1="${top}" y2="${height - bottom}" stroke="#8f8aa8"/>`
      + '<circle r="5" fill="var(--gradient)" stroke="#fff" stroke-width="2"/><circle r="5" fill="var(--signal)" stroke="#fff" stroke-width="2"/></g>';
    box.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Signal and gradient strength at each layer, on a logarithmic scale. The same numbers are in the table below.">${svg}</svg><div id="tip" hidden></div>`;

    const cursor = $('cursor');
    const tip = $('tip');
    const [backDot, forwardDot] = cursor.querySelectorAll('circle');
    box.onpointermove = box.onpointerdown = (event) => {
      const pointer = event.clientX - box.getBoundingClientRect().left;
      const l = Math.max(0, Math.min(depth, Math.round(((pointer - left) / (width - left - right)) * depth)));
      cursor.setAttribute('visibility', 'visible');
      cursor.setAttribute('transform', `translate(${x(l)},0)`);
      backDot.setAttribute('cy', y(layers[l].gradient));
      forwardDot.setAttribute('cy', y(layers[l].signal));
      tip.hidden = false;
      tip.innerHTML = `${l ? 'Layer ' + l : 'Input'}<br>Signal ${percent(layers[l].signal)}<br>Gradient ${percent(layers[l].gradient)}`;
      const beside = x(l) + 12;
      tip.style.left = (beside + tip.offsetWidth > width ? x(l) - 12 - tip.offsetWidth : beside) + 'px';
    };
    box.onpointerleave = () => {
      cursor.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    };
  }

  // ---- Putting it together ----

  const press = (id, on) => $(id).setAttribute('aria-pressed', on);

  function update() {
    const { shortcuts, relu, size } = state;
    const depth = shortcuts.length;
    layers = Network.run({ image, width: WIDTH, height: HEIGHT, ...state });

    while (cells.length > depth + 1) cells.pop().item.remove();
    while (cells.length < depth + 1) addCell(cells.length);
    arrange();
    cells.forEach((cell, l) => {
      cell.value.textContent = percent(layers[l].signal);
      if (l) cell.wire.setAttribute('aria-pressed', shortcuts[l - 1]);
    });

    $('layers').value = depth;
    $('layers-value').textContent = depth;
    $('depth-title').textContent = plural(depth);
    $('fewer').disabled = depth === 1;
    $('more').disabled = depth === MAX_LAYERS;
    $('size').value = size;
    $('size-value').textContent = size.toFixed(2);
    press('all-on', !shortcuts.includes(false));
    press('all-off', !shortcuts.includes(true));
    press('relu-before', relu === 'before');
    press('relu-after', relu === 'after');

    const last = layers[depth];
    $('verdict').textContent = verdict(last);
    $('strength').textContent = percent(last.signal);
    // Likeness ignores strength, so it means nothing once the signal has gone.
    $('likeness').textContent = last.signal < 0.001 ? 'None left' : percent(Math.max(0, last.likeness));

    const [tex, text] = equation();
    katex.render(tex, $('equation'), { displayMode: true, throwOnError: false });
    $('equation-text').textContent = text;

    $('numbers').innerHTML = layers.map((layer, l) =>
      `<tr><td>${l || 'Input'}</td><td>${l ? (shortcuts[l - 1] ? 'On' : 'Off') : ''}</td>`
      + `<td>${percent(layer.signal)}</td><td>${percent(layer.gradient)}</td></tr>`).join('');
    drawChart();
    animate();
  }

  function setDepth(depth) {
    const { shortcuts } = state;
    const plain = !shortcuts.includes(true);
    shortcuts.length = Math.min(shortcuts.length, depth);
    while (shortcuts.length < depth) shortcuts.push(!plain);
    update();
  }

  const setAll = (on) => state.shortcuts.fill(on);

  const examples = {
    residual: () => { setAll(true); state.relu = 'before'; },
    plain: () => setAll(false),
    original: () => { setAll(true); state.relu = 'after'; },
  };

  function listen() {
    const click = (id, change) => $(id).addEventListener('click', () => { change(); update(); });
    click('all-on', () => setAll(true));
    click('all-off', () => setAll(false));
    click('relu-before', () => { state.relu = 'before'; });
    click('relu-after', () => { state.relu = 'after'; });
    click('shuffle', () => { state.seed = Math.floor(Math.random() * 1e6); });
    click('reset', () => { state = defaults(); });
    $('fewer').addEventListener('click', () => setDepth(state.shortcuts.length - 1));
    $('more').addEventListener('click', () => setDepth(state.shortcuts.length + 1));
    $('layers').addEventListener('input', (event) => setDepth(Number(event.target.value)));
    $('size').addEventListener('input', (event) => { state.size = Number(event.target.value); update(); });
    $('controls').addEventListener('submit', (event) => event.preventDefault());
    for (const button of document.querySelectorAll('[data-try]')) {
      button.addEventListener('click', () => {
        examples[button.dataset.try]();
        update();
        document.querySelector('.hero').scrollIntoView();
      });
    }
    new ResizeObserver(() => { arrange(); drawChart(); }).observe($('chart'));
  }

  // The avatar, cropped to the box itself. Dark pixels are 1 and white is 0.
  async function loadImage() {
    const avatar = new Image();
    avatar.src = '/assets/images/avatar.png';
    await avatar.decode();
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.drawImage(avatar, 120, 60, 160, 280, 0, 0, WIDTH, HEIGHT);
    const { data } = context.getImageData(0, 0, WIDTH, HEIGHT);
    return Float32Array.from({ length: WIDTH * HEIGHT }, (_, i) => 1 - data[i * 4] / 255);
  }

  loadImage().then((loaded) => {
    image = loaded;
    listen();
    update();
  }).catch((error) => {
    console.error(error);
    $('verdict').textContent = 'The picture didn’t load. Reload the page to try again.';
  });
})();
