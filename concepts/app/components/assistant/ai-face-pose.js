/* The face of the Need Help button: its moods, how it moves from one mood to the next, and the
   SVG it draws. concepts/app/components/assistant/ai-face.js decides WHICH mood to show; this
   file decides how the brows and eyes get there.

   A mood is a set of numbers (brow length, bend, offset and tilt; eye lid heights, width and tilt;
   rays, tear and sweat; the height of the whole face). The numbers are on a 320x210 grid with the
   eyes at the same height, and are scaled to the 44x28 viewBox of the face (S below).

   Moving between two moods (the choreography):
   - the brows go first and overshoot a little (ease out back, 0 to 72% of the time);
   - the eyes change in the middle (36 to 64%) while the lids close almost all the way, so the
     shape swaps while the eyes are shut;
   - rays, tear and sweat fade in late (55 to 92%);
   - the whole face lifts a little at the start and settles with a small dip at the end;
   - leaving or entering "angry" has no squash, no overshoot and no lift, and is a little slower;
   - a change in the middle of a change starts from the pose being shown, so nothing jumps.
   Blinks follow the same model: the left eye closes deeper than the right, which lags by 50ms. */

const S = 5 / 22.5
const EYE_X = [12, 32]
const EYE_Y = 17
const K = 4 / 3 // cubic control distance for a half ellipse
const GAZE_X = 2.33 // viewBox units per gaze unit
const GAZE_Y = 1.81
const PARALLAX = 1.03 // how far the brows follow the gaze
const NEAR_LIFT = -6.3 // brows rise a little when the pointer comes near an idle face

const brow = (hl, bend, dx, dy, rot) => [hl, bend, dx, dy, rot]
const eye = (up, low, ew = 22.5, rot = 0, sc = 1) => [up * sc, low * sc, ew * sc, rot]
const RING = eye(-22.5, 22.5)
const HAPPY = eye(-22.5, -22.5)
const CUP = eye(22.5, 22.5)
const REST_BROW = brow(27, -5.4, 0, -48.2, 0)

/* Eye slides while a mood holds, in grid units: one step every 300ms (scan) or 650ms (look). */
const SCAN = [-12, -6, 0, 6, 12, 6, 0, -6]
const LOOK = [-14, 0, 14, 0]
/* en/ar are the names shown by the preview and read by anything that wants a label. `hold` is how
   long the preview stays on a mood. `blink` says whether the eyes can close in this mood. */
export const MOODS = {
  idle: {en: 'Idle', ar: 'هادئ', bL: REST_BROW, bR: REST_BROW, eL: RING, eR: RING, fy: 0, blink: true, hold: 2},
  surprise: {
    en: 'Surprised',
    ar: 'متفاجئ',
    bL: brow(27, -8, 0, -66, 0),
    bR: brow(27, -8, 0, -66, 0),
    eL: eye(-22.5, 22.5, 22.5, 0, 1.25),
    eR: eye(-22.5, 22.5, 22.5, 0, 1.25),
    fy: -3,
    blink: true,
    hold: 1.4,
  },
  thinking: {
    en: 'Thinking',
    ar: 'بيفكر',
    bL: brow(23.5, -10, 2, -62, -8),
    bR: brow(17.5, -1, -2, -40, 4),
    eL: RING,
    eR: RING,
    fy: -2,
    d: [-9, -7],
    blink: true,
    hold: 3,
  },
  flirting: {en: 'Flirting', ar: 'بيغازل', bL: brow(17.5, -2, 0, -30, -3), bR: brow(23.5, -8, -2, -43, 2), eL: eye(0, 0, 19, 11), eR: HAPPY, fy: 0, blink: false, hold: 1.6},
  joyful: {en: 'Joyful', ar: 'سعيد', bL: brow(23.5, -10, 3, -57, -22), bR: brow(23.5, -10, -3, -57, 22), eL: HAPPY, eR: HAPPY, fy: -4, blink: false, hold: 1.4},
  angry: {en: 'Angry', ar: 'غضبان', bL: brow(27, 0, 8, -25, 38), bR: brow(27, 0, -8, -25, -38), eL: CUP, eR: CUP, fy: 6, blink: false, hold: 2},
  sad: {en: 'Sad', ar: 'حزين', bL: brow(17.5, -1, 10, -31, -2), bR: brow(23.5, 11, -7, -39, 2), eL: CUP, eR: CUP, x: {tear: 1}, fy: 2, blink: false, hold: 3.6},
  anxious: {en: 'Anxious', ar: 'قلقان', bL: brow(23.5, -9, 5, -52, -16), bR: brow(23.5, -9, -5, -52, 16), eL: RING, eR: RING, fy: -3, blink: true, hold: 1.2},
  sceptical: {en: 'Sceptical', ar: 'متشكّك', bL: brow(23.5, -8, 0, -44, 0), bR: brow(23.5, -11, -3, -64, 0), eL: RING, eR: eye(-22.5, 22.5, 22.5, 0, 1.15), fy: -4, blink: true, hold: 1.8},
  bright: {en: 'Bright idea', ar: 'جاتله فكرة', bL: brow(23.5, -10, 3, -57, -22), bR: brow(23.5, -10, -3, -57, 22), eL: HAPPY, eR: HAPPY, x: {rays: 1}, fy: -4, blink: false, hold: 1.4},
  listening: {en: 'Listening', ar: 'بيسمع', bL: brow(17.5, -1, 3, -42, -2), bR: brow(23.5, 11, -3, -51, 2), eL: RING, eR: RING, fy: 0, blink: true, hold: 2.6},
  sweating: {en: 'Sweating', ar: 'بيعرق', bL: brow(23.5, -10, 3, -57, -22), bR: brow(23.5, -10, -3, -57, 22), eL: HAPPY, eR: HAPPY, x: {sweat: 1}, fy: -4, blink: false, hold: 1.6},
  brooding: {en: 'Brooding', ar: 'مهموم', bL: brow(23.5, -10, 2, -52, -3), bR: brow(23.5, 11, -2, -44, 3), eL: RING, eR: RING, fy: 2, blink: true, hold: 2.2},
  pleased: {en: 'Pleased', ar: 'راضي', bL: brow(17.5, -1, 10, -42, -2), bR: brow(23.5, 11, -7, -51, 2), eL: HAPPY, eR: HAPPY, fy: 0, blink: false, hold: 1.7},
  sorry: {en: 'Sorry', ar: 'آسف', bL: brow(23.5, -9, 5, -59, -24), bR: brow(23.5, -9, -5, -59, 24), eL: RING, eR: RING, fy: -5, blink: true, hold: 2.4},
  writing: {
    en: 'Writing',
    ar: 'بيكتب',
    bL: brow(23.5, -6, 4, -46, -10),
    bR: brow(23.5, -6, -4, -46, 10),
    eL: eye(-16, 16),
    eR: eye(-16, 16),
    fy: 2,
    d: [0, 8],
    blink: false,
    hold: 3.2,
    anim: 'scan',
  },
  error: {
    en: 'Error',
    ar: 'حصل خطأ',
    bL: brow(23.5, -4, 6, -40, 18),
    bR: brow(23.5, -4, -6, -40, -18),
    eL: RING,
    eR: RING,
    cross: true,
    fy: 3,
    blink: false,
    hold: 2.2,
  },
  processing: {
    en: 'Processing',
    ar: 'بيعالج',
    bL: brow(17.5, 0, 0, -44, 0),
    bR: brow(17.5, 0, 0, -44, 0),
    eL: eye(-10, 10),
    eR: eye(-10, 10),
    x: {dots: 1},
    fy: 0,
    blink: false,
    hold: 2.8,
  },
  confused: {
    en: 'Confused',
    ar: 'محتار',
    bL: brow(23.5, -10, 0, -60, -16),
    bR: brow(23.5, 6, -2, -36, 14),
    eL: RING,
    eR: eye(-16, 10),
    fy: 0,
    blink: true,
    hold: 2.2,
  },
  searching: {
    en: 'Searching',
    ar: 'بيدوّر',
    bL: brow(23.5, -10, 0, -58, -6),
    bR: brow(17.5, -1, -2, -42, 2),
    eL: RING,
    eR: RING,
    fy: -2,
    blink: true,
    hold: 2.4,
    anim: 'look',
  },
  sleeping: {
    en: 'Sleeping',
    ar: 'نايم / خامل',
    bL: brow(17.5, 2, 0, -26, 2),
    bR: brow(23.5, 4, -2, -28, -2),
    eL: eye(0, 0),
    eR: eye(0, 0),
    x: {zzz: 1},
    fy: 4,
    blink: false,
    hold: 4,
  },
  done: {
    en: 'Done',
    ar: 'تم بنجاح',
    bL: brow(23.5, -10, 2, -60, -14),
    bR: brow(23.5, -10, -2, -60, 14),
    eL: HAPPY,
    eR: HAPPY,
    fy: -3,
    blink: false,
    hold: 1.8,
  },
  warning: {
    en: 'Warning',
    ar: 'تنبيه',
    bL: brow(23.5, -11, 2, -66, -10),
    bR: brow(23.5, -11, -2, -66, 10),
    eL: RING,
    eR: RING,
    x: {bang: 1},
    fy: -2,
    blink: true,
    hold: 2,
  },
}

/** The moods of the reference (twelve), then the ones added for the product (idle, surprised and thinking come first in the preview), in the order they are shown in the preview. */
export const SHOWN = ['flirting', 'joyful', 'angry', 'sad', 'anxious', 'sceptical', 'bright', 'listening', 'sweating', 'brooding', 'pleased', 'sorry', 'writing', 'error', 'processing', 'confused', 'searching', 'sleeping', 'done', 'warning']

/** Small moves laid over the current mood for a moment (brows in grid units, eyes as a lid multiplier). */
const ACTS = {
  wink: {bLy: -11, bRy: 10, bRr: 8, mR: 0.08},
  raise: {bLy: -18, bLr: -10, bRy: 2.7, bRr: 4},
  lookaround: {sc: 1.08},
  squint: {bLy: 7, bRy: 7, bLr: 9, bRr: -9, mL: 0.55, mR: 0.55},
}
const REST_OVERLAY = {bLy: 0, bRy: 0, bLr: 0, bRr: 0, mL: 1, mR: 1, sc: 1, nl: 0}

const MARKUP = `
<g class="eye l"><path class="ball"/></g>
<g class="eye r"><path class="ball"/></g>
<g class="brow l"><path class="bp"/></g>
<g class="brow r"><path class="bp"/></g>
<g class="rays"><path d="M22-4V-0.6"/><path d="M12.5-2.4l2 2.8"/><path d="M31.5-2.4l-2 2.8"/></g>
<path class="drop tear" d="M0-2.3C.7-1.2 1.5-.2 1.5.8A1.5 1.5 0 0 1-1.5.8C-1.5-.2-.7-1.2 0-2.3Z"/>
<path class="drop sw1" d="M0-2.3C.7-1.2 1.5-.2 1.5.8A1.5 1.5 0 0 1-1.5.8C-1.5-.2-.7-1.2 0-2.3Z"/>
<path class="drop sw2" d="M0-2.3C.7-1.2 1.5-.2 1.5.8A1.5 1.5 0 0 1-1.5.8C-1.5-.2-.7-1.2 0-2.3Z"/>
<g class="sym"><path class="bang"/><path class="z1"/><path class="z2"/><path class="dots"/></g>`

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x)
const win = (t, a, b) => clamp01((t - a) / (b - a))
const easeInOut = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)
const easeOut = x => 1 - Math.pow(1 - x, 3)
const easeOutBack = x => {
  const s = 1.1
  const u = x - 1
  return 1 + (s + 1) * u * u * u + s * u * u
}
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const num = n => Math.round(n * 100) / 100

/** A mood as plain numbers: fy, brows (2x5), eyes (2x4, scaled), extras (rays, tear, sweat, dots, zzz, bang), gaze offset. */
function flat(m) {
  return {
    fy: m.fy || 0,
    b: [...m.bL, ...m.bR],
    e: [...m.eL, ...m.eR],
    x: ['rays', 'tear', 'sweat', 'dots', 'zzz', 'bang'].map(k => (m.x && m.x[k]) || 0),
    g: [m.gx || 0, m.gy || 0],
    d: m.d || [0, 0],
    cross: !!m.cross,
  }
}

/** Blink depth: the left eye closes deeper, the right lags by 50ms and closes less. */
function blinkMultiplier(starts, side, now) {
  const delay = side === 0 ? 0 : 50
  const depth = side === 0 ? 0.92 : 0.68
  let m = 1
  for (const s of starts) {
    const e = (now - s - delay) / 420
    if (e < 0 || e >= 1) continue
    const v =
      e < 0.35
        ? 1 - depth * (e / 0.35) * (e / 0.35)
        : 1 - depth + depth * easeOut((e - 0.35) / 0.65) + (e > 0.7 ? 0.05 * Math.sin(Math.PI * clamp01((e - 0.7) / 0.3)) : 0)
    m = Math.min(m, v)
  }
  return m
}

/* Symbols beside the face (a "!", Zs, three dots). They sit at the inline end of the face, inside the height of
   the pill and clear of the label, so nothing is cut off, and are drawn large because the face is usually small.
   Drawn in the 44x28 viewBox; mirrored with 44 - x when the face is on the right (RTL). */
function glyphs({dots, zzz, bang}, now, moving, rtl) {
  const mx = x => (rtl ? 44 - x : x)
  const line = pts => pts.map(([x, y]) => [mx(x), y])
  const z = (cx, cy, r) => line([[cx - r, cy - r], [cx + r, cy - r], [cx - r, cy + r], [cx + r, cy + r]])
  const dot = (x, y) => line([[x, y], [x, y]])
  // each Z rises and fades on its own loop (different length and start), so they never move together
  const loop = (period, offset) => (moving ? ((now + offset) % period) / period : 0.4)
  const fade = p => (p < 0.2 ? p / 0.2 : p > 0.7 ? (1 - p) / 0.3 : 1)
  const p1 = loop(3200, 0)
  const p2 = loop(2500, 1100)
  // two quick hops, the second lower, then a rest; the dot hops less than the bar, so the mark stretches
  const bp = moving ? (now % 1800) / 1800 : 1
  const hop = bp < 0.4 ? Math.abs(Math.sin((Math.PI * bp) / 0.2)) * (bp < 0.2 ? 1 : 0.5) : 0
  const wobble = 0.6 * hop * Math.sin(bp * 70)
  const count = moving ? [1, 2, 3, 0][Math.floor(now / 400) % 4] : 3
  return {
    bang: {lines: [line([[44.2 + wobble, -4.1 - 2.6 * hop], [44.2 + wobble, 10.1 - 2.6 * hop]]), dot(44.2 + wobble, 16.3 - 1.4 * hop)], alpha: bang},
    z1: {lines: [z(45.6, 5 - p1 * 4, 5)], alpha: zzz * fade(p1)},
    z2: {lines: [z(55.5, -1 - p2 * 4, 3)], alpha: zzz * fade(p2)},
    dots: {lines: [42.5, 49.5, 56.5].slice(0, count).map(x => dot(x, 2)), alpha: dots},
  }
}
const linesD = lines => lines.map(pts => 'M' + pts[0].map(num).join(' ') + (pts[0][0] === pts[1][0] && pts[0][1] === pts[1][1] ? 'h0' : pts.slice(1).map(q => 'L' + q.map(num).join(' ')).join(''))).join('')

/** Draws the face into `svg` (the `.face` element) and moves it between moods.
 * @param {SVGElement} svg
 * @param {{reduced: MediaQueryList, start?: string}} options
 * @returns {{set(mood: string, o?: {ms?: number}): void, blink(count?: number): void, gaze(x: number, y: number): void,
 *   look(ax: number): void, near(on: boolean): void, act(name: string, ms: number): void, mood(): string, dispose(): void}} */
export function createPose(svg, {reduced, start = 'idle'}) {
  svg.innerHTML = MARKUP
  const el = {
    eyes: [svg.querySelector('.eye.l .ball'), svg.querySelector('.eye.r .ball')],
    brows: [svg.querySelector('.brow.l .bp'), svg.querySelector('.brow.r .bp')],
    rays: svg.querySelector('.rays'),
    tear: svg.querySelector('.tear'),
    sweat: [svg.querySelector('.sw1'), svg.querySelector('.sw2')],
    sym: {bang: svg.querySelector('.bang'), z1: svg.querySelector('.z1'), z2: svg.querySelector('.z2'), dots: svg.querySelector('.dots')},
  }

  let key = start in MOODS ? start : 'idle'
  let cur = flat(MOODS[key])
  let shown = {p: cur, env: 1, lift: 0}
  let from = null
  let to = null
  let t0 = 0
  let duration = 1150
  let plain = false
  let frameId = 0
  let last = 0
  let altTimer = 0
  let blinkTimer = 0
  let actTimer = 0
  let nearOn = false
  const blinks = []
  const ov = {...REST_OVERLAY}
  const ovTarget = {...REST_OVERLAY}
  const gz = {x: 0, y: 0, ax: 0}
  const gzTarget = {x: 0, y: 0, ax: 0}

  const visible = () => svg.isConnected && svg.getClientRects().length > 0
  const still = () => reduced.matches

  function tween(now) {
    const t = clamp01((now - t0) / duration)
    let bE
    let eE
    let xE
    let env = 1
    let lift = 0
    if (plain) {
      bE = easeInOut(win(t, 0, 0.92))
      eE = easeInOut(win(t, 0.08, 1))
      xE = easeInOut(win(t, 0.5, 0.95))
    } else {
      bE = easeOutBack(win(t, 0, 0.72))
      const w = win(t, 0.36, 0.64)
      eE = easeInOut(w)
      env = 1 - 0.88 * Math.sin(Math.PI * w)
      xE = easeInOut(win(t, 0.55, 0.92))
      lift = -8 * easeOut(win(t, 0, 0.3)) * (1 - easeInOut(win(t, 0.42, 0.6))) + 3.5 * Math.sin(Math.PI * win(t, 0.56, 1))
    }
    const fyE = easeInOut(win(t, 0.1, 0.85))
    const p = {
      fy: from.fy + (to.fy - from.fy) * fyE,
      b: mix(from.b, to.b, bE),
      e: mix(from.e, to.e, eE),
      x: mix(from.x, to.x, xE),
      g: mix(from.g, to.g, eE),
      d: mix(from.d, to.d, eE),
      cross: t < 0.5 ? from.cross : to.cross,
    }
    return {p, env, lift, done: t >= 1}
  }

  const rotated = (cx, cy, rot, pts) => {
    const rad = (rot * Math.PI) / 180
    const cos = Math.cos(rad)
    const sin = Math.sin(rad)
    return pts.map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos])
  }
  const curveD = pts => `M${pts[0].map(num).join(' ')}C${pts
    .slice(1)
    .map(q => q.map(num).join(' '))
    .join(' ')}`

  const lineD = lines => lines.map(([a, b]) => 'M' + a.map(num).join(' ') + 'L' + b.map(num).join(' ')).join('')
  function draw(now) {
    const {p, env, lift} = shown
    const y0 = EYE_Y + (p.fy + lift) * S
    const gazeX = p.g[0] + gz.x + gz.ax
    const gazeY = p.g[1] + gz.y
    const closing = [
      blinkMultiplier(blinks, 0, now) * env * ov.mL,
      blinkMultiplier(blinks, 1, now) * env * ov.mR,
    ]
    const eyes = []
    const brows = []
    const crossLines = []
    const slide = !to && !still() && MOODS[key].anim
    const shift = slide ? (MOODS[key].anim === 'scan' ? SCAN[Math.floor(now / 300) % 8] : LOOK[Math.floor(now / 650) % 4]) : 0
    for (let i = 0; i < 2; i++) {
      const [up, low, ew, rot] = p.e.slice(i * 4, i * 4 + 4)
      const w = ew * S * ov.sc
      const u = up * S * ov.sc * closing[i] * K
      const l = low * S * ov.sc * closing[i] * K
      const cx = EYE_X[i] + gazeX * GAZE_X + (p.d[0] + shift) * S
      const cy = y0 + gazeY * GAZE_Y + p.d[1] * S
      if (p.cross) {
        const s = w * 0.82 * (0.25 + 0.75 * closing[i])
        crossLines.push([[cx - s, cy - 0.8 * s], [cx + s, cy + 0.8 * s]], [[cx - s, cy + 0.8 * s], [cx + s, cy - 0.8 * s]])
      }
      eyes.push([rotated(cx, cy, rot, [[-w, 0], [-w, u], [w, u], [w, 0]]), rotated(cx, cy, rot, [[-w, 0], [-w, l], [w, l], [w, 0]])])
    }
    const dy = [ov.bLy, ov.bRy]
    const dr = [ov.bLr, ov.bRr]
    for (let i = 0; i < 2; i++) {
      const [hl, bend, dx, by, rot] = p.b.slice(i * 5, i * 5 + 5)
      const cx = EYE_X[i] + dx * S + gz.x * PARALLAX
      const cy = y0 + (by + dy[i] + ov.nl) * S
      const c = bend * K
      brows.push(rotated(cx, cy, rot + dr[i], [[-hl * S, 0], [-hl * 0.6 * S, c * S], [hl * 0.6 * S, c * S], [hl * S, 0]]))
    }
    const moving = !still()
    const [rays, tear, sweat, dots, zzz, bang] = p.x
    const symOn = dots + zzz + bang > 0.03
    const sym = symOn ? glyphs({dots, zzz, bang}, now, moving, getComputedStyle(svg).direction === 'rtl') : null
    const rayAlpha = rays * (moving ? 0.7 + 0.3 * Math.sin(now / 350) : 1)
    const tearPhase = moving ? (now % 2800) / 2800 : 0.4
    const tearAlpha = tear * (tearPhase < 0.2 ? tearPhase / 0.2 : tearPhase > 0.78 ? Math.max(0.05, (1 - tearPhase) / 0.22) : 1)
    const sweatAlpha = sweat * (moving ? 0.6 + 0.4 * Math.sin(now / 300) : 1)
    const sweatPhase = moving ? (now % 2200) / 2200 : 0.4
    const tearAt = [3.9, 26.5 + tearPhase * 2.2]
    const sweatAt = [[40.5 + sweatPhase * 1.3, 12.5], [38.5 + sweatPhase * 1.3, 22]]


    for (let i = 0; i < 2; i++) {
      const [a, b] = eyes[i]
      el.eyes[i].setAttribute('d', p.cross ? lineD(crossLines.slice(i * 2, i * 2 + 2)) : `${curveD(a)}${curveD(b)}`)
      el.brows[i].setAttribute('d', curveD(brows[i]))
    }
    el.rays.style.opacity = rayAlpha > 0.03 ? num(rayAlpha) : 0
    el.rays.style.transform = `scale(${num(0.6 + 0.4 * rays)})`
    el.tear.setAttribute('transform', `translate(${num(tearAt[0])} ${num(tearAt[1])}) scale(1.5)`)
    el.tear.style.opacity = tear > 0.03 ? num(tearAlpha) : 0
    for (const name of Object.keys(el.sym)) {
      const g = sym && sym[name]
      el.sym[name].setAttribute('d', g && g.alpha > 0.03 ? linesD(g.lines) : '')
      el.sym[name].style.opacity = g && g.alpha > 0.03 ? num(g.alpha) : 0
    }
    el.sweat.forEach((d, i) => {
      d.setAttribute('transform', `translate(${num(sweatAt[i][0])} ${num(sweatAt[i][1])})`)
      d.style.opacity = sweat > 0.03 ? num(sweatAlpha) : 0
    })
  }

  const approach = (obj, target, k) => {
    let settled = true
    for (const name of Object.keys(target)) {
      const diff = target[name] - obj[name]
      if (Math.abs(diff) < 0.004) obj[name] = target[name]
      else {
        obj[name] += diff * k
        settled = false
      }
    }
    return settled
  }

  function afterSettled() {
    clearTimeout(altTimer)
    clearTimeout(blinkTimer)
    const m = MOODS[key]
    if (m.alt && !still()) altTimer = setTimeout(() => go(m.alt, {ms: 1100, soft: true}), 900)
    if (m.blink && !still()) blinkTimer = setTimeout(() => blink(1), 700)
  }

  function tick(now) {
    frameId = 0
    const dt = Math.min(now - (last || now), 100)
    last = now
    if (!visible()) {
      if (to) {
        cur = to
        to = null
        afterSettled()
      }
      shown = {p: cur, env: 1, lift: 0}
      blinks.length = 0
      draw(now)
      last = 0
      return
    }
    if (to) {
      shown = tween(now)
      if (shown.done) {
        cur = to
        to = null
        shown = {p: cur, env: 1, lift: 0}
        afterSettled()
      }
    }
    ovTarget.nl = nearOn && key === 'idle' ? NEAR_LIFT : 0
    const k = 1 - Math.exp(-dt / 70)
    const gazeCalm = approach(gz, gzTarget, k)
    const overlayCalm = approach(ov, ovTarget, 1 - Math.exp(-dt / 80))
    const calm = gazeCalm && overlayCalm
    while (blinks.length && now - blinks[0] > 600) blinks.shift()
    draw(now)
    const x = shown.p.x
    const animatedExtras = !still() && x.some(v => v > 0.03)
    const sliding = !still() && !!MOODS[key].anim
    if (to || blinks.length || !calm || animatedExtras || sliding) frameId = requestAnimationFrame(tick)
    else last = 0
  }
  const kick = () => {
    if (!frameId) frameId = requestAnimationFrame(tick)
  }

  function go(next, {ms = 1150, soft = false} = {}) {
    if (!MOODS[next]) return
    const prev = key
    clearTimeout(altTimer)
    clearTimeout(blinkTimer)
    key = next
    const target = flat(MOODS[next])
    if (still() || !visible()) {
      to = null
      cur = target
      shown = {p: cur, env: 1, lift: 0}
      draw(performance.now())
      return
    }
    from = shown.p
    to = target
    plain = soft || prev === 'angry' || next === 'angry'
    duration = prev === 'angry' || next === 'angry' ? (ms * 1250) / 1150 : ms
    t0 = performance.now()
    kick()
  }

  function blink(count = 1) {
    if (still() || to || !MOODS[key].blink) return
    const now = performance.now()
    blinks.push(now)
    if (count > 1) blinks.push(now + 250)
    kick()
  }

  draw(performance.now())

  return {
    set(next, options) {
      if (next === key || MOODS[key].of === next) return
      go(next, options)
    },
    blink,
    gaze(x, y) {
      gzTarget.x = x
      gzTarget.y = y
      kick()
    },
    look(ax) {
      gzTarget.ax = ax
      kick()
    },
    near(on) {
      nearOn = on
      kick()
    },
    act(name, ms) {
      const a = ACTS[name]
      if (!a || still()) return
      clearTimeout(actTimer)
      Object.assign(ovTarget, REST_OVERLAY, a)
      actTimer = setTimeout(() => {
        Object.assign(ovTarget, REST_OVERLAY)
        kick()
      }, ms)
      kick()
    },
    mood: () => MOODS[key].of || key,
    dispose() {
      cancelAnimationFrame(frameId)
      clearTimeout(altTimer)
      clearTimeout(blinkTimer)
      clearTimeout(actTimer)
    },
  }
}
