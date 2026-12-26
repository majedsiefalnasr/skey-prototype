import {BACKGROUND_EFFECTS} from '../core/background-effects.js'

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'

const FRAG = `precision highp float;
uniform vec2 uSize;uniform vec2 uOrigin;uniform float uDpr;uniform float uCanvasH;
uniform vec4 uOrb[7];uniform float uKind[7];uniform float uAlpha[7];
uniform vec3 uAccent;uniform vec3 uSurface;
uniform int uFx;uniform float uGain;uniform float uOpacity;uniform vec4 uMask;uniform sampler2D uGlyphs;
uniform int uUseImg;uniform sampler2D uImg;uniform float uImgAspect;uniform float uImgAlign;
uniform float uTime;
float gTone;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 imgUv(vec2 p) {
  vec2 q = clamp(p / max(uSize, vec2(1.0)), 0.0, 1.0);
  float boxAspect = uSize.x / max(1.0, uSize.y);
  vec2 uv = q;
  if (boxAspect > uImgAspect) {
    float sc = uImgAspect / boxAspect;
    uv.y = q.y * sc + uImgAlign * (1.0 - sc);
  } else {
    float sc = boxAspect / uImgAspect;
    uv.x = q.x * sc + 0.5 * (1.0 - sc);
  }
  return clamp(uv, 0.0, 1.0);
}

vec4 scene(vec2 p, float soft) {
  if (uUseImg == 1) {
    vec2 uv = imgUv(p);
    vec4 tex;
    if (soft > 0.0) {
      vec2 stepUv = (soft * 24.0) / max(uSize, vec2(1.0));
      vec4 acc = texture2D(uImg, uv) * 0.25;
      acc += texture2D(uImg, clamp(uv + vec2(stepUv.x, 0.0), 0.0, 1.0)) * 0.125;
      acc += texture2D(uImg, clamp(uv - vec2(stepUv.x, 0.0), 0.0, 1.0)) * 0.125;
      acc += texture2D(uImg, clamp(uv + vec2(0.0, stepUv.y), 0.0, 1.0)) * 0.125;
      acc += texture2D(uImg, clamp(uv - vec2(0.0, stepUv.y), 0.0, 1.0)) * 0.125;
      acc += texture2D(uImg, clamp(uv + stepUv, 0.0, 1.0)) * 0.0625;
      acc += texture2D(uImg, clamp(uv - stepUv, 0.0, 1.0)) * 0.0625;
      acc += texture2D(uImg, clamp(uv + vec2(stepUv.x, -stepUv.y), 0.0, 1.0)) * 0.0625;
      acc += texture2D(uImg, clamp(uv + vec2(-stepUv.x, stepUv.y), 0.0, 1.0)) * 0.0625;
      tex = acc;
    } else {
      tex = texture2D(uImg, uv);
    }
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    float isDark = step(dot(uSurface, vec3(0.299, 0.587, 0.114)), 0.5);
    gTone = clamp(mix(1.0 - lum, lum, isDark) * tex.a, 0.0, 1.0);
    return tex;
  }
  vec3 c = uSurface; float a = 0.0; gTone = 0.0;
  for (int i = 0; i < 7; i++) {
    vec4 o = uOrb[i]; if (o.z <= 0.0) continue;
    float s = soft > 0.0 ? max(1.5, o.z * soft) : 1.5;
    float d = length(p - o.xy);
    float cov = (1.0 - smoothstep(o.z - s, o.z + s, d)) * uAlpha[i];
    vec2 h = o.xy + o.z * (uKind[i] > 0.5 ? vec2(-0.40, -0.48) : vec2(-0.32, -0.40));
    float r = clamp(length(p - h) / (o.z * 1.42), 0.0, 1.0);
    float m = uKind[i] > 0.5
      ? mix(0.22, 0.96, smoothstep(0.0, 0.55, r))
      : (r < 0.45 ? mix(0.08, 0.34, r / 0.45) : mix(0.34, 0.54, (r - 0.45) / 0.55));
    vec3 oc = mix(uSurface, uAccent, m);
    c = mix(c, oc, a + cov > 0.0 ? cov / (cov + a * (1.0 - cov)) : 0.0);
    a = cov + a * (1.0 - cov);
    float tone = uKind[i] > 0.5 ? mix(0.25, 1.0, r) : mix(0.10, 0.80, pow(r, 1.2));
    gTone = max(gTone * (1.0 - cov), tone * (uKind[i] > 0.5 ? cov : min(cov * 1.75, 1.0) * 0.78));
  }
  return vec4(c, a);
}

float bayer2(vec2 a){a=floor(a);return fract(a.x/2.+a.y*a.y*.75);}
float bayer8(vec2 a){return bayer2(a*.25)*.0625+bayer2(a*.5)*.25+bayer2(a);}
float fade(vec2 p){
  vec2 q=p/max(uSize, vec2(1.0));float m=1.;
  if(uMask.x>.5&&uMask.x<1.5)
    m=uMask.y<=uMask.z?smoothstep(uMask.y,uMask.z,q.x):1.-smoothstep(uMask.z,uMask.y,q.x);
  else if(uMask.x>1.5&&uMask.x<2.5)
    m=uMask.y<=uMask.z?smoothstep(uMask.y,uMask.z,q.y):1.-smoothstep(uMask.z,uMask.y,q.y);
  else if(uMask.x>2.5)
    m=smoothstep(uMask.y,uMask.y+.14,q.x)*(1.-smoothstep(uMask.z-.14,uMask.z,q.x));
  if(uMask.w>.5)m*=1.-smoothstep(.62,1.,q.y);
  return m;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uCanvasH-gl_FragCoord.y)/uDpr-uOrigin;
  vec4 o=vec4(0.);
  if(uFx==0){
    vec4 s=scene(p, 0.0);
    float a=s.a*fade(p)*uGain;
    o=vec4(s.rgb,clamp(a,0.,1.));
  } else if(uFx==1){
    float gs = 3.0;
    vec2 drift1 = vec2(-uTime * 14.0, sin(uTime * 0.55 + p.x * 0.012) * 5.0);
    vec2 dp1 = p + drift1;
    vec2 c1 = floor(dp1 / gs);
    float n1 = hash21(c1);
    float n2 = hash21(c1 * 1.37 + 19.3);
    vec4 s = scene(p, uUseImg == 1 ? 0.03 : 0.28);
    float f = fade(p);
    float v1 = gTone * f;
    float twinkle = 0.72 + 0.28 * sin(uTime * 2.4 + n1 * 6.28318);
    vec2 jitter = vec2(
      0.5 + (n1 - 0.5) * 0.5 + sin(uTime * 1.1 + n2 * 6.28318) * 0.14,
      0.5 + (n2 - 0.5) * 0.5 + cos(uTime * 0.9 + n1 * 6.28318) * 0.14
    );
    float d1 = length(fract(dp1 / gs) - jitter);
    float density = uUseImg == 1 ? clamp(0.28 + v1 * 0.92, 0.0, 0.94) : clamp(v1 * 0.98, 0.0, 0.88);
    float speck1 = step(1.0 - density, n1);
    float r1 = 0.24 + 0.22 * n2;
    float a1 = (1.0 - smoothstep(r1 * 0.5, r1 * 1.15, d1)) * speck1 * twinkle;

    float gs2 = 4.5;
    vec2 drift2 = vec2(-uTime * 8.5, cos(uTime * 0.42 + p.y * 0.015) * 4.0);
    vec2 dp2 = p + drift2;
    vec2 c2 = floor(dp2 / gs2);
    float m1 = hash21(c2 + 73.1);
    float m2 = hash21(c2 * 1.91 + 7.7);
    float density2 = uUseImg == 1 ? clamp(0.18 + v1 * 0.55, 0.0, 0.72) : clamp(v1 * 0.55, 0.0, 0.65);
    float speck2 = step(1.0 - density2, m1);
    vec2 j2 = vec2(0.5 + (m1 - 0.5) * 0.55, 0.5 + (m2 - 0.5) * 0.55);
    float d2 = length(fract(dp2 / gs2) - j2);
    float a2 = (1.0 - smoothstep(0.12, 0.34, d2)) * speck2 * 0.65;

    if (uUseImg == 1) {
      float dustA = clamp((a1 + a2) * f * 0.95, 0.0, 1.0);
      float baseA = s.a * f * 0.42;
      float combinedA = clamp((baseA + dustA * (1.0 - baseA)) * uGain * 1.15, 0.0, 1.0);
      vec3 dustCol = clamp(s.rgb * 1.18 + 0.06, 0.0, 1.0);
      vec3 mixedCol = mix(s.rgb, dustCol, clamp(dustA * 0.85, 0.0, 1.0));
      o = vec4(mixedCol, combinedA);
    } else {
      float aOut = clamp((a1 + a2) * uGain * 1.3, 0.0, 1.0);
      o = vec4(uAccent, aOut);
    }
  } else if(uFx==2){
    vec2 c=floor(p/3.);vec2 q=(c+.5)*3.;vec4 s=scene(q,0.);
    float f=fade(p);
    float v=gTone*f;
    float thr=uUseImg==1?clamp(gTone*0.86+0.14*s.a,0.,1.)*f:v;
    vec3 col=uUseImg==1?s.rgb:uAccent;
    o=vec4(col,step(bayer8(c)+.02,thr)*uGain);
  } else if(uFx==3){
    vec2 g=vec2(8.,12.);vec2 c=floor(p/g);vec2 q=(c+.5)*g;vec4 s=scene(q,0.);
    float f=fade(p);
    float v=clamp(gTone*f,0.,.999);
    float gLvl=uUseImg==1?clamp((0.20+gTone*0.80)*f,0.,.999):v;
    float n=floor(gLvl*10.);vec2 fr=fract(p/g);
    float k=texture2D(uGlyphs,vec2((n+fr.x)/10.,fr.y)).a;
    vec3 col=uUseImg==1?s.rgb:uAccent;
    o=vec4(col,k*uGain);
  } else if(uFx==4){
    float z=6.;mat2 r=mat2(.7071,-.7071,.7071,.7071);
    vec2 u=r*p/z;
    vec2 q=(floor(u)+.5)*z*r;
    vec4 s=scene(q,0.);
    float f=fade(p);
    float v=gTone*f;
    float hLvl=uUseImg==1?clamp((0.14+gTone*0.86)*f,0.,1.):clamp(v,0.,1.);
    float d=length(fract(u)-.5)*z;float rad=sqrt(hLvl)*z*.56;
    vec3 col=uUseImg==1?s.rgb:uAccent;
    o=vec4(col,smoothstep(rad+.45,rad-.45,d)*step(.02,hLvl)*uGain);
  } else if(uFx==5){
    float z=4.;float y=(floor(p.y/z)+.5)*z;vec4 s=scene(vec2(p.x,y),0.);
    float f=fade(p);
    float v=gTone*f;
    float sLvl=uUseImg==1?clamp((0.20+gTone*0.80)*f,0.,1.):v;
    float d=abs(p.y-y);float w=sLvl*z*.5;
    vec3 col=uUseImg==1?s.rgb:uAccent;
    o=vec4(col,smoothstep(w+.35,w-.35,d)*step(.03,sLvl)*uGain);
  } else {
    vec4 s=scene(p, uUseImg == 1 ? 0.35 : 0.22);
    float a=s.a*fade(p)*uGain*0.92;
    o=vec4(s.rgb,clamp(a,0.,1.));
  }
  o.a = clamp(o.a * uOpacity, 0., 1.);
  gl_FragColor=vec4(o.rgb*o.a,o.a);
}`

const ASCII_CHARS = [...' ·:-=+*#%@']

function glyphAtlas(dpr) {
  const w = 8 * dpr
  const h = 12 * dpr
  const c = document.createElement('canvas')
  c.width = w * 10
  c.height = h
  const x = c.getContext('2d')
  x.font = `600 ${11 * dpr}px ui-monospace, Menlo, Consolas, monospace`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  ASCII_CHARS.forEach((ch, i) => x.fillText(ch, (i + 0.5) * w, h * 0.54))
  return c
}

export function createBackgroundRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer: true,
  })
  // A context that is missing or already lost leaves the plain CSS background.
  if (!gl || gl.isContextLost()) return null
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null
    gl.attachShader(prog, s)
  }
  gl.linkProgram(prog)
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(prog, 0, 'a')
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'a'), 2, gl.FLOAT, false, 0, 0)
  const U = name => gl.getUniformLocation(prog, name)
  const u = Object.fromEntries(
    ['uSize', 'uOrigin', 'uDpr', 'uCanvasH', 'uOrb', 'uKind', 'uAlpha', 'uAccent', 'uSurface', 'uFx', 'uGain', 'uOpacity', 'uMask', 'uGlyphs', 'uUseImg', 'uImg', 'uImgAspect', 'uImgAlign', 'uTime'].map(n => [n, U(n)])
  )
  let dpr = 0
  let imgTex = null
  let uploadedVersion = -1
  let imgAspect = 1
  const emptyTex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, emptyTex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]))
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

  return {
    lost: () => gl.isContextLost(),
    // A browser keeps only a few live contexts.
    dispose: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
    resize(w, h) {
      const next = Math.min(devicePixelRatio || 1, 2)
      const W = Math.max(1, Math.round(w * next))
      const H = Math.max(1, Math.round(h * next))
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W
        canvas.height = H
      }
      if (dpr !== next) {
        dpr = next
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glyphAtlas(dpr))
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      }
      gl.disable(gl.SCISSOR_TEST)
      gl.viewport(0, 0, W, H)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.SCISSOR_TEST)
    },
    draw({x, y, w, h, orbs, fx, gain, opacity = 1, mask, image = null, imageVersion = 0, imageAlign = 0.5, accent, surface, time = 0}) {
      if (w < 1 || h < 1) return
      gl.scissor(Math.round(x * dpr), Math.round(canvas.height - (y + h) * dpr), Math.round(w * dpr), Math.round(h * dpr))
      const orb = new Float32Array(28)
      const kind = new Float32Array(7)
      const alpha = new Float32Array(7)
      orbs.forEach((o, i) => {
        orb.set([o.x, o.y, o.r, 0], i * 4)
        kind[i] = o.small ? 1 : 0
        alpha[i] = o.a
      })
      const useImg = !!(image && image.complete && image.naturalWidth)
      gl.activeTexture(gl.TEXTURE1)
      if (useImg) {
        if (uploadedVersion !== imageVersion) {
          imgTex ||= gl.createTexture()
          gl.bindTexture(gl.TEXTURE_2D, imgTex)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
          imgAspect = image.naturalWidth / Math.max(1, image.naturalHeight)
          uploadedVersion = imageVersion
        } else {
          gl.bindTexture(gl.TEXTURE_2D, imgTex)
        }
      } else {
        gl.bindTexture(gl.TEXTURE_2D, emptyTex)
        uploadedVersion = -1
      }
      gl.uniform1i(u.uGlyphs, 0)
      gl.uniform1i(u.uImg, 1)
      gl.uniform1i(u.uUseImg, useImg ? 1 : 0)
      gl.uniform1f(u.uImgAspect, imgAspect)
      gl.uniform1f(u.uImgAlign, imageAlign)
      gl.uniform2f(u.uSize, w, h)
      gl.uniform2f(u.uOrigin, x, y)
      gl.uniform1f(u.uDpr, dpr)
      gl.uniform1f(u.uCanvasH, canvas.height)
      gl.uniform4fv(u.uOrb, orb)
      gl.uniform1fv(u.uKind, kind)
      gl.uniform1fv(u.uAlpha, alpha)
      gl.uniform3fv(u.uAccent, accent)
      gl.uniform3fv(u.uSurface, surface)
      gl.uniform1i(u.uFx, BACKGROUND_EFFECTS.indexOf(fx))
      gl.uniform1f(u.uGain, gain)
      gl.uniform1f(u.uOpacity, opacity)
      gl.uniform4fv(u.uMask, mask || [0, 0, 0, 0])
      gl.uniform1f(u.uTime, time)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
}

const HOME_ORBS = [
  [-2, 62, 6, 0.95, 1, 18, 34, -30, 1.12, 0.4],
  [66, 8, 30, 0.5, 0, 26, -38, 28, 0.92, 1.3],
  [88, 12, 8, 0.9, 1, 20, -32, 34, 1.1, 2.1],
  [36, 72, 24, 0.45, 0, 28, 32, -28, 0.92, 3.0],
  [12, 16, 16, 0.35, 0, 24, 30, 26, 1.08, 4.2],
  [16, 18, 4, 0.8, 1, 16, 26, -24, 1.14, 5.1],
  [22, 84, 6, 0.85, 1, 22, 36, -26, 0.9, 0.9],
]

const driftWave = (t, period, phase = 0) => Math.sin((t / period) * Math.PI * 2 + phase)

export function homeOrbs(w, h, t) {
  const vmax = Math.max(innerWidth, innerHeight) / 100
  const vmin = Math.min(innerWidth, innerHeight) / 100
  const all = HOME_ORBS.map(([l, top, s, a, small, period, dx, dy, k, phase]) => {
    const ex = driftWave(t, period, phase) * 0.5 + 0.5
    const ey = driftWave(t, period * 1.27, phase + 1.15) * 0.5 + 0.5
    const er = driftWave(t, period * 1.43, phase + 2.3) * 0.5 + 0.5
    const d = s * vmax
    return {
      x: (l / 100) * w + d / 2 + dx * vmin * (ex - 0.5) * 1.3,
      y: (top / 100) * h + d / 2 + dy * vmin * (ey - 0.5) * 1.25,
      r: (d / 2) * (1 + (k - 1) * er),
      a,
      small,
    }
  })
  return [...all.filter(o => o.small), ...all.filter(o => !o.small)]
}

export const SHELL_SCENES = {
  topbar: {
    gain: 0.42,
    mask: () => [0, 0, 0, 0],
    imgMask: () => [2, 0.98, 0.04, 0],
    imgAlign: 0,
    orbs: [
      [0.24, 0.92, 44, 0.8, 0, 24, 150, -32, 0.2],
      [0.22, 0.3, 11, 0.95, 1, 18, 120, 28, 1.4],
      [0.74, 0.96, 46, 0.8, 0, 28, -160, -34, 2.7],
      [0.72, 0.28, 10, 0.95, 1, 16, -110, 28, 3.8],
    ],
  },
  side: {
    gain: 0.42,
    mask: () => [2, 0.35, 0.82, 0],
    imgMask: () => [2, 0.0, 0.72, 0],
    imgAlign: 1,
    orbs: [
      [0.64, 0.82, 132, 0.8, 0, 26, -90, -140, 0.6],
      [0.34, 0.68, 26, 0.95, 1, 19, 85, -130, 1.9],
      [0.26, 0.94, 88, 0.7, 0, 23, 80, -115, 3.2],
    ],
  },
  header: {
    gain: 0.42,
    mask: rtl => (rtl ? [1, 0.7, 0.36, 1] : [1, 0.3, 0.64, 1]),
    imgMask: rtl => (rtl ? [1, 0.76, 0.24, 1] : [1, 0.24, 0.76, 1]),
    imgAlign: 0,
    orbs: [
      [0.82, 0.22, 120, 0.8, 0, 24, -220, 52, 0.4],
      [0.64, 0.52, 24, 0.95, 1, 18, 160, -44, 1.8],
      [0.92, 0.72, 44, 0.9, 1, 21, -150, -48, 3.1],
    ],
  },
  footer: {
    gain: 0.42,
    mask: () => [2, 0.18, 0.85, 0],
    imgMask: () => [2, 0.0, 0.72, 0],
    imgAlign: 1,
    orbs: [
      [0.22, 0.88, 150, 0.75, 0, 25, 220, -68, 0.3],
      [0.58, 0.96, 190, 0.72, 0, 29, -240, -76, 1.6],
      [0.82, 0.68, 46, 0.9, 1, 20, -170, -56, 2.9],
      [0.36, 0.58, 22, 0.9, 1, 17, 150, -48, 4.1],
    ],
  },
}

export function shellOrbs(place, w, h, t, rtl = false) {
  return SHELL_SCENES[place].orbs.map(([x, y, r, a, small, period, dx, dy, phase = 0]) => {
    const ex = driftWave(t, period, phase)
    const ey = driftWave(t, period * 1.23, phase + 1.1)
    const px = x * w + dx * ex
    return {x: rtl ? w - px : px, y: y * h + dy * ey, r, a, small}
  })
}
