// What the room looks like at each hour, and how the visitor's hour moves.
//
// The opening faces east. The sun comes up in it, swings right and leaves the
// room by noon. The moon does the same in the evening.

// hour, sky at the horizon, sky above it, sky overhead, exposure, lamp, stars
const SKY = [
  [0.0, [.014, .020, .040], [.007, .012, .029], [.0025, .0050, .0145], 3.7, .50, 1],
  [4.2, [.030, .034, .062], [.012, .018, .042], [.0040, .0075, .0220], 3.3, .55, .9],
  [5.3, [.300, .165, .160], [.095, .110, .190], [.0230, .0420, .1050], 2.0, .80, .25],
  [6.2, [1.05, .420, .200], [.520, .340, .380], [.1100, .1800, .3700], 1.25, 1.3, 0],
  [7.4, [1.12, .680, .430], [.740, .660, .680], [.2600, .4000, .7000], 1.10, 1.7, 0],
  [10., [.980, .980, 1.02], [.500, .670, .930], [.2200, .4200, .8200], .90, 1.5, 0],
  [15., [.960, .900, .860], [.500, .620, .840], [.2000, .3700, .7400], .95, 1.5, 0],
  [17.4, [.880, .560, .520], [.560, .460, .610], [.1600, .2200, .4500], 1.15, 1.4, 0],
  [18.5, [.360, .220, .320], [.190, .190, .370], [.0480, .0780, .2000], 1.75, .90, .15],
  [20., [.060, .060, .115], [.028, .038, .085], [.0080, .0140, .0400], 3.0, .60, .8]
];
const WATER = [[0, .07], [1.5, .16], [3, .62], [4.8, 1.35], [6.4, 2.05], [7.6, 2.35], [12, 2.3], [16, 1.35], [19, .42], [22, .07]];
export const MORNING = 7.35;

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : a + (b - a) * t);

function around(table, hour, ease) {
  let i = table.length - 1;
  while (i > 0 && table[i][0] > hour) i--;
  const a = table[i];
  const b = table[(i + 1) % table.length];
  const span = (b[0] - a[0] + 24) % 24;
  let t = ((hour - a[0] + 24) % 24) / span;
  if (ease) t = t * t * (3 - 2 * t);
  return a.slice(1).map((v, k) => mix(v, b[k + 1], t));
}

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Where a light that rises in the opening stands, t running 0 to 1 from rise to noon.
function path(t) {
  const azimuth = (-7 + 104 * Math.pow(Math.max(t, 0), .72)) * Math.PI / 180;
  const height = (t < 0 ? t * 60 : 62 * Math.pow(t, 1.12)) * Math.PI / 180;
  return [Math.sin(azimuth) * Math.cos(height), Math.sin(height), -Math.cos(azimuth) * Math.cos(height)];
}

export function lightAt(hour) {
  const [low, mid, high, exposure, lamp, stars] = around(SKY, hour, false);
  const [level] = around(WATER, hour, true);
  const sunT = (hour - 6.05) / 6;
  const moonT = (((hour - 18.7 + 24) % 24)) / 6;
  const day = hour > 4 && hour < 13;
  const night = moonT < 1.2;
  let direction = path(day ? sunT : night ? moonT : .5);
  let color = [0, 0, 0];
  let disc = [0, 0, 0];
  let glow = [0, 0, 0];
  if (day) {
    const up = step(-.01, .10, sunT);
    const high = step(0, .5, sunT);
    color = mix([5.2, 2.45, 1.05], [6.4, 5.4, 4.3], high).map((v) => v * up);
    disc = mix([60, 26, 9], [90, 74, 55], high).map((v) => v * step(-.02, .015, sunT));
    glow = mix([1.5, .62, .22], [.8, .65, .5], high).map((v) => v * step(-.20, .02, sunT));
  } else if (night) {
    const up = step(0, .10, moonT) * (1 - step(1.0, 1.2, moonT)) * step(18.9, 20.2, hour < 12 ? hour + 24 : hour);
    color = [.105, .135, .200].map((v) => v * up);
    disc = mix([1.5, .95, .55], [1.3, 1.3, 1.25], step(0, .3, moonT)).map((v) => v * step(-.01, .02, moonT));
    glow = [.020, .024, .034].map((v) => v * up);
  }
  return { low, mid, high, exposure, lamp, stars, level, direction, color, disc, glow, moon: day ? 0 : 1 };
}

// The room keeps the visitor's own hour. If they stay, time quickens until it is
// morning, and then it stays morning.
export function makeClock(startHour, still) {
  const wait = 7;
  const toMorning = (MORNING - startHour + 24) % 24;
  const alreadyMorning = startHour >= 6.6 && startHour < 11;
  const length = Math.min(110, Math.max(45, toMorning * 9));
  return (seconds) => {
    if (still) return startHour;
    if (alreadyMorning) return Math.min(startHour + seconds / 3600, 11);
    const t = Math.min(1, Math.max(0, (seconds - wait) / length));
    const eased = t < .12 ? t * t / .24 / .88 : t > .88 ? 1 - (1 - t) * (1 - t) / .24 / .88 : (t - .06) / .88;
    return (startHour + toMorning * eased) % 24;
  };
}
