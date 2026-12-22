// The drawing at the top of the home page: AI is the blue circle, we are the
// yellow one, and each position in _data/positions.yml is a way of placing them.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const slider = $('growth');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const US = 13;
  const OFF = 9999;

  const crowd = [[-46, 10], [-26, -34], [22, -40], [48, -2], [28, 36], [-20, 42]];
  for (const [x, y] of crowd) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', x);
    c.setAttribute('cy', y);
    c.setAttribute('r', 8);
    $('others').append(c);
  }

  const mix = (a, b, t) => a + (b - a) * t;

  // Each returns where things sit for stage width w, height h and growth g (0 to 1):
  // x, y, r for AI; ux, uy for us; ring, wall, trail, others for the extras.
  const places = {
    above(w, h, g) {
      const r = mix(26, Math.max(w * 0.75, h), g * g);
      const top = mix(h * 0.72, h * 0.3, g);
      return { x: w / 2, y: top + r, r, ux: w / 2, uy: top - US };
    },
    beside(w, h, g) {
      const r = mix(26, Math.max(w * 0.6, h * 0.8), g * g);
      const edge = mix(w * 0.5, w - 3 * US, g);
      return { x: edge - r, y: h / 2, r, ux: edge + US, uy: h / 2 };
    },
    joined(w, h, g) {
      const r = mix(20, h * 0.35, g);
      return { x: w / 2, y: h / 2, r, ux: w / 2, uy: h / 2, ring: r + mix(12, h * 0.06, g), hide: 1 };
    },
    against(w, h, g) {
      const line = w * 0.6;
      const r = mix(26, Math.max(w * 0.55, h * 0.75), g);
      return { x: line - mix(w * 0.2, w * 0.3, g), y: h / 2, r, ux: line + 4 * US, uy: h / 2, wall: line };
    },
    behind(w, h, g) {
      const r = mix(26, h * 0.85, g * g);
      const ux = w * 0.1 + US;
      const near = mix(ux + 40, w * 0.72, g);
      return { x: near + r, y: h / 2, r, ux, uy: h / 2, trail: 1 };
    },
    elsewhere(w, h, g) {
      const r = mix(26, Math.min(w * 0.62, h * 1.25), g);
      return { x: w * 0.12, y: h * 0.95, r, ux: w - Math.max(80, w * 0.16), uy: h * 0.28, others: 1 };
    }
  };

  const now = {};
  let place = 'above';
  let growing = !still;
  let last = 0;
  let queued = false;

  function target() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    return Object.assign({ ring: 0, wall: w + OFF, trail: 0, others: 0, hide: 0 }, places[place](w, h, slider.value / 100));
  }

  const set = (id, attributes) => {
    for (const name in attributes) $(id).setAttribute(name, attributes[name]);
  };

  function draw() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    const s = now;
    set('ai', { cx: s.x, cy: s.y, r: s.r });
    set('clip', { width: s.wall + OFF });
    set('wall', { x1: s.wall, x2: s.wall, y1: 0, y2: h });
    set('around', { cx: s.x, cy: s.y, r: Math.max(0, s.ring) });
    set('trail', { x1: s.ux, y1: s.uy, x2: s.x, y2: s.y, opacity: s.trail });
    set('others', { transform: `translate(${s.ux} ${s.uy}) scale(${s.others})` });
    set('us', { cx: s.ux, cy: s.uy, r: US * (1 - s.hide) });
    // Labels: AI sits in the visible part of its circle, us next to ours.
    const left = Math.max(0, s.x - s.r);
    const right = Math.min(w, s.x + s.r, s.wall);
    const topEdge = Math.max(0, s.y - s.r);
    const bottom = Math.min(h, s.y + s.r);
    set('ai-label', { x: (left + right) / 2, y: (topEdge + bottom) / 2 + 6 });
    const crowdGap = 44 * s.others;
    set('us-label', s.hide > 0.5
      ? { x: s.x, y: Math.max(20, s.y - s.ring - 8) }
      : { x: s.ux, y: s.uy - US - 9 - crowdGap });
  }

  function frame(time) {
    queued = false;
    const dt = Math.min(50, time - last || 16);
    last = time;
    if (growing) {
      const v = Number(slider.value) + dt / 110;
      if (v >= 62) growing = false;
      setGrowth(Math.min(v, 62));
    }
    const to = target();
    const ease = still ? 1 : 1 - Math.exp(-dt / 130);
    let moving = growing;
    for (const k in to) {
      const from = k in now ? now[k] : to[k];
      const gap = to[k] - from;
      if (Math.abs(gap) < (Math.abs(to[k]) > 2 ? 0.3 : 0.004)) now[k] = to[k];
      else { now[k] = from + gap * ease; moving = true; }
    }
    draw();
    if (moving) queue();
  }

  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(frame);
  }

  function setGrowth(v) {
    slider.value = v;
    slider.setAttribute('aria-valuetext', `${Math.round(v)} out of 100`);
  }

  slider.addEventListener('input', () => { growing = false; setGrowth(Number(slider.value)); queue(); });
  slider.addEventListener('pointerdown', () => { growing = false; });
  document.querySelectorAll('input[name="place"]').forEach((el) => el.addEventListener('change', () => {
    place = el.value;
    document.querySelectorAll('[data-place]').forEach((d) => { d.hidden = d.dataset.place !== place; });
    // Coming from off the page, the line starts just outside it.
    if (now.wall > stage.clientWidth) now.wall = stage.clientWidth + 40;
    queue();
  }));

  const checked = document.querySelector('input[name="place"]:checked');
  document.querySelector('.try').hidden = false;
  slider.step = 'any';
  if (still) setGrowth(45);
  if (checked.value !== place) checked.dispatchEvent(new Event('change'));
  new ResizeObserver(() => { Object.assign(now, target()); queue(); }).observe(stage);
})();
