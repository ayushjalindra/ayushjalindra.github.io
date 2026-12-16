/* ==========================================================================
   AYUSH KUMAWAT — ARCHITECTURAL 3D GPU PARTICLE & TRANSPARENT WATER ENGINE
   Pass 1: 200x112 Optical-Grade Transparent Liquid Ripples (Zero Background)
   Pass 2: Up to 200K Pure-Particle 3D Structures with Curl-Fluid Scatter
   ========================================================================== */

(function () {
  'use strict';

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isTouch =
    window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const isSmall = () => window.innerWidth < 768;

  // Hyperloop CAD Subsystem Readout (100% Grounded in CV)
  const HYPERLOOP_DATA = {
    chassis: {
      status: 'ACTIVE DESIGN, FEA & FABRICATION',
      tools: 'FUSION 360 · SOLIDWORKS · ANSYS',
      title: 'Pod Chassis Structural Frame',
      desc: 'Designing the primary hyperloop pod chassis in Fusion 360 and SolidWorks, validating structural load paths in ANSYS, and participating directly in mechanical manufacturing of the fabricated chassis.',
      role: 'Junior Core Member — Infrastructure Domain, Team Levitate Hyperloop',
    },
    battery: {
      status: 'SUBSYSTEM PACKAGING · ACTIVE',
      tools: 'FUSION 360 · SOLIDWORKS',
      title: 'VFD Battery Bay Placement',
      desc: 'Integrating the Variable Frequency Drive (VFD) battery packaging within the pod chassis structure to balance mass distribution, structural support, and clearance tolerances.',
      role: 'Chassis Subsystem Integration — Team Levitate Hyperloop',
    },
    lim: {
      status: 'PROPULSION INTEGRATION · ACTIVE',
      tools: 'FUSION 360 · SOLIDWORKS · ANSYS',
      title: 'LIM Propulsion Subsystem',
      desc: 'Coordinating Linear Induction Motor (LIM) placement inside the structural chassis frame alongside VFD battery layout and finite element verification.',
      role: 'Structural & Mechanical Integration — Team Levitate Hyperloop',
    },
    track: {
      status: 'INFRASTRUCTURE DESIGN · ACTIVE',
      tools: 'INFRASTRUCTURE DOMAIN',
      title: 'Track & Guideway Design',
      desc: 'Working on the track and guideway infrastructure design supporting pod operation as part of Team Levitate’s Infrastructure Domain.',
      role: 'Track Infrastructure Development — Team Levitate Hyperloop',
    },
    tube: {
      status: 'PLANNED NEXT ENGINEERING PHASE',
      tools: 'UPCOMING ROADMAP',
      title: 'Tube Design & Material Selection',
      desc: 'Following ongoing chassis manufacturing and track design, tube structural design and material selection are slated as the next phase of the infrastructure roadmap.',
      role: 'Planned Next Phase — Infrastructure Domain Roadmap',
    },
  };

  const state = {
    lowMotion: prefersReduced,
    activeSection: 0,
    activeShape: 0,
    particleCount: 0,
    mouseNDC: { x: 99, y: 99 },
    prevMouseUV: { x: 0.5, y: 0.5 },
    hasPrevMouse: false,
    mouseActive: false,
    scrollVelocity: 0,
    lastScrollY: window.scrollY || 0,
    lastBurstAt: 0,
    tabHidden: document.hidden,
    autoDowngraded: false,
  };

  /* ------------------------------------------------------------------------
     SILENT HARDWARE-ADAPTIVE PARTICLE BUDGET
  ------------------------------------------------------------------------ */
  function computeParticleBudget() {
    if (state.lowMotion) return 32000;
    if (isSmall() || isTouch) return 52000;
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    if (state.autoDowngraded) return 85000;
    if (window.innerWidth >= 1024 && cores >= 4 && mem >= 4) return 200000;
    return 110000;
  }

  /* ------------------------------------------------------------------------
     200 x 112 HIGH-RESOLUTION TRANSPARENT 2D SHALLOW-WATER RIPPLE ENGINE
     Completely still & invisible at rest; wakes ONLY on user interaction!
  ------------------------------------------------------------------------ */
  function createWaterSim() {
    const W = 200;
    const H = 112;
    const N = W * H;

    let curr = new Float32Array(N);
    let prev = new Float32Array(N);
    let next = new Float32Array(N);
    const texData = new Uint8Array(N * 4);

    for (let i = 0; i < N; i++) {
      const p4 = i * 4;
      texData[p4]     = 128;
      texData[p4 + 1] = 128;
      texData[p4 + 2] = 128;
      texData[p4 + 3] = 0;
    }

    function splash(u, v, radius, strength) {
      const cx = u * (W - 1);
      const cy = v * (H - 1);
      const r = Math.max(2.2, radius);
      const rSq = r * r;
      const x0 = Math.max(2, Math.floor(cx - r));
      const x1 = Math.min(W - 3, Math.ceil(cx + r));
      const y0 = Math.max(2, Math.floor(cy - r));
      const y1 = Math.min(H - 3, Math.ceil(cy + r));

      for (let y = y0; y <= y1; y++) {
        const dy = y - cy;
        const row = y * W;
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          const dSq = dx * dx + dy * dy;
          if (dSq < rSq) {
            const fall = Math.cos((Math.sqrt(dSq) / r) * Math.PI * 0.5);
            const val = curr[row + x] + fall * fall * strength;
            curr[row + x] = val > 2.0 ? 2.0 : val < -2.0 ? -2.0 : val;
          }
        }
      }
    }

    function stroke(u0, v0, u1, v1, strength) {
      const du = u1 - u0;
      const dv = v1 - v0;
      const dist = Math.sqrt(du * du + dv * dv);
      const steps = Math.min(16, Math.max(1, Math.ceil(dist * 64)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        splash(u0 + du * t, v0 + dv * t, 3.3, strength);
      }
    }

    function scrollDisturb(vel) {
      const amp = Math.min(0.48, Math.abs(vel) * 0.00018);
      if (amp < 0.035) return;
      const yRow = Math.floor(H * (vel > 0 ? 0.20 : 0.80));
      const row = yRow * W;
      const phase = performance.now() * 0.004;
      for (let x = 6; x < W - 6; x += 6) {
        const val = curr[row + x] + Math.sin(x * 0.28 + phase) * amp;
        curr[row + x] = Math.max(-1.8, Math.min(1.8, val));
      }
    }

    function step(lowMotion) {
      const damping = lowMotion ? 0.948 : 0.978;
      let maxEnergy = 0;

      for (let y = 1; y < H - 1; y++) {
        const row = y * W;
        const up = row - W;
        const dn = row + W;
        for (let x = 1; x < W - 1; x++) {
          const i = row + x;
          let h = ((curr[i - 1] + curr[i + 1] + curr[up + x] + curr[dn + x]) * 0.5 - prev[i]) * damping;
          if (h > 2.0) h = 2.0;
          else if (h < -2.0) h = -2.0;
          if (Math.abs(h) < 0.00035) h = 0;
          next[i] = h;
        }
      }

      // Soft absorbing boundary edges
      for (let x = 0; x < W; x++) {
        next[x] = 0;
        next[(H - 1) * W + x] = 0;
        next[W + x] *= 0.84;
        next[(H - 2) * W + x] *= 0.84;
      }
      for (let y = 0; y < H; y++) {
        next[y * W] = 0;
        next[y * W + (W - 1)] = 0;
        next[y * W + 1] *= 0.84;
        next[y * W + (W - 2)] *= 0.84;
      }

      const tmp = prev;
      prev = curr;
      curr = next;
      next = tmp;

      for (let y = 1; y < H - 1; y++) {
        const row = y * W;
        for (let x = 1; x < W - 1; x++) {
          const i = row + x;
          const h = curr[i];
          const gx = (curr[i + 1] - curr[i - 1]) * 2.1;
          const gy = (curr[i + W] - curr[i - W]) * 2.1;
          const energy = Math.min(1.0, Math.abs(h) * 1.65 + (Math.abs(gx) + Math.abs(gy)) * 0.82);
          if (energy > maxEnergy) maxEnergy = energy;

          const p4 = i * 4;
          texData[p4]     = Math.max(0, Math.min(255, Math.round((h * 0.5 + 0.5) * 255)));
          texData[p4 + 1] = Math.max(0, Math.min(255, Math.round((gx * 0.5 + 0.5) * 255)));
          texData[p4 + 2] = Math.max(0, Math.min(255, Math.round((gy * 0.5 + 0.5) * 255)));
          texData[p4 + 3] = Math.max(0, Math.min(255, Math.round(energy * 255)));
        }
      }
      return maxEnergy > 0.0009;
    }

    return { W, H, texData, splash, stroke, scrollDisturb, step };
  }

  /* ------------------------------------------------------------------------
     CRYSTAL-CLEAR OPTICAL WATER RIPPLE SHADER FOR LIGHT BACKGROUND
     Calm pixels are discarded -> 100% clear light canvas at rest!
     Active ripples render paired cerulean refraction ribbons + white sunlit crests
  ------------------------------------------------------------------------ */
  const RIPPLE_VERT = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;

  const RIPPLE_FRAG = /* glsl */ `
    varying vec2 vUv;
    uniform sampler2D uWaveTex;

    void main() {
      vec4 w = texture2D(uWaveTex, vUv);
      float energy = w.a;
      if (energy < 0.0025) discard;

      float waveH = (w.r - 0.5) * 2.0;
      vec2  waveG = (w.gb - 0.5) * 2.0;

      // Physical liquid surface normal & directional sunlit refraction
      vec3 normal   = normalize(vec3(waveG * 3.6, 1.0));
      vec3 keyLight = normalize(vec3(0.42, 0.62, 0.66));
      vec3 rimLight = normalize(vec3(-0.52, -0.36, 0.78));

      // Paired sunlit crest + opposite aquatic refraction slope (real crystal water on white!)
      float litSlope  = dot(waveG, normalize(vec2(0.45, 0.65)));
      float darkSide  = smoothstep(0.02, 0.42, -litSlope);
      float brightSide = smoothstep(0.02, 0.40, litSlope);

      float specCore  = pow(max(dot(normal, keyLight), 0.0), 48.0);
      float specRim   = pow(max(dot(normal, rimLight), 0.0), 20.0);
      float fresnel   = pow(1.0 - max(normal.z, 0.0), 1.55);
      float crestRing = smoothstep(0.02, 0.28, abs(waveH));

      // Crystal spring-water colors calibrated for bright alabaster canvas
      vec3 crystalShadow = vec3(0.04, 0.36, 0.49);
      vec3 crystalAqua   = vec3(0.09, 0.62, 0.74);
      vec3 sunlitWhite   = vec3(1.00, 1.00, 1.00);
      vec3 warmGlint     = vec3(0.76, 0.56, 0.24);

      vec3 col = mix(crystalAqua, crystalShadow, darkSide * 0.78);
      col = mix(col, sunlitWhite, clamp(brightSide * 0.62 + specCore * 0.92, 0.0, 0.96));
      col = mix(col, warmGlint, specRim * 0.22);

      float fadeIn = smoothstep(0.0025, 0.036, energy);
      float alpha = clamp(
        (fresnel * 0.42 + darkSide * 0.28 + brightSide * 0.22 + crestRing * 0.10 + specCore * 0.55) * fadeIn,
        0.0,
        0.64
      );

      gl_FragColor = vec4(col, alpha);
    }
  `;

  /* ------------------------------------------------------------------------
     CINEMA-GRADE PURE-PARTICLE SHADER WITH 6-TAP CURL-FLUID SCATTER & BOKEH
     ZERO circular blackhole voids — true 3D multi-directional eddy dispersion
  ------------------------------------------------------------------------ */
  const PARTICLE_VERT = /* glsl */ `
    attribute vec3 aShape1;
    attribute vec3 aShape2;
    attribute vec3 aShape3;
    attribute vec4 aBurst; // xyz: unique 3D scatter vector, w: unique particle seed [0..1]
    attribute vec3 aStyle; // x: size, y: colorMix, z: alpha

    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uScaleFactor;
    uniform vec4  uShapeW;
    uniform float uScrollFade;
    uniform float uBurstAmp;
    uniform vec3  uTrailO[6];
    uniform vec3  uTrailD[6];
    uniform float uTrailW[6];
    uniform vec3  uCursorVel;
    uniform vec3  uShockPos;
    uniform float uShockAge;
    uniform float uShockPower;
    uniform float uFocusDepth;

    varying float vColorMix;
    varying float vAlpha;
    varying float vEnergy;
    varying float vBokeh;

    // Lightweight divergence-free trigonometric 3D curl eddy
    vec3 curlEddy(vec3 p, float t) {
      float sx = sin(p.y * 0.85 + t * 1.35) + cos(p.z * 0.92 - t * 1.10);
      float sy = sin(p.z * 0.85 + t * 1.25) + cos(p.x * 0.92 + t * 1.05);
      float sz = sin(p.x * 0.85 - t * 1.18) + cos(p.y * 0.92 + t * 1.28);
      return normalize(vec3(sx, sy, sz) + vec3(0.0001));
    }

    void main() {
      vec3 pos =
        position * uShapeW.x +
        aShape1  * uShapeW.y +
        aShape2  * uShapeW.z +
        aShape3  * uShapeW.w;

      float seed = aBurst.w;
      float ph = seed * 6.2831853;

      // Whisper-subtle living architectural breath
      pos += vec3(
        sin(uTime * 0.68 + ph) * 0.013,
        cos(uTime * 0.62 + ph * 1.2) * 0.013,
        sin(uTime * 0.54 + ph * 0.8) * 0.010
      );

      float energy = 0.0;

      // Silky elastic curl dispersion when morphing between 3D architectures
      if (uBurstAmp > 0.001) {
        float twist = uBurstAmp * 2.4;
        vec3 curl = vec3(
          aBurst.x * cos(twist) - aBurst.z * sin(twist),
          aBurst.y + sin(ph + uTime * 2.5) * 0.28,
          aBurst.x * sin(twist) + aBurst.z * cos(twist)
        );
        pos += curl * (uBurstAmp * 3.8);
        energy += uBurstAmp * 0.78;
      }

      // Unique per-particle 3D eddy + chaotic burst direction (NO ring, NO blackhole!)
      vec3 eddy = curlEddy(pos * 0.75 + aBurst.xyz, uTime);
      vec3 chaosDir = normalize(aBurst.xyz * 0.72 + eddy * 0.65);

      // 6-tap organic curl-fluid cursor scatter with per-particle radius & throw energy
      float baseFieldR = 2.25;
      float localR = baseFieldR * (0.52 + seed * 0.88);
      float throwAmp = 0.50 + seed * 1.95;

      for (int i = 0; i < 6; i++) {
        float w = uTrailW[i];
        if (w > 0.006) {
          vec3 rel = pos - uTrailO[i];
          float proj = dot(rel, uTrailD[i]);
          vec3 perp = rel - uTrailD[i] * proj;
          float dist = length(perp);
          if (dist < localR && dist > 0.001) {
            float t = 1.0 - dist / localR;
            float fall = t * (0.42 + 0.58 * t);
            vec3 radial = perp / dist;
            vec3 sprayDir = normalize(chaosDir * 0.90 + radial * 0.30 + uCursorVel * 0.58);
            pos += sprayDir * (fall * 1.55 * throwAmp * w);
            energy += fall * w * (0.68 + seed * 0.55);
          }
        }
      }

      // Click scatter wave — feathered 3D dispersion burst
      if (uShockPower > 0.01 && uShockAge < 2.2) {
        vec3 sRel = pos - uShockPos;
        float sDist = length(sRel) + 0.001;
        float waveR = uShockAge * (7.6 + seed * 3.6);
        float band = abs(sDist - waveR);
        float pulse = exp(-band * band * 0.26) * exp(-uShockAge * 1.35) * uShockPower;
        if (pulse > 0.005) {
          vec3 burstDir = normalize((sRel / sDist) * 0.42 + chaosDir * 0.95);
          pos += burstDir * pulse * (1.28 + seed * 2.15);
          energy += pulse * 1.2;
        }
      }

      vColorMix = aStyle.y;
      vEnergy = clamp(energy, 0.0, 1.0);

      vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
      float depth = max(-mvPos.z, 2.0);
      float dofBlur = clamp(abs(depth - uFocusDepth) * 0.055, 0.0, 0.65);
      vBokeh = dofBlur;

      float ptSize = aStyle.x * (1.0 + vEnergy * 0.55 + dofBlur * 0.35) * uScaleFactor * uPixelRatio * (19.8 / depth);
      gl_PointSize = clamp(ptSize, 1.35, 4.4);

      float sectionVis = mix(1.0, 0.64, uScrollFade);
      float depthFade = clamp(1.16 - (depth - 12.0) * 0.022, 0.34, 1.0);
      vAlpha = clamp(aStyle.z * sectionVis * depthFade * (1.0 - dofBlur * 0.22) * (1.0 + vEnergy * 0.42), 0.16, 0.96);
      gl_Position = projectionMatrix * mvPos;
    }
  `;

  const PARTICLE_FRAG = /* glsl */ `
    varying float vColorMix;
    varying float vAlpha;
    varying float vEnergy;
    varying float vBokeh;

    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float d = length(c);
      if (d > 0.5) discard;

      // Crisp architectural ink pinpoint + soft optical bokeh edge
      float core = exp(-d * d * (18.0 - vBokeh * 8.0));
      float halo = smoothstep(0.5, 0.08, d) * 0.56;
      float shape = clamp(core * 0.74 + halo, 0.0, 1.0);

      // High-contrast light-canvas palette: Prussian Navy · Crystal Cerulean · Architectural Bronze
      vec3 deepNavy    = vec3(0.035, 0.130, 0.210);
      vec3 crystalTeal = vec3(0.040, 0.435, 0.525);
      vec3 aquaAccent  = vec3(0.075, 0.585, 0.665);
      vec3 bronzeMetal = vec3(0.660, 0.445, 0.140);

      vec3 col;
      if (vColorMix < 0.46) {
        col = mix(deepNavy, crystalTeal, vColorMix / 0.46);
      } else if (vColorMix < 0.78) {
        col = mix(crystalTeal, aquaAccent, (vColorMix - 0.46) / 0.32);
      } else {
        col = mix(deepNavy, bronzeMetal, (vColorMix - 0.78) / 0.22);
      }

      // Scattered energized particles shimmer with luminous crystal-teal & warm bronze
      col = mix(col, mix(aquaAccent, bronzeMetal, 0.38), clamp(vEnergy * 0.65, 0.0, 0.78));
      gl_FragColor = vec4(col, vAlpha * shape);
    }
  `;

  /* ------------------------------------------------------------------------
     4 MUSEUM-GRADE 3D ARCHITECTURAL GEOMETRY BUILDERS (PURE PARTICLES)
  ------------------------------------------------------------------------ */
  function fillSeg(out, start, n, ax, ay, az, bx, by, bz, jitter) {
    for (let i = 0; i < n; i++) {
      const idx = (start + i) * 3;
      if (idx + 2 >= out.length) break;
      const t = n > 1 ? i / (n - 1) : 0.5;
      out[idx]     = ax + (bx - ax) * t + (Math.random() - 0.5) * jitter;
      out[idx + 1] = ay + (by - ay) * t + (Math.random() - 0.5) * jitter;
      out[idx + 2] = az + (bz - az) * t + (Math.random() - 0.5) * jitter;
    }
    return start + n;
  }

  function segmentsToParticles(count, segments, jitter, haloRatio) {
    const out = new Float32Array(count * 3);
    let totalScore = 0;
    const scores = new Float32Array(segments.length);
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], dz = s.b[2] - s.a[2];
      const sc = Math.sqrt(dx * dx + dy * dy + dz * dz) * (s.w || 1.0);
      scores[i] = sc;
      totalScore += sc;
    }

    const edgeBudget = Math.floor(count * (1.0 - haloRatio));
    let cursor = 0;
    for (let i = 0; i < segments.length && cursor < edgeBudget; i++) {
      const s = segments[i];
      let n = Math.max(4, Math.round((scores[i] / totalScore) * edgeBudget));
      if (cursor + n > edgeBudget) n = edgeBudget - cursor;
      cursor = fillSeg(out, cursor, n, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2], jitter);
    }

    while (cursor < count) {
      const i3 = cursor * 3;
      out[i3]     = (Math.random() - 0.5) * 18.0;
      out[i3 + 1] = (Math.random() - 0.5) * 11.0;
      out[i3 + 2] = (Math.random() - 0.5) * 7.0;
      cursor++;
    }
    return out;
  }

  // 01 · MONUMENTAL SUSPENSION BRIDGE
  function getBridgeSegments() {
    const segs = [];
    const add = (ax, ay, az, bx, by, bz, w) => segs.push({ a: [ax, ay, az], b: [bx, by, bz], w: w || 1 });

    const deckY = -0.95;
    const trussH = 0.54;
    const halfSpan = 7.4;
    const halfW = 0.88;
    const tX = 3.15;
    const topY = 3.35;
    const baseY = -2.75;

    for (const z of [-halfW, halfW]) {
      add(-halfSpan, deckY, z, halfSpan, deckY, z, 2.3);
      add(-halfSpan, deckY - trussH, z, halfSpan, deckY - trussH, z, 1.45);
    }
    add(-halfSpan, deckY, 0, halfSpan, deckY, 0, 1.0);

    const panels = 28;
    const dx = (halfSpan * 2) / panels;
    for (let i = 0; i <= panels; i++) {
      const x = -halfSpan + i * dx;
      add(x, deckY, -halfW, x, deckY, halfW, 0.9);
      add(x, deckY - trussH, -halfW, x, deckY - trussH, halfW, 0.6);
      for (const z of [-halfW, halfW]) {
        add(x, deckY, z, x, deckY - trussH, z, 0.72);
        if (i < panels) {
          const nx = x + dx;
          if (i % 2 === 0) add(x, deckY, z, nx, deckY - trussH, z, 0.85);
          else add(x, deckY - trussH, z, nx, deckY, z, 0.85);
        }
      }
    }

    for (const sgn of [-1, 1]) {
      const tx = sgn * tX;
      for (const z of [-halfW * 1.15, halfW * 1.15]) {
        const zTop = z * 0.78;
        add(tx - 0.16, baseY, z, tx - 0.08, topY, zTop, 2.6);
        add(tx + 0.16, baseY, z, tx + 0.08, topY, zTop, 2.6);
      }
      const portals = [topY, topY - 1.1, topY - 2.2, deckY + 0.2, baseY + 0.45];
      for (let p = 0; p < portals.length; p++) {
        const y = portals[p];
        const frac = (y - baseY) / (topY - baseY);
        const zw = halfW * (1.15 - frac * 0.25);
        add(tx, y, -zw, tx, y, zw, 1.85);
        if (p < portals.length - 1) {
          const ny = portals[p + 1];
          const nFrac = (ny - baseY) / (topY - baseY);
          const nzw = halfW * (1.15 - nFrac * 0.25);
          add(tx, y, -zw, tx, ny, nzw, 1.2);
          add(tx, y, zw, tx, ny, -nzw, 1.2);
        }
      }
      add(tx - 0.42, baseY, -halfW * 1.35, tx + 0.42, baseY, -halfW * 1.35, 1.3);
      add(tx - 0.42, baseY, halfW * 1.35, tx + 0.42, baseY, halfW * 1.35, 1.3);
      add(tx - 0.42, baseY, -halfW * 1.35, tx - 0.42, baseY, halfW * 1.35, 1.3);
      add(tx + 0.42, baseY, -halfW * 1.35, tx + 0.42, baseY, halfW * 1.35, 1.3);
    }

    const cableY = (x) => {
      const ax = Math.abs(x);
      if (ax <= tX) {
        const u = x / tX;
        return deckY + 0.48 + (topY - (deckY + 0.48)) * (u * u);
      }
      const u = (ax - tX) / (halfSpan - tX);
      return deckY + (topY - deckY) * Math.pow(1.0 - u, 1.85);
    };

    const cSegs = 40;
    for (const zSign of [-1, 1]) {
      const zc = zSign * halfW * 0.90;
      for (let i = 0; i < cSegs; i++) {
        const x1 = -halfSpan + (i / cSegs) * (halfSpan * 2);
        const x2 = -halfSpan + ((i + 1) / cSegs) * (halfSpan * 2);
        add(x1, cableY(x1), zc, x2, cableY(x2), zc, 2.5);
        if (i > 0 && i % 2 === 0 && Math.abs(Math.abs(x1) - tX) > 0.3) {
          add(x1, cableY(x1), zc, x1, deckY, zSign * halfW, 0.82);
        }
      }
    }
    return segs;
  }

  // 02 · REDESIGNED TEAM LEVITATE WEDGE-NOSE HYPERLOOP POD & GUIDEWAY TUBE
  function getHyperloopSegments() {
    const segs = [];
    const add = (ax, ay, az, bx, by, bz, w) => segs.push({ a: [ax, ay, az], b: [bx, by, bz], w: w || 1 });

    const len = 14.0;
    const rad = 2.68;

    const ringCount = 14;
    const ringPts = 28;
    for (let r = 0; r < ringCount; r++) {
      const x = -len * 0.5 + (r / (ringCount - 1)) * len;
      for (let i = 0; i < ringPts; i++) {
        const a1 = (i / ringPts) * Math.PI * 2;
        const a2 = ((i + 1) / ringPts) * Math.PI * 2;
        add(x, Math.sin(a1) * rad, Math.cos(a1) * rad, x, Math.sin(a2) * rad, Math.cos(a2) * rad, 1.05);
      }
    }

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(-len * 0.5, Math.sin(a) * rad, Math.cos(a) * rad, len * 0.5, Math.sin(a) * rad, Math.cos(a) * rad, 1.25);
    }

    const railY = -1.62;
    add(-len * 0.5, railY + 0.14, 0, len * 0.5, railY + 0.14, 0, 2.4);
    for (const z of [-0.72, 0.72]) {
      add(-len * 0.5, railY, z, len * 0.5, railY, z, 2.2);
      add(-len * 0.5, railY - 0.24, z, len * 0.5, railY - 0.24, z, 1.2);
    }
    for (let x = -len * 0.45; x <= len * 0.46; x += 1.0) {
      add(x, railY, -0.78, x, railY, 0.78, 0.9);
      add(x, railY - 0.24, -0.58, x, -2.56, -0.58, 0.75);
      add(x, railY - 0.24, 0.58, x, -2.56, 0.58, 0.75);
    }

    const podProfile = [
      { x: -3.25, h: 0.12, w: 0.20, yBase: -1.16 },
      { x: -2.45, h: 0.62, w: 0.68, yBase: -1.18 },
      { x: -1.35, h: 1.05, w: 0.96, yBase: -1.20 },
      { x:  0.10, h: 1.12, w: 1.00, yBase: -1.20 },
      { x:  1.65, h: 1.06, w: 0.96, yBase: -1.20 },
      { x:  2.75, h: 0.74, w: 0.72, yBase: -1.18 },
      { x:  3.35, h: 0.20, w: 0.26, yBase: -1.16 },
    ];
    const pPts = 18;
    for (let s = 0; s < podProfile.length; s++) {
      const cur = podProfile[s];
      for (let i = 0; i < pPts; i++) {
        const a1 = (i / pPts) * Math.PI;
        const a2 = ((i + 1) / pPts) * Math.PI;
        add(cur.x, cur.yBase + Math.sin(a1) * cur.h, Math.cos(a1) * cur.w, cur.x, cur.yBase + Math.sin(a2) * cur.h, Math.cos(a2) * cur.w, 1.9);
        if (s < podProfile.length - 1 && i % 2 === 0) {
          const nxt = podProfile[s + 1];
          add(cur.x, cur.yBase + Math.sin(a1) * cur.h, Math.cos(a1) * cur.w, nxt.x, nxt.yBase + Math.sin(a1) * nxt.h, Math.cos(a1) * nxt.w, 1.75);
        }
      }
      add(cur.x, cur.yBase, -cur.w, cur.x, cur.yBase, cur.w, 1.4);
    }

    for (const z of [-0.62, 0.62]) {
      add(-2.2, -1.18, z, 2.4, -1.18, z, 2.5);
      add(-1.5, -0.45, z, 1.9, -0.45, z, 1.9);
      for (let x = -1.6; x <= 1.2; x += 0.7) {
        add(x, -1.18, z, x + 0.35, -0.45, z, 1.45);
        add(x + 0.35, -0.45, z, x + 0.7, -1.18, z, 1.45);
      }
    }
    return segs;
  }

  // 03 · GEODESIC STRUCTURAL DOME
  function getDomeSegments() {
    const segs = [];
    const add = (ax, ay, az, bx, by, bz, w) => segs.push({ a: [ax, ay, az], b: [bx, by, bz], w: w || 1 });

    const R = 4.25;
    const baseY = -1.85;
    const rings = [0.06, 0.34, 0.64, 0.94, 1.22, 1.48];
    const counts = [28, 24, 20, 16, 10, 5];

    const ringNodes = rings.map((phi, idx) => {
      const c = counts[idx];
      const y = baseY + Math.sin(phi) * R;
      const rr = Math.cos(phi) * R;
      const pts = [];
      const offset = (idx % 2) * (Math.PI / c);
      for (let i = 0; i < c; i++) {
        const a = (i / c) * Math.PI * 2 + offset;
        pts.push([Math.cos(a) * rr, y, Math.sin(a) * rr]);
      }
      return pts;
    });

    const apex = [0, baseY + R, 0];
    for (let r = 0; r < ringNodes.length; r++) {
      const cur = ringNodes[r];
      for (let i = 0; i < cur.length; i++) {
        const p1 = cur[i];
        const p2 = cur[(i + 1) % cur.length];
        add(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2], r === 0 ? 2.4 : 1.5);
      }
      if (r < ringNodes.length - 1) {
        const nxt = ringNodes[r + 1];
        for (let i = 0; i < cur.length; i++) {
          const p = cur[i];
          const ang = Math.atan2(p[2], p[0]);
          let best1 = 0, best2 = 1, d1 = 99, d2 = 99;
          for (let j = 0; j < nxt.length; j++) {
            const q = nxt[j];
            let da = Math.abs(Math.atan2(q[2], q[0]) - ang);
            if (da > Math.PI) da = Math.PI * 2 - da;
            if (da < d1) { d2 = d1; best2 = best1; d1 = da; best1 = j; }
            else if (da < d2) { d2 = da; best2 = j; }
          }
          add(p[0], p[1], p[2], nxt[best1][0], nxt[best1][1], nxt[best1][2], 1.25);
          add(p[0], p[1], p[2], nxt[best2][0], nxt[best2][1], nxt[best2][2], 0.95);
        }
      } else {
        for (const p of cur) add(p[0], p[1], p[2], apex[0], apex[1], apex[2], 1.6);
      }
    }
    return segs;
  }

  // 04 · SEISMIC DIAGRID HIGH-RISE TOWER
  function getSeismicTowerSegments() {
    const segs = [];
    const add = (ax, ay, az, bx, by, bz, w) => segs.push({ a: [ax, ay, az], b: [bx, by, bz], w: w || 1 });

    const floors = 14;
    const hTotal = 8.4;
    const baseY = -4.25;

    const getCorner = (lvl, idx) => {
      const f = lvl / floors;
      const half = 2.05 * (1.0 - f * 0.56);
      const twist = f * 0.24;
      const a = (idx * Math.PI) * 0.5 + Math.PI * 0.25 + twist;
      const r = half * Math.SQRT2;
      return [Math.cos(a) * r, baseY + f * hTotal, Math.sin(a) * r];
    };

    for (let fl = 0; fl <= floors; fl++) {
      const pts = [0, 1, 2, 3].map((c) => getCorner(fl, c));
      for (let c = 0; c < 4; c++) {
        const a = pts[c];
        const b = pts[(c + 1) % 4];
        add(a[0], a[1], a[2], b[0], b[1], b[2], fl % 3 === 0 ? 1.9 : 1.05);
      }
      if (fl < floors) {
        const nextPts = [0, 1, 2, 3].map((c) => getCorner(fl + 1, c));
        for (let c = 0; c < 4; c++) {
          const a = pts[c], b = pts[(c + 1) % 4];
          const na = nextPts[c], nb = nextPts[(c + 1) % 4];
          add(a[0], a[1], a[2], na[0], na[1], na[2], 2.0);
          add(a[0], a[1], a[2], nb[0], nb[1], nb[2], 1.45);
          add(b[0], b[1], b[2], na[0], na[1], na[2], 1.45);
        }
      }
    }

    const coreR = 0.58;
    for (let c = 0; c < 4; c++) {
      const a = (c * Math.PI) * 0.5;
      add(Math.cos(a) * coreR, baseY, Math.sin(a) * coreR, Math.cos(a) * coreR * 0.72, baseY + hTotal, Math.sin(a) * coreR * 0.72, 1.35);
    }
    add(0, baseY + hTotal, 0, 0, baseY + hTotal + 1.35, 0, 2.2);

    const bR = 2.95;
    add(-bR, baseY, -bR, bR, baseY, -bR, 1.35);
    add(bR, baseY, -bR, bR, baseY, bR, 1.35);
    add(bR, baseY, bR, -bR, baseY, bR, 1.35);
    add(-bR, baseY, bR, -bR, baseY, -bR, 1.35);
    return segs;
  }

  /* ------------------------------------------------------------------------
     ADAPTIVE DUAL-PASS TRANSPARENT WEBGL ENGINE
  ------------------------------------------------------------------------ */
  function createEngine() {
    const canvas = document.getElementById('webgl-stage');
    if (!canvas || typeof window.THREE === 'undefined') return null;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      return null;
    }

    const getDPR = () => {
      const dpr = window.devicePixelRatio || 1;
      if (state.lowMotion || isSmall() || state.autoDowngraded) return Math.min(dpr, 1.35);
      return Math.min(dpr, 2.0);
    };

    renderer.setPixelRatio(getDPR());
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;

    /* ---- PASS 1: TRANSPARENT LIQUID WATER RIPPLES (ZERO BACKGROUND) ---- */
    const waterSim = createWaterSim();
    let waterActive = false;
    const waveTex = new THREE.DataTexture(
      waterSim.texData,
      waterSim.W,
      waterSim.H,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    waveTex.magFilter = THREE.LinearFilter;
    waveTex.minFilter = THREE.LinearFilter;
    waveTex.wrapS = THREE.ClampToEdgeWrapping;
    waveTex.wrapT = THREE.ClampToEdgeWrapping;
    waveTex.needsUpdate = true;

    const rippleScene = new THREE.Scene();
    const rippleCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const rippleGeo = new THREE.PlaneGeometry(2, 2);
    const rippleMat = new THREE.ShaderMaterial({
      vertexShader: RIPPLE_VERT,
      fragmentShader: RIPPLE_FRAG,
      uniforms: { uWaveTex: { value: waveTex } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    rippleScene.add(new THREE.Mesh(rippleGeo, rippleMat));

    /* ---- PASS 2: PURE-PARTICLE 3D ARCHITECTURES ---- */
    const pScene = new THREE.Scene();
    const pCam = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 120);
    let baseOffsetX = 3.65;
    let baseOffsetY = 0.45;
    let focusDepth = 19.0;

    function syncCamera(w, h) {
      const safeW = Math.max(w, 1);
      const safeH = Math.max(h, 1);
      const aspect = safeW / safeH;
      pCam.aspect = aspect;

      if (aspect < 0.85) {
        const z = Math.max(23.0, Math.min(32.0, 17.5 / Math.max(aspect, 0.45)));
        pCam.position.set(0, 1.15, z);
        pCam.lookAt(0, 0.25, 0);
        baseOffsetX = 0.0;
        baseOffsetY = 1.85;
        focusDepth = z;
      } else if (aspect < 1.25) {
        pCam.position.set(0, 1.05, 21.0);
        pCam.lookAt(0, 0.15, 0);
        baseOffsetX = safeW >= 1024 ? 2.5 : 0.0;
        baseOffsetY = safeW >= 1024 ? 0.55 : 1.1;
        focusDepth = 21.0;
      } else if (aspect <= 1.92) {
        pCam.position.set(0, 1.0, 18.8);
        pCam.lookAt(0, 0.12, 0);
        baseOffsetX = safeW >= 1024 ? 3.65 : 0.0;
        baseOffsetY = 0.45;
        focusDepth = 18.8;
      } else {
        pCam.position.set(0, 1.0, 19.2);
        pCam.lookAt(0, 0.12, 0);
        baseOffsetX = Math.min(5.3, 3.65 + (aspect - 1.78) * 2.1);
        baseOffsetY = 0.45;
        focusDepth = 19.2;
      }
      pCam.updateProjectionMatrix();
    }

    const initW = canvas.clientWidth || window.innerWidth;
    const initH = canvas.clientHeight || window.innerHeight;
    renderer.setSize(initW, initH, false);
    syncCamera(initW, initH);

    const pGroup = new THREE.Group();
    pGroup.position.set(baseOffsetX, baseOffsetY, 0);
    pScene.add(pGroup);

    const trailO = Array.from({ length: 6 }, () => new THREE.Vector3(99, 99, 0));
    const trailD = Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, -1));
    const trailW = [0, 0, 0, 0, 0, 0];
    const cursorVel = new THREE.Vector3(0, 0, 0);

    const pUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: getDPR() },
      uScaleFactor: { value: isSmall() ? 1.0 : 1.08 },
      uShapeW: { value: new THREE.Vector4(1, 0, 0, 0) },
      uScrollFade: { value: 0.0 },
      uBurstAmp: { value: 0.0 },
      uTrailO: { value: trailO },
      uTrailD: { value: trailD },
      uTrailW: { value: trailW },
      uCursorVel: { value: cursorVel },
      uShockPos: { value: new THREE.Vector3(0, 0, 0) },
      uShockAge: { value: 99.0 },
      uShockPower: { value: 0.0 },
      uFocusDepth: { value: focusDepth },
    };

    const pMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: pUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const segSets = [
      getBridgeSegments(),
      getHyperloopSegments(),
      getDomeSegments(),
      getSeismicTowerSegments(),
    ];

    let pGeo = null;
    let pPoints = null;
    let count = 0;

    function disposeArchitecture() {
      if (pPoints) {
        pGroup.remove(pPoints);
        pGeo.dispose();
        pPoints = null;
        pGeo = null;
      }
    }

    function buildArchitecture(newCount) {
      disposeArchitecture();
      count = newCount;
      state.particleCount = count;

      const s0 = segmentsToParticles(count, segSets[0], 0.018, 0.04);
      const s1 = segmentsToParticles(count, segSets[1], 0.018, 0.04);
      const s2 = segmentsToParticles(count, segSets[2], 0.018, 0.04);
      const s3 = segmentsToParticles(count, segSets[3], 0.018, 0.04);

      const burst = new Float32Array(count * 4);
      const style = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const z = Math.random() * 2 - 1;
        const r = Math.sqrt(Math.max(0, 1 - z * z));
        const mag = 0.45 + Math.random() * 1.25;
        const i4 = i * 4;
        burst[i4]     = Math.cos(theta) * r * mag;
        burst[i4 + 1] = Math.sin(theta) * r * mag;
        burst[i4 + 2] = z * mag;
        burst[i4 + 3] = Math.random();

        const i3 = i * 3;
        const rnd = Math.random();
        if (rnd > 0.68) {
          style[i3]     = 1.15 + Math.random() * 0.85;
          style[i3 + 1] = Math.random() * 0.22;
          style[i3 + 2] = 0.72 + Math.random() * 0.24;
        } else if (rnd > 0.22) {
          style[i3]     = 1.10 + Math.random() * 0.78;
          style[i3 + 1] = 0.35 + Math.random() * 0.36;
          style[i3 + 2] = 0.68 + Math.random() * 0.24;
        } else {
          style[i3]     = 1.20 + Math.random() * 0.72;
          style[i3 + 1] = 0.74 + Math.random() * 0.26;
          style[i3 + 2] = 0.62 + Math.random() * 0.26;
        }
      }

      pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(s0, 3));
      pGeo.setAttribute('aShape1',  new THREE.BufferAttribute(s1, 3));
      pGeo.setAttribute('aShape2',  new THREE.BufferAttribute(s2, 3));
      pGeo.setAttribute('aShape3',  new THREE.BufferAttribute(s3, 3));
      pGeo.setAttribute('aBurst',   new THREE.BufferAttribute(burst, 4));
      pGeo.setAttribute('aStyle',   new THREE.BufferAttribute(style, 3));

      pPoints = new THREE.Points(pGeo, pMat);
      pPoints.frustumCulled = false;
      pGroup.add(pPoints);
    }

    buildArchitecture(computeParticleBudget());

    /* ---- MORPH SPRINGS & SCROLL CHOREOGRAPHY ---- */
    let elapsed = 0;
    let scrollFade = 0.0;
    let targetScrollFade = 0.0;
    const shapeW = [1, 0, 0, 0];
    const targetShapeW = [1, 0, 0, 0];
    let burstAmp = 0.0;
    let burstVel = 0.0;
    let shockAge = 99.0;
    let shockPower = 0.0;

    // 0: Bridge | 1: Hyperloop | 2: Geodesic Dome | 3: Seismic Tower
    const SECTION_SHAPES = [0, 0, 0, 1, 2, 2, 3, 3, 0];

    const raycaster = new THREE.Raycaster();
    const ptrVec = new THREE.Vector2();
    const invMat = new THREE.Matrix4();
    const tmpO = new THREE.Vector3();
    const tmpD = new THREE.Vector3();

    function syncModelTabs(shapeIdx) {
      document.querySelectorAll('.model-tab').forEach((tab) => {
        const active = parseInt(tab.getAttribute('data-shape'), 10) === shapeIdx;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });
    }

    function setHeroShape(idx) {
      state.activeShape = idx;
      for (let i = 0; i < 4; i++) targetShapeW[i] = i === idx ? 1 : 0;
      syncModelTabs(idx);
      burstVel = Math.max(burstVel, state.lowMotion ? 1.4 : 3.2);
      waterSim.splash(0.65, 0.48, 6.2, state.lowMotion ? 0.5 : 1.15);
      waterActive = true;
    }

    function triggerBurstAndRipple(clientX, clientY) {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const u = clientX / w;
      const v = 1.0 - clientY / h;

      waterSim.splash(u, v, 6.4, state.lowMotion ? 0.65 : 1.5);
      waterActive = true;

      ptrVec.set(u * 2 - 1, v * 2 - 1);
      raycaster.setFromCamera(ptrVec, pCam);
      pGroup.updateMatrixWorld();
      invMat.copy(pGroup.matrixWorld).invert();
      tmpO.copy(raycaster.ray.origin).applyMatrix4(invMat);
      tmpD.copy(raycaster.ray.direction).transformDirection(invMat).normalize();

      pUniforms.uShockPos.value.copy(tmpO).addScaledVector(tmpD, pCam.position.z);
      shockAge = 0.0;
      shockPower = state.lowMotion ? 0.65 : 1.35;
    }

    function triggerSectionTransition(secIdx) {
      const now = performance.now();
      state.activeSection = secIdx;
      targetScrollFade = secIdx === 0 ? 0.0 : 1.0;

      const nextShape = SECTION_SHAPES[secIdx] !== undefined ? SECTION_SHAPES[secIdx] : 0;
      const shapeChanged = nextShape !== state.activeShape;
      if (shapeChanged) {
        state.activeShape = nextShape;
        for (let i = 0; i < 4; i++) targetShapeW[i] = i === nextShape ? 1 : 0;
        syncModelTabs(nextShape);
      }

      if (now - state.lastBurstAt < 380) return;
      state.lastBurstAt = now;
      burstVel = Math.max(burstVel, shapeChanged ? (state.lowMotion ? 1.4 : 3.0) : (state.lowMotion ? 0.7 : 1.4));
      waterSim.splash(0.52, 0.5, 5.6, state.lowMotion ? 0.4 : 0.9);
      waterActive = true;
    }

    /* ---- POINTER, CLICK, RESIZE & FULLSCREEN LISTENERS ---- */
    window.addEventListener(
      'pointermove',
      (e) => {
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        const u = e.clientX / w;
        const v = 1.0 - e.clientY / h;

        if (state.hasPrevMouse) {
          const dx = (u - state.prevMouseUV.x) * 28.0;
          const dy = (v - state.prevMouseUV.y) * 28.0;
          cursorVel.x = Math.max(-2.2, Math.min(2.2, cursorVel.x * 0.55 + dx));
          cursorVel.y = Math.max(-2.2, Math.min(2.2, cursorVel.y * 0.55 + dy));
          cursorVel.z = (Math.random() - 0.5) * 0.55;
          waterSim.stroke(
            state.prevMouseUV.x,
            state.prevMouseUV.y,
            u,
            v,
            state.lowMotion ? 0.32 : 0.72
          );
        } else {
          waterSim.splash(u, v, 3.6, 0.55);
          state.hasPrevMouse = true;
        }
        waterActive = true;

        state.mouseNDC.x = u * 2 - 1;
        state.mouseNDC.y = v * 2 - 1;
        state.mouseActive = true;
        state.prevMouseUV.x = u;
        state.prevMouseUV.y = v;
      },
      { passive: true }
    );

    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target && e.target.closest('a, button, .cad-node')) return;
        triggerBurstAndRipple(e.clientX, e.clientY);
      },
      { passive: true }
    );

    window.addEventListener('pointerup', () => {
      if (isTouch) state.mouseActive = false;
    }, { passive: true });

    window.addEventListener('pointerleave', () => {
      state.mouseActive = false;
      state.hasPrevMouse = false;
    });

    let budgetTimer;
    let lastCanvasW = initW;
    let lastCanvasH = initH;

    function syncViewport() {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;

      const dpr = getDPR();
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      syncCamera(w, h);
      pUniforms.uPixelRatio.value = dpr;
      pUniforms.uScaleFactor.value = isSmall() ? 1.0 : 1.08;
      pUniforms.uFocusDepth.value = focusDepth;
      lastCanvasW = w;
      lastCanvasH = h;

      clearTimeout(budgetTimer);
      budgetTimer = setTimeout(() => {
        const nextCount = computeParticleBudget();
        if (nextCount !== count) buildArchitecture(nextCount);
        if (typeof window.ScrollTrigger !== 'undefined') ScrollTrigger.refresh();
      }, 180);
    }

    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', () => setTimeout(syncViewport, 120));
    document.addEventListener('fullscreenchange', () => {
      syncViewport();
      setTimeout(syncViewport, 160);
    });

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        const w = canvas.clientWidth || window.innerWidth;
        const h = canvas.clientHeight || window.innerHeight;
        if (Math.abs(w - lastCanvasW) > 1 || Math.abs(h - lastCanvasH) > 1) syncViewport();
      });
      ro.observe(document.documentElement);
    }

    let contextLost = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      contextLost = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      contextLost = false;
      buildArchitecture(computeParticleBudget());
      startLoop();
    if (!state.lowMotion) {
      setTimeout(() => {
        waterSim.splash(0.66, 0.48, 14.0, 0.92, true);
        waterActive = true;
      }, 180);
    }
    });

    window.addEventListener('pagehide', () => {
      stopLoop();
      if (ro) ro.disconnect();
      disposeArchitecture();
      rippleGeo.dispose();
      rippleMat.dispose();
      waveTex.dispose();
      pMat.dispose();
      renderer.dispose();
    });

    /* ---- MAIN LOOP WITH SILENT FPS GOVERNOR & TAB-PAUSE ---- */
    let rafId = null;
    let lastNow = performance.now();
    let waterAcc = 0;
    const WATER_STEP = 1 / 60;
    let rotY = -0.32;
    let trailTimer = 0;
    let fpsFrames = 0;
    let fpsStart = performance.now();
    let lowFpsStreak = 0;

    function startLoop() {
      if (rafId !== null || state.tabHidden || contextLost) return;
      lastNow = performance.now();
      fpsStart = lastNow;
      fpsFrames = 0;
      rafId = requestAnimationFrame(animate);
    }

    function stopLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    document.addEventListener('visibilitychange', () => {
      state.tabHidden = document.hidden;
      if (state.tabHidden) stopLoop();
      else startLoop();
    });

    function animate(now) {
      if (state.tabHidden || contextLost) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(animate);

      const dt = Math.min((now - lastNow) * 0.001, 0.05);
      lastNow = now;
      elapsed += dt;

      // Silent adaptive quality governor (zero UI clutter)
      fpsFrames++;
      if (now - fpsStart >= 800) {
        const fps = Math.round((fpsFrames * 1000) / (now - fpsStart));
        if (!state.lowMotion && !state.autoDowngraded && count > 90000) {
          if (fps < 34) {
            lowFpsStreak++;
            if (lowFpsStreak >= 4) {
              state.autoDowngraded = true;
              renderer.setPixelRatio(getDPR());
              pUniforms.uPixelRatio.value = getDPR();
              buildArchitecture(computeParticleBudget());
            }
          } else {
            lowFpsStreak = 0;
          }
        }
        fpsFrames = 0;
        fpsStart = now;
      }

      const scrollY = window.scrollY || 0;
      const maxScroll = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      const scrollProg = Math.min(Math.max(scrollY / maxScroll, 0), 1);
      const rawVel = (scrollY - state.lastScrollY) / Math.max(dt, 0.008);
      state.lastScrollY = scrollY;
      state.scrollVelocity += (rawVel - state.scrollVelocity) * Math.min(dt * 8.5, 1);

      if (Math.abs(state.scrollVelocity) > 220) {
        waterSim.scrollDisturb(state.scrollVelocity);
        waterActive = true;
      }

      if (waterActive) {
        waterAcc += dt;
        let waterDirty = false;
        let subSteps = 2;
        while (waterAcc >= WATER_STEP && subSteps-- > 0) {
          waterActive = waterSim.step(state.lowMotion);
          waterAcc -= WATER_STEP;
          waterDirty = true;
          if (!waterActive) break;
        }
        if (waterDirty) waveTex.needsUpdate = true;
      } else {
        waterAcc = 0;
      }

      scrollFade += (targetScrollFade - scrollFade) * Math.min(dt * 3.8, 1);

      let wSum = 0;
      for (let i = 0; i < 4; i++) {
        shapeW[i] += (targetShapeW[i] - shapeW[i]) * Math.min(dt * 4.4, 1);
        wSum += shapeW[i];
      }
      wSum = wSum || 1;
      pUniforms.uShapeW.value.set(shapeW[0] / wSum, shapeW[1] / wSum, shapeW[2] / wSum, shapeW[3] / wSum);

      burstVel += (-26.0 * burstAmp - 7.8 * burstVel) * dt;
      burstAmp = Math.max(0, burstAmp + burstVel * dt);
      if (burstAmp < 0.001 && Math.abs(burstVel) < 0.005) {
        burstAmp = 0;
        burstVel = 0;
      }

      const isWideNow = window.innerWidth >= 1024;
      const shiftScale = isWideNow ? 1.0 : 0.36;
      const heroBaseX = baseOffsetX * (1.0 - scrollFade * 0.58);
      const targetPosX = heroBaseX - Math.sin(scrollProg * Math.PI * 2.5) * 3.3 * shiftScale;
      const targetPosY = baseOffsetY + Math.sin(scrollProg * Math.PI * 4.0) * 0.68 - scrollProg * 0.42;
      const targetPosZ = -Math.sin(scrollProg * Math.PI) * 1.3;

      pGroup.position.x += (targetPosX - pGroup.position.x) * Math.min(dt * 4.2, 1);
      pGroup.position.y += (targetPosY - pGroup.position.y) * Math.min(dt * 4.2, 1);
      pGroup.position.z += (targetPosZ - pGroup.position.z) * Math.min(dt * 4.2, 1);

      const scrollOrbitY = scrollProg * Math.PI * 1.8;
      const scrollPitchX = Math.sin(scrollProg * Math.PI * 2.0) * 0.14;
      rotY = -0.32 + Math.sin(elapsed * (state.lowMotion ? 0.10 : 0.24)) * 0.26 + scrollOrbitY;
      const tiltY = state.mouseActive ? state.mouseNDC.x * 0.16 : 0;
      const tiltX = state.mouseActive ? -state.mouseNDC.y * 0.09 : 0;

      pGroup.rotation.y += (rotY + tiltY - pGroup.rotation.y) * Math.min(dt * 4.4, 1);
      pGroup.rotation.x += (0.12 + scrollPitchX + tiltX - pGroup.rotation.x) * Math.min(dt * 4.4, 1);
      pGroup.rotation.z = -0.02 + Math.cos(scrollProg * Math.PI * 2.0) * 0.032;
      pGroup.updateMatrixWorld();

      cursorVel.multiplyScalar(Math.exp(-dt * 5.0));

      trailTimer += dt;
      if (state.mouseActive) {
        ptrVec.set(state.mouseNDC.x, state.mouseNDC.y);
        raycaster.setFromCamera(ptrVec, pCam);
        invMat.copy(pGroup.matrixWorld).invert();
        tmpO.copy(raycaster.ray.origin).applyMatrix4(invMat);
        tmpD.copy(raycaster.ray.direction).transformDirection(invMat).normalize();

        if (trailTimer >= 0.052) {
          trailTimer = 0;
          for (let i = 5; i > 0; i--) {
            trailO[i].copy(trailO[i - 1]);
            trailD[i].copy(trailD[i - 1]);
            trailW[i] = trailW[i - 1] * 0.84;
          }
        }
        trailO[0].copy(tmpO);
        trailD[0].copy(tmpD);
        trailW[0] = Math.min(1.0, trailW[0] + dt * 7.8);
      } else {
        trailW[0] = Math.max(0, trailW[0] - dt * 1.55);
      }
      for (let i = 1; i < 6; i++) trailW[i] = Math.max(0, trailW[i] - dt * 1.15);

      if (shockAge < 2.5) shockAge += dt;

      pUniforms.uTime.value = elapsed;
      pUniforms.uScrollFade.value = scrollFade;
      pUniforms.uBurstAmp.value = burstAmp;
      pUniforms.uShockAge.value = shockAge;
      pUniforms.uShockPower.value = shockPower;

      renderer.clear();
      if (waterActive) {
        renderer.render(rippleScene, rippleCam);
        renderer.clearDepth();
      }
      renderer.render(pScene, pCam);
    }

    startLoop();

    return {
      setHeroShape,
      triggerSectionTransition,
    };
  }

  /* ------------------------------------------------------------------------
     SCROLL CHOREOGRAPHY (GSAP SCROLLTRIGGER + NATIVE FALLBACK)
  ------------------------------------------------------------------------ */
  function initScroll(engine) {
    const progBar = document.getElementById('scroll-progress');
    const sections = document.querySelectorAll('section[data-section-index]');
    const navItems = document.querySelectorAll('.nav-item');

    function setActiveNav(id) {
      navItems.forEach((n) => n.classList.toggle('is-active', n.getAttribute('data-section') === id));
    }

    if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') {
      window.addEventListener('scroll', () => {
        const maxS = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
        if (progBar) progBar.style.width = `${((window.scrollY / maxS) * 100).toFixed(2)}%`;
      }, { passive: true });
      return;
    }

    try {
      gsap.registerPlugin(ScrollTrigger);

      if (!state.lowMotion) {
        gsap.fromTo(
          '.hero-content > *',
          { y: 18, opacity: 0.12 },
          { y: 0, opacity: 1, duration: 0.72, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity' }
        );
      }

      ScrollTrigger.create({
        trigger: document.body,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => {
          if (progBar) progBar.style.width = `${(self.progress * 100).toFixed(2)}%`;
        },
      });

      sections.forEach((sec) => {
        const idx = parseInt(sec.getAttribute('data-section-index'), 10);
        const id = sec.getAttribute('id');

        ScrollTrigger.create({
          trigger: sec,
          start: idx === 0 ? 'top top' : 'top 56%',
          end: 'bottom 44%',
          onEnter: () => {
            setActiveNav(id);
            if (engine && state.activeSection !== idx) engine.triggerSectionTransition(idx);
          },
          onEnterBack: () => {
            setActiveNav(id);
            if (engine && state.activeSection !== idx) engine.triggerSectionTransition(idx);
          },
        });
      });

      if (!state.lowMotion) {
        document.querySelectorAll('.reveal').forEach((el) => {
          ScrollTrigger.create({
            trigger: el,
            start: 'top 90%',
            once: true,
            onEnter: () => {
              gsap.fromTo(
                el,
                { y: 20, opacity: 0.22 },
                { y: 0, opacity: 1, duration: 0.65, ease: 'power3.out', clearProps: 'transform,opacity' }
              );
            },
          });
        });

        document.querySelectorAll('.svg-draw').forEach((path) => {
          if (typeof path.getTotalLength !== 'function') return;
          const len = path.getTotalLength();
          path.style.strokeDasharray = `${len}`;
          path.style.strokeDashoffset = `${len}`;
          ScrollTrigger.create({
            trigger: path,
            start: 'top 88%',
            once: true,
            onEnter: () => {
              gsap.to(path, {
                strokeDashoffset: 0,
                duration: 1.25,
                ease: 'power2.out',
                clearProps: 'strokeDasharray,strokeDashoffset',
              });
            },
          });
        });
      }

      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => ScrollTrigger.refresh());
      }
      window.addEventListener('load', () => ScrollTrigger.refresh());
    } catch (err) {
      // Sections remain fully visible
    }
  }

  /* ------------------------------------------------------------------------
     ESSENTIAL INTERACTIONS ONLY (ZERO CLUTTER)
  ------------------------------------------------------------------------ */
  function initUI(engine) {
    const toast = document.getElementById('toast');
    let toastTimer;

    function showToast(msg) {
      if (!toast) return;
      toast.textContent = msg;
      toast.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2000);
    }

    // Subtle magnetic lift on primary CTAs
    if (!isTouch && !state.lowMotion) {
      document.querySelectorAll('.magnetic').forEach((btn) => {
        btn.addEventListener('pointermove', (e) => {
          const r = btn.getBoundingClientRect();
          const dx = (e.clientX - (r.left + r.width * 0.5)) * 0.14;
          const dy = (e.clientY - (r.top + r.height * 0.5)) * 0.14;
          btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
        });
        btn.addEventListener('pointerleave', () => {
          btn.style.transform = '';
        });
      });
    }

    // Minimal Hero 3D structure index
    const modelTabs = Array.from(document.querySelectorAll('.model-tab'));
    modelTabs.forEach((tab, idxInList) => {
      tab.addEventListener('click', () => {
        const idx = parseInt(tab.getAttribute('data-shape'), 10) || 0;
        if (engine) engine.setHeroShape(idx);
      });
      tab.addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        let next = idxInList;
        if (e.key === 'ArrowRight') next = (idxInList + 1) % modelTabs.length;
        else if (e.key === 'ArrowLeft') next = (idxInList - 1 + modelTabs.length) % modelTabs.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = modelTabs.length - 1;
        const target = modelTabs[next];
        if (target) {
          target.focus();
          const shapeIdx = parseInt(target.getAttribute('data-shape'), 10) || 0;
          if (engine) engine.setHeroShape(shapeIdx);
        }
      });
    });

    // Interactive Team Levitate Hyperloop CAD Blueprint Inspector
    const cadNodes = document.querySelectorAll('.cad-node[data-sub]');
    const subBtns = Array.from(document.querySelectorAll('.sub-btn[data-sub]'));
    const cadStatus = document.getElementById('cad-status');
    const cadTools = document.getElementById('cad-tools');
    const cadTitle = document.getElementById('cad-title');
    const cadDesc = document.getElementById('cad-desc');
    const cadRole = document.getElementById('cad-role');

    function selectHyperloopSub(key) {
      const info = HYPERLOOP_DATA[key];
      if (!info) return;
      cadNodes.forEach((n) => n.classList.toggle('is-active', n.getAttribute('data-sub') === key));
      subBtns.forEach((b) => {
        const active = b.getAttribute('data-sub') === key;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-selected', String(active));
      });
      if (cadStatus) cadStatus.textContent = info.status;
      if (cadTools) cadTools.textContent = info.tools;
      if (cadTitle) cadTitle.textContent = info.title;
      if (cadDesc) cadDesc.textContent = info.desc;
      if (cadRole) cadRole.textContent = info.role;
    }

    cadNodes.forEach((node) => {
      const key = node.getAttribute('data-sub');
      node.addEventListener('click', () => selectHyperloopSub(key));
      node.addEventListener('mouseenter', () => selectHyperloopSub(key));
      node.addEventListener('focus', () => selectHyperloopSub(key));
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectHyperloopSub(key);
        }
      });
    });

    subBtns.forEach((btn, idxInList) => {
      const key = btn.getAttribute('data-sub');
      btn.addEventListener('click', () => selectHyperloopSub(key));
      btn.addEventListener('mouseenter', () => selectHyperloopSub(key));
      btn.addEventListener('keydown', (e) => {
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        let next = idxInList;
        if (e.key === 'ArrowDown') next = (idxInList + 1) % subBtns.length;
        else if (e.key === 'ArrowUp') next = (idxInList - 1 + subBtns.length) % subBtns.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = subBtns.length - 1;
        const target = subBtns[next];
        if (target) {
          target.focus();
          selectHyperloopSub(target.getAttribute('data-sub'));
        }
      });
    });

    const printCvBtn = document.getElementById('print-cv-btn');
    if (printCvBtn) {
      printCvBtn.addEventListener('click', () => window.print());
    }

    // Direct email copy
    document.querySelectorAll('.copy-chip').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const val = btn.getAttribute('data-copy');
        if (!val) return;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(val);
          } else {
            const ta = document.createElement('textarea');
            ta.value = val;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
          }
          showToast(`COPIED · ${val}`);
        } catch (err) {
          showToast(val);
        }
      });
    });

    // Accessible mobile navigation drawer
    const menuBtn = document.getElementById('menu-toggle');
    const drawer = document.getElementById('mobile-drawer');
    if (menuBtn && drawer) {
      const close = () => {
        menuBtn.setAttribute('aria-expanded', 'false');
        drawer.hidden = true;
      };
      menuBtn.addEventListener('click', () => {
        const open = menuBtn.getAttribute('aria-expanded') === 'true';
        menuBtn.setAttribute('aria-expanded', String(!open));
        drawer.hidden = open;
      });
      drawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', close));
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !drawer.hidden) {
          close();
          menuBtn.focus();
        }
      });
    }

    // Minimal single-point desktop pointer
    if (!isTouch) {
      const dot = document.getElementById('cursor-dot');
      if (dot) {
        window.addEventListener(
          'pointermove',
          (e) => {
            if (e.pointerType === 'touch') {
              document.body.classList.remove('custom-cursor-ready');
              dot.classList.remove('is-visible');
              return;
            }
            document.body.classList.add('custom-cursor-ready');
            dot.classList.add('is-visible');
            dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
          },
          { passive: true }
        );
        document.addEventListener('pointerleave', () => dot.classList.remove('is-visible'));
        window.addEventListener('pointerdown', () => dot.classList.add('is-down'));
        window.addEventListener('pointerup', () => dot.classList.remove('is-down'));

        const hoverSel = 'a, button, .cad-node';
        document.addEventListener('pointerover', (e) => {
          if (e.target && e.target.closest(hoverSel)) dot.classList.add('is-hover');
        });
        document.addEventListener('pointerout', (e) => {
          if (e.target && e.target.closest(hoverSel)) dot.classList.remove('is-hover');
        });
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const engine = createEngine();
    initScroll(engine);
    initUI(engine);
  });
})();

