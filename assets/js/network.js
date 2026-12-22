/*
 * A small convolutional network, computed for real in plain JavaScript.
 *
 * Every layer has CHANNELS x CHANNELS random 3x3 kernels and one ReLU. Two block
 * designs from "Identity Mappings in Deep Residual Networks" are supported, with
 * s = 1 when the layer's shortcut is on and s = 0 when it is off:
 *
 *   after the add (original):   y = s*x + W*x        x' = relu(y)
 *   before the weights (pre):   x' = s*x + W*relu(x)
 *
 * Nothing is trained and there is no batch normalisation.
 */
(function (root) {
  'use strict';

  const CHANNELS = 4;
  const FAN_IN = CHANNELS * 9;

  // Small seeded generator (mulberry32), so a seed always gives the same network.
  function random(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Weights depend only on the seed and the layer's position, so adding a layer
  // leaves the others alone. A size of 1 is He initialisation: std = sqrt(2 / fan in).
  function layerWeights(seed, index) {
    const next = random(seed * 1009 + index * 7919);
    const std = Math.sqrt(2 / FAN_IN);
    return Float32Array.from({ length: CHANNELS * FAN_IN }, () =>
      std * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()));
  }

  // Adds the convolution of `input` to `out`. With `transpose` it applies the
  // transposed convolution instead, which is what the backward pass needs.
  function convolve(input, out, weights, size, width, height, transpose) {
    const area = width * height;
    for (let to = 0; to < CHANNELS; to++) {
      for (let from = 0; from < CHANNELS; from++) {
        const kernel = (transpose ? from * CHANNELS + to : to * CHANNELS + from) * 9;
        for (let k = 0; k < 9; k++) {
          const weight = size * weights[kernel + (transpose ? 8 - k : k)];
          const dy = Math.floor(k / 3) - 1;
          const dx = (k % 3) - 1;
          const x0 = Math.max(0, -dx);
          const x1 = Math.min(width, width - dx);
          for (let y = Math.max(0, -dy); y < Math.min(height, height - dy); y++) {
            const o = to * area + y * width;
            const i = from * area + (y + dy) * width + dx;
            for (let x = x0; x < x1; x++) out[o + x] += weight * input[i + x];
          }
        }
      }
    }
  }

  function rms(values) {
    let sum = 0;
    for (let i = 0; i < values.length; i++) sum += values[i] * values[i];
    return Math.sqrt(sum / values.length);
  }

  // What a viewer sees of a layer: the average of its channels.
  function picture(values, area) {
    const out = new Float32Array(area);
    for (let i = 0; i < values.length; i++) out[i % area] += values[i] / CHANNELS;
    return out;
  }

  function likeness(a, b) {
    let ab = 0, aa = 0, bb = 0;
    for (let i = 0; i < a.length; i++) {
      ab += a[i] * b[i];
      aa += a[i] * a[i];
      bb += b[i] * b[i];
    }
    return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
  }

  /*
   * image      Float32Array of width * height values from 0 to 1
   * shortcuts  one boolean per layer
   * relu       'after' or 'before'
   * Returns one entry per layer, starting with the input:
   *   pixels    the layer's picture
   *   signal    its strength relative to the input
   *   likeness  cosine similarity between its picture and the input
   *   gradient  strength of the gradient that arrives there from the output,
   *             relative to the gradient at the output
   */
  function run({ image, width, height, shortcuts, relu, size, seed }) {
    const area = width * height;
    const length = area * CHANNELS;
    const depth = shortcuts.length;
    const weights = shortcuts.map((_, index) => layerWeights(seed, index));

    let x = new Float32Array(length);
    for (let c = 0; c < CHANNELS; c++) x.set(image, c * area);
    const start = rms(x);
    const states = [x];
    const open = []; // per layer: where its ReLU lets values through

    for (let l = 0; l < depth; l++) {
      const next = shortcuts[l] ? x.slice() : new Float32Array(length);
      const mask = new Uint8Array(length);
      if (relu === 'before') {
        const active = new Float32Array(length);
        for (let i = 0; i < length; i++) if (x[i] > 0) { mask[i] = 1; active[i] = x[i]; }
        convolve(active, next, weights[l], size, width, height, false);
      } else {
        convolve(x, next, weights[l], size, width, height, false);
        for (let i = 0; i < length; i++) if (next[i] > 0) mask[i] = 1; else next[i] = 0;
      }
      open.push(mask);
      states.push(next);
      x = next;
    }

    // Backward pass. The gradient at the output asks for "more TARDIS".
    let gradient = states[0].slice();
    const gradients = new Array(depth + 1);
    gradients[depth] = 1;
    for (let l = depth - 1; l >= 0; l--) {
      const mask = open[l];
      let previous;
      if (relu === 'before') {
        previous = new Float32Array(length);
        convolve(gradient, previous, weights[l], size, width, height, true);
        for (let i = 0; i < length; i++) {
          previous[i] = (mask[i] ? previous[i] : 0) + (shortcuts[l] ? gradient[i] : 0);
        }
      } else {
        for (let i = 0; i < length; i++) if (!mask[i]) gradient[i] = 0;
        previous = shortcuts[l] ? gradient.slice() : new Float32Array(length);
        convolve(gradient, previous, weights[l], size, width, height, true);
      }
      gradient = previous;
      gradients[l] = rms(gradient) / start;
    }

    return states.map((state, l) => {
      const pixels = picture(state, area);
      return {
        pixels,
        signal: rms(state) / start,
        likeness: likeness(pixels, image),
        gradient: gradients[l],
      };
    });
  }

  const api = { run, CHANNELS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Network = api;
})(typeof self !== 'undefined' ? self : this);
