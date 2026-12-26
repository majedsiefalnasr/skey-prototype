// Logo Dust particle animation and persistent horizontal oval wave behind the logo.
// Always renders Dust regardless of the selected background filter.
export function createLogoDust(img, getLogoConfig) {
  const PADX = 430
  const UP = 110
  const DOWN = 110
  const dpr = Math.min(devicePixelRatio || 1, 2)
  const host = img.parentElement
  const inCard = !img.classList.contains('lp-logo') && host.matches('.border, form')
  host.classList.add('fx-logo-host')
  if (inCard) host.classList.add('fx-logo-card')
  img.classList.add('fx-logo-el')

  const layout = () => [img.offsetWidth, img.offsetHeight, img.offsetLeft, img.offsetTop].join()
  const builtAt = layout()

  const w = img.offsetWidth || 174
  const h = img.offsetHeight || 58
  const W = Math.round((w + PADX * 2) * dpr)
  const H = Math.round((h + UP + DOWN) * dpr)
  const boxCss = `width:${W / dpr}px;height:${H / dpr}px;left:${img.offsetLeft - PADX}px;top:${img.offsetTop - UP}px`

  const waveCanvas = document.createElement('canvas')
  waveCanvas.className = 'fx-wave'
  waveCanvas.setAttribute('aria-hidden', 'true')
  waveCanvas.width = W
  waveCanvas.height = H
  waveCanvas.style.cssText = `${boxCss};display:none`
  host.insertBefore(waveCanvas, img)
  const wctx = waveCanvas.getContext('2d')

  const canvas = document.createElement('canvas')
  canvas.className = 'fx-dust'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.width = W
  canvas.height = H
  canvas.style.cssText = `${boxCss};display:none`
  host.append(canvas)
  const ctx = canvas.getContext('2d')

  const lw = Math.round(w * dpr)
  const lh = Math.round(h * dpr)
  const sample = document.createElement('canvas')
  sample.width = lw
  sample.height = lh
  const sx = sample.getContext('2d')
  sx.imageSmoothingQuality = 'high'
  sx.drawImage(img, 0, 0, lw, lh)
  const src = new Uint32Array(sx.getImageData(0, 0, lw, lh).data.buffer)
  const pts = []
  for (let i = 0; i < src.length; i++) if (src[i] >>> 24 > 24) pts.push(i)
  const n = pts.length

  const tx = new Float32Array(n)
  const ty = new Float32Array(n)
  const col = new Uint32Array(n)
  const ox = new Float32Array(n)
  const oy = new Float32Array(n)
  const vx = new Float32Array(n)
  const vy = new Float32Array(n)
  const fx0 = new Float32Array(n)
  const fy0 = new Float32Array(n)
  const fk = new Uint8Array(n)
  const delay = new Float32Array(n)
  const stiff = new Float32Array(n)
  const mass = new Float32Array(n)
  const driftAng = new Float32Array(n)

  const ovalCx = W * 0.5
  const ovalCy = H * 0.5
  const ovalRx = W * 0.48
  const ovalRy = H * 0.42
  function sampleOval() {
    const ang = Math.random() * Math.PI * 2
    const rad = Math.pow(Math.random(), 0.58)
    return [ovalCx + Math.cos(ang) * rad * ovalRx, ovalCy + Math.sin(ang) * rad * ovalRy]
  }
  const ovalAlpha = (x, y) => {
    const nx = (x - ovalCx) / ovalRx
    const ny = (y - ovalCy) / ovalRy
    const d = nx * nx + ny * ny
    if (d >= 1) return 0
    return Math.min(1, (1 - d) * 2.1)
  }

  const AMB = 1400
  const ax = new Float32Array(AMB)
  const ayFrac = new Float32Array(AMB)
  const ak = new Uint8Array(AMB)
  const aspeed = new Float32Array(AMB)
  const asize = new Float32Array(AMB)
  const acol = new Uint32Array(AMB)
  if (n > 0) {
    for (let i = 0; i < AMB; i++) {
      const s = pts[(Math.random() * n) | 0]
      ax[i] = Math.random() * W
      ak[i] = (Math.random() * 3) | 0
      ayFrac[i] = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2
      aspeed[i] = (12 + Math.random() * 16) * dpr
      asize[i] = Math.random() < 0.35 ? 2 : 1
      acol[i] = src[s]
    }
  }

  function scatter() {
    for (let i = 0; i < n; i++) {
      const px = pts[i] % lw
      tx[i] = PADX * dpr + px
      ty[i] = UP * dpr + ((pts[i] / lw) | 0)
      col[i] = src[pts[i]]
      const [sx0, sy0] = sampleOval()
      fx0[i] = sx0
      fy0[i] = sy0
      fk[i] = (Math.random() * 3) | 0
      delay[i] = 0.18 + 0.36 * (px / lw) + 0.24 * Math.random()
      stiff[i] = 16 + Math.random() * 18
      mass[i] = 0.65 + Math.random() * 0.9
      driftAng[i] = (Math.random() - 0.5) * 0.55
      ox[i] = oy[i] = vx[i] = vy[i] = 0
    }
  }
  scatter()

  const out = ctx.createImageData(W, H)
  const buf = new Uint32Array(out.data.buffer)
  const LIFE = 0.95
  const TOTAL = 0.8 + LIFE
  let id = 0
  let t = TOTAL
  let ambT = 0
  let prevT = 0
  let allowed = false
  let mx = -1e4
  let my = -1e4
  let gone = false
  const inOut = p => (p < 0.5 ? 8 * p ** 4 : 1 - (2 - 2 * p) ** 4 / 2)

  function drawAmbientWave(amount) {
    if (amount <= 0.01 || n === 0) {
      waveCanvas.style.display = 'none'
      return
    }
    waveCanvas.style.display = 'block'
    wctx.clearRect(0, 0, W, H)
    const count = Math.round(AMB * Math.min(1, amount))
    for (let i = 0; i < count; i++) {
      const x = (ax[i] + ambT * aspeed[i]) % W
      const nx = (x - W * 0.5) / ovalRx
      if (nx <= -1 || nx >= 1) continue
      const env = Math.sqrt(1 - nx * nx)
      const k = ak[i]
      const waveY = Math.sin((x / W) * (3.2 + k * 1.2) + k * 2.1 + ambT * 0.65) * 9.5 * dpr * env
      const y = ovalCy + ayFrac[i] * ovalRy * 0.85 * env + waveY
      const a = ovalAlpha(x, y) * amount * 0.44
      if (a <= 0.015) continue
      const c = acol[i]
      wctx.globalAlpha = a
      wctx.fillStyle = `rgb(${c & 255},${(c >>> 8) & 255},${(c >>> 16) & 255})`
      const sz = asize[i] * dpr
      wctx.fillRect(x, y, sz, sz)
    }
    wctx.globalAlpha = 1
  }

  function near() {
    const pad = getLogoConfig().hoverRadius * dpr
    return mx > PADX * dpr - pad && mx < PADX * dpr + lw + pad && my > UP * dpr - pad && my < UP * dpr + lh + pad
  }

  function frame(now) {
    id = 0
    if (!allowed || gone) {
      rest()
      return
    }
    const dt = Math.min(0.033, prevT ? (now - prevT) / 1000 : 0.016)
    prevT = now
    const cfg = getLogoConfig()
    t += dt * cfg.formSpeed
    ambT += dt
    const forming = t < TOTAL
    const R = cfg.hoverRadius * dpr
    const forceScale = cfg.hoverForce
    const retScale = cfg.returnSpeed
    const gap = Math.max(2, cfg.coreGap)
    const ambOn = cfg.waveAmount > 0.01

    drawAmbientWave(cfg.waveAmount)

    let logoActive = forming
    if (!forming) {
      if (near()) logoActive = true
      else {
        for (let i = 0; i < n; i++) {
          if (ox[i] || oy[i] || vx[i] || vy[i]) {
            logoActive = true
            break
          }
        }
      }
    }

    if (logoActive) {
      buf.fill(0)
      let stillMoving = false
      for (let i = 0; i < n; i++) {
        let x = tx[i]
        let y = ty[i]
        let a = 1
        if (forming) {
          const prog = Math.min(1, Math.max(0, (t - delay[i]) / LIFE))
          const e = inOut(prog)
          if (e < 1) {
            const hash = ((i * 2654435761) >>> 0) / 4294967296
            if (hash > 0.28 && e < 0.22) continue
            const densityFade = hash <= 0.28 ? 1 : Math.min(1, (e - 0.22) / 0.55)
            const driftX = Math.sin(t * 0.9 + fk[i]) * 10 * dpr
            const driftY = Math.cos(t * 0.8 + fk[i] * 1.4) * 5 * dpr
            x = fx0[i] + driftX + (tx[i] - fx0[i] - driftX) * e
            y = fy0[i] + driftY + (ty[i] - fy0[i] - driftY) * e
            a = densityFade * (0.48 + 0.52 * Math.min(1, t / 0.4)) * (e + (1 - e) * 0.72 * Math.max(0.12, ovalAlpha(x, y)))
          }
        }
        const dx = x + ox[i] - mx
        const dy = y + oy[i] - my
        const d2 = dx * dx + dy * dy
        if (d2 < R * R) {
          const d = Math.sqrt(d2)
          const fall = 1 - d / R
          const soft = fall * fall
          const inv = 1 / Math.max(d, Math.max(6, gap) * dpr)
          const rx = dx * inv
          const ry = dy * inv
          const cs = Math.cos(driftAng[i])
          const sn = Math.sin(driftAng[i])
          const f = (soft * 540 * forceScale * dpr) / mass[i]
          vx[i] += (rx * cs - ry * sn) * f * dt
          vy[i] += (rx * sn + ry * cs) * f * dt
        }
        if (ox[i] || oy[i] || vx[i] || vy[i]) {
          const k = stiff[i] * retScale
          const damp = 6.5 * Math.sqrt(retScale)
          vx[i] += (-k * ox[i] - damp * vx[i]) * dt
          vy[i] += (-k * oy[i] - damp * vy[i]) * dt
          ox[i] += vx[i] * dt
          oy[i] += vy[i] * dt
          if (Math.abs(ox[i]) + Math.abs(oy[i]) < 0.25 && Math.abs(vx[i]) + Math.abs(vy[i]) < 3) {
            ox[i] = oy[i] = vx[i] = vy[i] = 0
          } else {
            stillMoving = true
          }
        }
        const X = Math.round(x + ox[i])
        const Y = Math.round(y + oy[i])
        if (X >= 0 && Y >= 0 && X < W && Y < H && a > 0) {
          const c = col[i]
          buf[Y * W + X] = a >= 1 ? c : ((c & 0xffffff) | (((c >>> 24) * a) << 24)) >>> 0
        }
      }
      ctx.clearRect(0, 0, W, H)
      ctx.putImageData(out, 0, 0)
      canvas.style.display = 'block'
      img.style.opacity = '0'
      logoActive = forming || stillMoving || near()
    } else {
      canvas.style.display = 'none'
      img.style.opacity = ''
    }

    if (ambOn || logoActive || near()) id = requestAnimationFrame(frame)
    else rest()
  }

  function wake() {
    if (id || gone || !allowed) return
    prevT = 0
    id = requestAnimationFrame(frame)
  }

  function rest() {
    cancelAnimationFrame(id)
    id = 0
    canvas.style.display = 'none'
    if (getLogoConfig().waveAmount <= 0.01) waveCanvas.style.display = 'none'
    img.style.opacity = ''
  }

  function move(event) {
    if (!allowed || event.pointerType === 'touch') return
    const q = img.getBoundingClientRect()
    mx = (event.clientX - q.left + PADX) * dpr
    my = (event.clientY - q.top + UP) * dpr
    if (near()) wake()
  }
  const leave = () => {
    mx = my = -1e4
  }
  addEventListener('pointermove', move, {passive: true})
  document.addEventListener('pointerleave', leave)

  return {
    img,
    moved: () => layout() !== builtAt,
    wake,
    get busy() {
      return !!id
    },
    allow(value) {
      allowed = value
      if (!value) {
        t = TOTAL
        leave()
        ox.fill(0)
        oy.fill(0)
        waveCanvas.style.display = 'none'
        rest()
      } else if (getLogoConfig().waveAmount > 0.01) {
        wake()
      }
    },
    play() {
      scatter()
      t = 0
      wake()
    },
    stop() {
      gone = true
      rest()
      waveCanvas.remove()
      canvas.remove()
      host.classList.remove('fx-logo-host', 'fx-logo-card')
      img.classList.remove('fx-logo-el')
      removeEventListener('pointermove', move)
      document.removeEventListener('pointerleave', leave)
    },
  }
}
