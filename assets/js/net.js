// A small fully connected network, trained in the page. No libraries.
//
// Every hidden layer is batch norm, ReLU, weights (the pre-activation order from
// the 2019 note). Batch norm matters here: it keeps the signal from fading in the
// plain network, so what is left to see is how hard a deep stack is to optimise.
//
//   shortcut = false   x <- F(x)
//   shortcut = true    x <- x + F(x)
(function (root) {
  'use strict';

  const EPS = 1e-5;

  function random(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gaussian(rand) {
    return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  }

  // Two interleaved spirals: x holds [px, py] pairs in about [-1, 1], y holds 0 or 1.
  function spirals(count, seed) {
    const rand = random(seed);
    const x = new Float32Array(count * 2);
    const y = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const side = i % 2;
      const t = Math.sqrt((i + 1) / count);
      const angle = t * 1.25 * 2 * Math.PI + side * Math.PI;
      x[2 * i] = 0.92 * t * Math.cos(angle) + 0.025 * gaussian(rand);
      x[2 * i + 1] = 0.92 * t * Math.sin(angle) + 0.025 * gaussian(rand);
      y[i] = side;
    }
    return { x, y, count };
  }

  // out (n x o) = input (n x i) * w (i x o) + b
  function forward(input, w, b, n, i, o, out) {
    for (let r = 0; r < n; r++) {
      const ro = r * o;
      for (let c = 0; c < o; c++) out[ro + c] = b[c];
      for (let k = 0; k < i; k++) {
        const v = input[r * i + k];
        if (v === 0) continue;
        const kw = k * o;
        for (let c = 0; c < o; c++) out[ro + c] += v * w[kw + c];
      }
    }
  }

  class Net {
    constructor({ depth, shortcut, width = 12, seed = 1 }) {
      this.depth = depth;
      this.width = width;
      this.shortcut = shortcut;
      this.steps = 0;
      const rand = random(seed);
      this.params = [];
      const make = (i, o, scale) => {
        const w = new Float32Array(i * o);
        for (let k = 0; k < w.length; k++) w[k] = gaussian(rand) * scale;
        const layer = {
          i, o, w, b: new Float32Array(o),
          gw: new Float32Array(i * o), gb: new Float32Array(o),
          vw: new Float32Array(i * o), vb: new Float32Array(o)
        };
        this.params.push(layer);
        return layer;
      };
      // Same seed, same starting weights, with or without shortcuts.
      this.first = make(2, width, 1);
      this.blocks = [];
      for (let d = 0; d < depth; d++) this.blocks.push(this.norm(make(width, width, Math.sqrt(2 / width))));
      this.last = this.norm(make(width, 1, Math.sqrt(1 / width)));
    }

    norm(layer) {
      const w = this.width;
      return {
        layer,
        g: new Float32Array(w).fill(1), s: new Float32Array(w),
        gg: new Float32Array(w), gs: new Float32Array(w),
        vg: new Float32Array(w), vs: new Float32Array(w),
        mean: new Float32Array(w), inv: new Float32Array(w)
      };
    }

    // Batch norm then ReLU. The batch is always the whole data set, so its
    // statistics are exact and are reused when drawing the map.
    activate(unit, x, n, learn) {
      const w = this.width;
      if (learn) {
        for (let c = 0; c < w; c++) {
          let m = 0;
          for (let r = 0; r < n; r++) m += x[r * w + c];
          m /= n;
          let v = 0;
          for (let r = 0; r < n; r++) { const d = x[r * w + c] - m; v += d * d; }
          unit.mean[c] = m;
          unit.inv[c] = 1 / Math.sqrt(v / n + EPS);
        }
        unit.z = unit.z || new Float32Array(n * w);
        unit.a = unit.a || new Float32Array(n * w);
      }
      const z = learn ? unit.z : null;
      const a = learn ? unit.a : new Float32Array(n * w);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < w; c++) {
          const k = r * w + c;
          const q = (x[k] - unit.mean[c]) * unit.inv[c];
          if (z) z[k] = q;
          const h = unit.g[c] * q + unit.s[c];
          a[k] = h > 0 ? h : 0;
        }
      }
      return a;
    }

    run(input, n, learn) {
      const w = this.width;
      let x = new Float32Array(n * w);
      forward(input, this.first.w, this.first.b, n, 2, w, x);
      for (const unit of this.blocks) {
        const a = this.activate(unit, x, n, learn);
        const out = new Float32Array(n * w);
        forward(a, unit.layer.w, unit.layer.b, n, w, w, out);
        if (this.shortcut) for (let k = 0; k < out.length; k++) out[k] += x[k];
        x = out;
      }
      const a = this.activate(this.last, x, n, learn);
      const logit = new Float32Array(n);
      forward(a, this.last.layer.w, this.last.layer.b, n, w, 1, logit);
      return logit;
    }

    // d is dLoss/dOutput of the unit's weights; returns dLoss/dInput of the unit.
    backUnit(unit, d, n) {
      const { layer, a, z, g, s, gg, gs, inv } = unit;
      const w = this.width;
      const o = layer.o;
      const back = new Float32Array(n * w);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < o; c++) layer.gb[c] += d[r * o + c];
        for (let k = 0; k < w; k++) {
          const v = a[r * w + k];
          if (v === 0) continue;
          let sum = 0;
          for (let c = 0; c < o; c++) {
            const e = d[r * o + c];
            layer.gw[k * o + c] += v * e;
            sum += e * layer.w[k * o + c];
          }
          back[r * w + k] = sum;
        }
      }
      for (let c = 0; c < w; c++) {
        let sum = 0;
        let dot = 0;
        for (let r = 0; r < n; r++) {
          const k = r * w + c;
          sum += back[k];
          dot += back[k] * z[k];
        }
        gs[c] += sum;
        gg[c] += dot;
        const m = sum / n;
        const q = dot / n;
        for (let r = 0; r < n; r++) {
          const k = r * w + c;
          back[k] = g[c] * inv[c] * (back[k] - m - z[k] * q);
        }
      }
      return back;
    }

    gradients(data) {
      const { x, y, count: n } = data;
      const w = this.width;
      const logit = this.run(x, n, true);
      const d = new Float32Array(n);
      let loss = 0;
      let wrong = 0;
      for (let r = 0; r < n; r++) {
        const p = 1 / (1 + Math.exp(-logit[r]));
        loss += Math.log(1 + Math.exp(-Math.abs(logit[r]))) + Math.max(logit[r], 0) - logit[r] * y[r];
        if ((logit[r] > 0) !== (y[r] === 1)) wrong++;
        d[r] = (p - y[r]) / n;
      }
      for (const l of this.params) { l.gw.fill(0); l.gb.fill(0); }
      for (const u of [...this.blocks, this.last]) { u.gg.fill(0); u.gs.fill(0); }

      let grad = this.backUnit(this.last, d, n);
      for (let i = this.blocks.length - 1; i >= 0; i--) {
        const inner = this.backUnit(this.blocks[i], grad, n);
        // The shortcut hands the gradient straight down: this is the "1 +" in the note.
        if (this.shortcut) for (let k = 0; k < inner.length; k++) inner[k] += grad[k];
        grad = inner;
      }
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < w; c++) {
          const e = grad[r * w + c];
          this.first.gb[c] += e;
          this.first.gw[c] += e * x[2 * r];
          this.first.gw[w + c] += e * x[2 * r + 1];
        }
      }
      return { loss: loss / n, error: wrong / n };
    }

    // One step of gradient descent with momentum. Returns the training loss and
    // the share of training points on the wrong side, both before the step.
    step(data, rate = 0.05, momentum = 0.9) {
      const result = this.gradients(data);
      const move = (value, grad, speed) => {
        for (let k = 0; k < value.length; k++) {
          speed[k] = momentum * speed[k] - rate * grad[k];
          value[k] += speed[k];
        }
      };
      for (const l of this.params) { move(l.w, l.gw, l.vw); move(l.b, l.gb, l.vb); }
      for (const u of [...this.blocks, this.last]) { move(u.g, u.gg, u.vg); move(u.s, u.gs, u.vs); }
      this.steps++;
      return result;
    }

    // Needs at least one step first, because it reuses the batch statistics.
    predict(points, n) {
      return this.run(points, n, false);
    }
  }

  const api = { Net, spirals };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Solution2 = api;
})(typeof self !== 'undefined' ? self : this);
