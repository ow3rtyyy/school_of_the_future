(function () {
  'use strict';

  const canvas = document.getElementById('meteor-game');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const scoreEl = document.getElementById('game-score');
  const bestEl = document.getElementById('game-best');
  const statusEl = document.getElementById('game-status');
  const overlay = document.getElementById('game-overlay');
  const overlayKicker = document.getElementById('game-overlay-kicker');
  const overlayTitle = document.getElementById('game-overlay-title');
  const overlayText = document.getElementById('game-overlay-text');
  const actionBtn = document.getElementById('game-action');
  const stage = document.querySelector('.game-stage');
  const padBtn = document.querySelector('.game-pad button[data-flap]');

  const BEST_KEY = 'sotf-meteor-best';
  const TARGET = 100;
  const C = {
    blue: '#25b7e3',
    blueDeep: '#086b99',
    lime: '#b8e51b',
    paper: '#f6f9fc',
    ink: '#0b2038',
    space: '#04121f'
  };

  let scale = 1;
  let viewW = 440;
  let viewH = 440;
  let unit = 1;
  let state = 'idle';
  let score = 0;
  let best = loadBest();
  let speed = 0;
  let gapSize = 0;
  let rocketX = 120;
  let rocketY = 200;
  let rocketVy = 0;
  let tilt = 0;
  let meteors = [];
  let particles = [];
  let lastFrame = 0;
  let inView = true;
  let spawnGap = 260;
  let land = { t: 0, startY: 0, startX: 0, groundY: 0, shown: false };

  const bgStars = [];
  for (let i = 0; i < 96; i += 1) {
    bgStars.push({
      x: Math.random(),
      y: Math.random(),
      r: Math.random() < 0.24 ? 2 : 1,
      p: Math.random() * Math.PI * 2,
      layer: 0.25 + Math.random() * 0.75,
      c: ['#e9fbff', '#25b7e3', '#b8e51b', '#ffffff'][i % 4]
    });
  }

  const farPlanets = [];
  for (let i = 0; i < 3; i += 1) {
    farPlanets.push({
      x: Math.random(),
      y: 0.14 + Math.random() * 0.62,
      r: 0.028 + Math.random() * 0.05,
      v: 0.0006 + Math.random() * 0.0012
    });
  }

  const ZONES = [
    {
      name: 'Орбита класса',
      sky: [[3, 14, 25], [6, 24, 42], [4, 18, 31]],
      nebA: [37, 183, 227],
      nebB: [184, 229, 27],
      accent: [37, 183, 227],
      planet: { x: 0.82, y: 0.2, r: 0.16, ring: true, c: [[47, 109, 146], [15, 58, 86], [6, 31, 48]] }
    },
    {
      name: 'Пояс астероидов',
      sky: [[10, 11, 22], [24, 19, 34], [7, 9, 16]],
      nebA: [126, 96, 214],
      nebB: [255, 146, 84],
      accent: [255, 158, 94],
      planet: { x: 0.2, y: 0.24, r: 0.21, ring: false, c: [[122, 92, 72], [66, 46, 34], [26, 18, 14]] }
    },
    {
      name: 'Красная планета',
      sky: [[26, 9, 11], [44, 16, 18], [15, 6, 9]],
      nebA: [255, 112, 74],
      nebB: [255, 196, 128],
      accent: [255, 128, 86],
      planet: { x: 0.78, y: 0.3, r: 0.25, ring: false, c: [[196, 96, 62], [116, 48, 32], [42, 17, 13]] }
    },
    {
      name: 'Ледяной мир',
      sky: [[6, 19, 32], [11, 36, 55], [4, 15, 26]],
      nebA: [124, 222, 255],
      nebB: [198, 244, 255],
      accent: [154, 226, 255],
      planet: { x: 0.28, y: 0.2, r: 0.19, ring: true, c: [[154, 222, 242], [62, 134, 164], [16, 46, 62]] }
    },
    {
      name: 'Туманность Гефест',
      sky: [[17, 6, 30], [32, 11, 47], [11, 4, 21]],
      nebA: [184, 96, 255],
      nebB: [92, 224, 202],
      accent: [190, 128, 255],
      planet: { x: 0.72, y: 0.26, r: 0.22, ring: true, c: [[124, 84, 186], [62, 42, 104], [21, 13, 38]] }
    }
  ];

  function copyZone(zone) {
    return {
      sky: zone.sky.map((color) => color.slice()),
      nebA: zone.nebA.slice(),
      nebB: zone.nebB.slice(),
      accent: zone.accent.slice(),
      planet: {
        x: zone.planet.x,
        y: zone.planet.y,
        r: zone.planet.r,
        ring: zone.planet.ring,
        c: zone.planet.c.map((color) => color.slice())
      }
    };
  }

  function mixColor(from, to, t) {
    return [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
      from[2] + (to[2] - from[2]) * t
    ];
  }

  function cssColor(color, alpha) {
    const r = Math.round(Math.max(0, Math.min(255, color[0])));
    const g = Math.round(Math.max(0, Math.min(255, color[1])));
    const b = Math.round(Math.max(0, Math.min(255, color[2])));
    return alpha === undefined ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
  }

  let pal = copyZone(ZONES[0]);
  let zoneIndex = 0;

  function zoneForScore(value) {
    return Math.min(ZONES.length - 1, Math.floor(value / 20));
  }

  function updatePalette(dt) {
    const target = ZONES[zoneIndex];
    const t = Math.min(1, dt * 2.2);
    pal.sky = pal.sky.map((color, i) => mixColor(color, target.sky[i], t));
    pal.nebA = mixColor(pal.nebA, target.nebA, t);
    pal.nebB = mixColor(pal.nebB, target.nebB, t);
    pal.accent = mixColor(pal.accent, target.accent, t);
    pal.planet.x += (target.planet.x - pal.planet.x) * t;
    pal.planet.y += (target.planet.y - pal.planet.y) * t;
    pal.planet.r += (target.planet.r - pal.planet.r) * t;
    pal.planet.c = pal.planet.c.map((color, i) => mixColor(color, target.planet.c[i], t));
    pal.planet.ring = target.planet.ring;
  }

  function loadBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch (error) {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      localStorage.setItem(BEST_KEY, String(value));
    } catch (error) {
      /* localStorage может быть недоступен */
    }
  }

  function plural(n, forms) {
    const n10 = n % 10;
    const n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return forms[0];
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
    return forms[2];
  }

  function meteorWord(n) {
    return plural(n, ['метеорит', 'метеорита', 'метеоритов']);
  }

  function rand(seed) {
    const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = Math.max(1, Math.round(rect.width * dpr));
    const py = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== px || canvas.height !== py) {
      canvas.width = px;
      canvas.height = py;
    }
    scale = dpr;
    viewW = rect.width;
    viewH = rect.height;
    unit = Math.max(0.72, Math.min(1.2, viewH / 600));
    rocketX = Math.max(64 * unit, Math.min(viewW * 0.32, 150 * unit));
    if (state === 'idle') rocketY = viewH * 0.42;
    if (state === 'over') rocketY = Math.min(rocketY, viewH - 20 * unit);
  }

  function showOverlay(kicker, title, text, button, victory) {
    overlayKicker.textContent = kicker;
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    actionBtn.textContent = button;
    overlay.classList.toggle('is-victory', Boolean(victory));
    overlay.hidden = false;
  }

  function hideOverlay() {
    overlay.hidden = true;
  }

  function updateHud() {
    if (scoreEl) scoreEl.textContent = String(score);
    if (bestEl) bestEl.textContent = String(best);
    if (!statusEl) return;
    statusEl.textContent =
      state === 'running' ? 'Полёт выполняется' :
      state === 'paused' ? 'Пауза' :
      state === 'landing' ? 'Посадка' :
      state === 'over' ? 'Полёт завершён' : 'Готово к старту';
  }

  function reset() {
    score = 0;
    speed = 178 * unit;
    gapSize = viewH * 0.29;
    rocketY = viewH * 0.42;
    rocketVy = 0;
    tilt = 0;
    meteors = [];
    particles = [];
    land = { t: 0, startY: 0, startX: rocketX, groundY: viewH * 0.82, shown: false };
    zoneIndex = 0;
    pal = copyZone(ZONES[0]);
    spawnGap = speed * 1.75;
    spawnMeteor(viewW + 90 * unit);
    updateHud();
  }

  function spawnMeteor(x) {
    const margin = gapSize / 2 + viewH * 0.11;
    const minCenter = margin;
    const maxCenter = Math.max(margin, viewH - margin);
    const center = minCenter + Math.random() * (maxCenter - minCenter);
    const width = Math.max(58 * unit, viewW * 0.14);
    meteors.push({
      x,
      w: width,
      gapTop: center - gapSize / 2,
      gapBottom: center + gapSize / 2,
      scored: false,
      seed: Math.random() * 1000
    });
  }

  function start() {
    reset();
    state = 'running';
    lastFrame = performance.now();
    hideOverlay();
    flap();
    updateHud();
  }

  function pause() {
    if (state !== 'running') return;
    state = 'paused';
    showOverlay('Пауза в поясе астероидов', 'Двигатель на холостом ходу', 'Ракета ждёт команды. Продолжите полёт, когда будете готовы.', 'Продолжить полёт');
    updateHud();
  }

  function resume() {
    if (state !== 'paused') return;
    state = 'running';
    lastFrame = performance.now();
    hideOverlay();
    updateHud();
  }

  function explode() {
    if (particles.length) return;
    for (let i = 0; i < 26; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const power = (60 + Math.random() * 190) * unit;
      particles.push({
        x: rocketX,
        y: rocketY,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        life: 0.55 + Math.random() * 0.5,
        age: 0,
        r: (1.6 + Math.random() * 2.6) * unit,
        c: Math.random() < 0.4 ? C.lime : (Math.random() < 0.6 ? '#ffb347' : '#8fd8f2')
      });
    }
  }

  function gameOver() {
    state = 'over';
    explode();
    updateHud();
    showOverlay(
      'Столкновение',
      `Пройдено ${score} ${meteorWord(score)}`,
      `Рекорд — ${best}. Попробуйте пролететь чуть дальше: скорость растёт с каждым метеоритом.`,
      'Играть снова'
    );
  }

  function startLanding() {
    state = 'landing';
    meteors = [];
    particles = [];
    land = { t: 0, startX: rocketX, startY: rocketY, groundY: viewH * 0.82, shown: false, dust: false };
    if (score > best) {
      best = score;
      saveBest(best);
    }
    updateHud();
  }

  function updateLanding(dt) {
    land.t += dt;
    const t = land.t;
    const groundY = land.groundY;
    const targetY = groundY - 24 * unit;
    const descent = Math.min(1, t / 1.5);
    const ease = 1 - Math.pow(1 - descent, 3);
    rocketY = land.startY + (targetY - land.startY) * ease;
    tilt += (-Math.PI / 2 - tilt) * Math.min(1, dt * 3.4);

    if (!land.dust && t >= 1.45) {
      land.dust = true;
      for (let i = 0; i < 18; i += 1) {
        particles.push({
          x: rocketX + (Math.random() - 0.5) * 30 * unit,
          y: groundY - 2,
          vx: (Math.random() - 0.5) * 110 * unit,
          vy: -Math.random() * 70 * unit,
          life: 0.5 + Math.random() * 0.45,
          age: 0,
          r: (1.2 + Math.random() * 2.2) * unit,
          c: 'rgba(206,220,232,.9)'
        });
      }
    }

    particles.forEach((p) => {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 130 * unit * dt;
    });
    particles = particles.filter((p) => p.age < p.life);

    if (t >= 3.9 && !land.shown) {
      land.shown = true;
      showOverlay(
        'Миссия выполнена',
        'Космонавт на новой планете',
        `${TARGET} ${meteorWord(TARGET)} позади. Ракета села, космонавт вышел и водрузил красный флаг.`,
        'Играть снова',
        true
      );
      updateHud();
    }
  }

  function flap() {
    if (state === 'idle' || state === 'over') {
      start();
      return;
    }
    if (state !== 'running') return;
    rocketVy = -560 * unit;
    for (let i = 0; i < 5; i += 1) {
      const angle = Math.PI * (0.75 + Math.random() * 0.5);
      particles.push({
        x: rocketX - 20 * unit,
        y: rocketY + Math.sin(angle) * 7 * unit,
        vx: -60 * unit + Math.random() * 40 * unit,
        vy: Math.cos(angle) * 40 * unit,
        life: 0.35 + Math.random() * 0.25,
        age: 0,
        r: (1.2 + Math.random() * 1.8) * unit,
        c: '#ffb347'
      });
    }
  }

  function toggleAction() {
    if (state === 'running') pause();
    else if (state === 'paused') resume();
    else start();
  }

  function circleHitsRect(cx, cy, r, x, y, w, h) {
    const nx = Math.max(x, Math.min(cx, x + w));
    const ny = Math.max(y, Math.min(cy, y + h));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < r * r;
  }

  function update(dt) {
    updatePalette(dt);
    if (state === 'landing') {
      updateLanding(dt);
      return;
    }
    if (state !== 'running') {
      particles.forEach((p) => {
        p.age += dt;
      });
      particles = particles.filter((p) => p.age < p.life);
      return;
    }

    rocketVy += 1950 * unit * dt;
    if (rocketVy > 780 * unit) rocketVy = 780 * unit;
    rocketY += rocketVy * dt;

    const radius = 12.5 * unit;
    if (rocketY < radius) {
      rocketY = radius;
      if (rocketVy < 0) rocketVy = 0;
    }
    if (rocketY > viewH - radius) {
      rocketY = viewH - radius;
      gameOver();
      return;
    }

    tilt = Math.max(-0.42, Math.min(0.85, rocketVy / (900 * unit)));

    speed = Math.min(330 * unit, speed + 3.2 * unit * dt * 4);
    spawnGap = Math.max(190 * unit, speed * 1.62);

    meteors.forEach((m) => {
      m.x -= speed * dt;
    });

    const last = meteors[meteors.length - 1];
    if (!last || last.x + last.w < viewW - spawnGap) {
      spawnMeteor(viewW + 30 * unit);
    }
    meteors = meteors.filter((m) => m.x + m.w > -40);

    meteors.forEach((m) => {
      if (!m.scored && m.x + m.w < rocketX - radius) {
        m.scored = true;
        score += 1;
        if (score > best) {
          best = score;
          saveBest(best);
        }
        gapSize = Math.max(viewH * 0.215, gapSize - 2.2 * unit);
        zoneIndex = zoneForScore(score);
        updateHud();
      }
    });

    if (score >= TARGET) {
      startLanding();
      return;
    }

    for (let i = 0; i < meteors.length; i += 1) {
      const m = meteors[i];
      if (m.x > rocketX + radius || m.x + m.w < rocketX - radius) continue;
      const left = m.x + 4;
      const width = m.w - 8;
      if (
        circleHitsRect(rocketX, rocketY, radius, left, 0, width, m.gapTop) ||
        circleHitsRect(rocketX, rocketY, radius, left, m.gapBottom, width, viewH - m.gapBottom)
      ) {
        gameOver();
        return;
      }
    }

    particles.forEach((p) => {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * unit * dt;
    });
    particles = particles.filter((p) => p.age < p.life);
  }

  function drawBackground(now) {
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, cssColor(pal.sky[0]));
    sky.addColorStop(0.55, cssColor(pal.sky[1]));
    sky.addColorStop(1, cssColor(pal.sky[2]));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    const nebula = ctx.createRadialGradient(viewW * 0.72, viewH * 0.24, 0, viewW * 0.72, viewH * 0.24, viewW * 0.55);
    nebula.addColorStop(0, cssColor(pal.nebA, 0.17));
    nebula.addColorStop(1, cssColor(pal.nebA, 0));
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, viewW, viewH);

    const nebulaLime = ctx.createRadialGradient(viewW * 0.2, viewH * 0.85, 0, viewW * 0.2, viewH * 0.85, viewW * 0.45);
    nebulaLime.addColorStop(0, cssColor(pal.nebB, 0.1));
    nebulaLime.addColorStop(1, cssColor(pal.nebB, 0));
    ctx.fillStyle = nebulaLime;
    ctx.fillRect(0, 0, viewW, viewH);

    const planetR = Math.min(viewW, viewH) * pal.planet.r;
    const planetX = viewW * pal.planet.x;
    const planetY = viewH * pal.planet.y;
    ctx.save();
    ctx.globalAlpha = 0.5;
    const planet = ctx.createRadialGradient(planetX - planetR * 0.35, planetY - planetR * 0.35, planetR * 0.1, planetX, planetY, planetR);
    planet.addColorStop(0, cssColor(pal.planet.c[0]));
    planet.addColorStop(0.6, cssColor(pal.planet.c[1]));
    planet.addColorStop(1, cssColor(pal.planet.c[2]));
    ctx.fillStyle = planet;
    ctx.beginPath();
    ctx.arc(planetX, planetY, planetR, 0, Math.PI * 2);
    ctx.fill();
    if (pal.planet.ring) {
      ctx.strokeStyle = cssColor(pal.accent, 0.35);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(planetX, planetY, planetR * 1.55, planetR * 0.42, -0.42, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    farPlanets.forEach((fp) => {
      fp.x -= (state === 'running' ? 0.0009 + fp.v * 0.5 : 0.0004);
      if (fp.x < -0.12) fp.x += 1.24;
      const r = Math.min(viewW, viewH) * fp.r;
      ctx.save();
      ctx.globalAlpha = 0.34;
      const far = ctx.createRadialGradient(viewW * fp.x - r * 0.3, viewH * fp.y - r * 0.3, r * 0.1, viewW * fp.x, viewH * fp.y, r);
      far.addColorStop(0, cssColor(pal.planet.c[0]));
      far.addColorStop(1, cssColor(pal.planet.c[2]));
      ctx.fillStyle = far;
      ctx.beginPath();
      ctx.arc(viewW * fp.x, viewH * fp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    bgStars.forEach((s) => {
      const drift = state === 'running' ? (speed || 0) * 0.06 * s.layer : 8 * s.layer;
      s.x -= (drift * 0.016) / Math.max(viewW, 1);
      if (s.x < 0) s.x += 1;
      if (s.x > 1) s.x -= 1;
      ctx.globalAlpha = state === 'running'
        ? 0.35 + 0.5 * Math.abs(Math.sin(now / 900 + s.p))
        : 0.3 + 0.4 * Math.abs(Math.sin(now / 1400 + s.p));
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x * viewW, s.y * viewH, s.r, s.r);
    });
    ctx.globalAlpha = 1;
  }

  function rockPath(x, y, w, h, seed, gapAtBottom) {
    const stepY = Math.max(14, h / 9);
    const stepX = Math.max(14, w / 5);
    const pts = [];
    let i = 0;
    for (let yy = 0; yy <= h; yy += stepY) {
      pts.push([x + w + (rand(seed + i * 3.1) - 0.5) * 7, y + yy]);
      i += 1;
    }
    for (let xx = w; xx >= 0; xx -= stepX) {
      const bulge = gapAtBottom ? (rand(seed + xx * 1.7 + 9) - 0.5) * 7 : (rand(seed + xx * 2.3) - 0.5) * 3;
      pts.push([x + xx, y + h + bulge]);
      i += 1;
    }
    for (let yy = h; yy >= 0; yy -= stepY) {
      pts.push([x + (rand(seed + i * 5.3 + 3) - 0.5) * 7, y + yy]);
      i += 1;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let p = 1; p < pts.length; p += 1) ctx.lineTo(pts[p][0], pts[p][1]);
    ctx.closePath();
  }

  function drawCraters(x, y, w, h, seed) {
    const count = Math.max(3, Math.round(h / 46));
    for (let i = 0; i < count; i += 1) {
      const cx = x + w * (0.24 + rand(seed + i * 7.7) * 0.52);
      const cy = y + h * (0.06 + rand(seed + i * 3.3 + 1) * 0.88);
      const r = Math.min(w, h) * (0.08 + rand(seed + i * 5.1 + 2) * 0.1);
      const crater = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.2, cx, cy, r);
      crater.addColorStop(0, 'rgba(12,24,34,.75)');
      crater.addColorStop(0.75, 'rgba(22,40,54,.6)');
      crater.addColorStop(1, 'rgba(120,150,168,.35)');
      ctx.fillStyle = crater;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * (0.72 + rand(seed + i) * 0.3), rand(seed + i * 9) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMeteors() {
    meteors.forEach((m) => {
      const topH = m.gapTop;
      const bottomY = m.gapBottom;
      const bottomH = viewH - bottomY;

      if (topH > 2) {
        ctx.save();
        const g = ctx.createLinearGradient(m.x, 0, m.x + m.w, 0);
        g.addColorStop(0, '#2c241d');
        g.addColorStop(0.35, '#7b6754');
        g.addColorStop(0.7, '#5d4c3d');
        g.addColorStop(1, '#241c16');
        rockPath(m.x, -2, m.w, topH + 2, m.seed, true);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,186,158,.4)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.clip();
        drawCraters(m.x, 0, m.w, topH, m.seed);
        ctx.restore();

        const rim = ctx.createLinearGradient(0, topH - 16 * unit, 0, topH + 4 * unit);
        rim.addColorStop(0, 'rgba(255,150,70,0)');
        rim.addColorStop(0.7, 'rgba(255,150,70,.18)');
        rim.addColorStop(1, 'rgba(255,186,110,.4)');
        ctx.fillStyle = rim;
        ctx.fillRect(m.x, Math.max(0, topH - 16 * unit), m.w, 20 * unit);
      }

      if (bottomH > 2) {
        ctx.save();
        const g = ctx.createLinearGradient(m.x, 0, m.x + m.w, 0);
        g.addColorStop(0, '#241c16');
        g.addColorStop(0.35, '#5d4c3d');
        g.addColorStop(0.7, '#7b6754');
        g.addColorStop(1, '#2c241d');
        rockPath(m.x, bottomY, m.w, bottomH + 2, m.seed + 17, false);
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = 'rgba(214,186,158,.4)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.clip();
        drawCraters(m.x, bottomY, m.w, bottomH, m.seed + 17);
        ctx.restore();

        const rim = ctx.createLinearGradient(0, bottomY - 4 * unit, 0, bottomY + 16 * unit);
        rim.addColorStop(0, 'rgba(255,186,110,.4)');
        rim.addColorStop(0.3, 'rgba(255,150,70,.18)');
        rim.addColorStop(1, 'rgba(255,150,70,0)');
        ctx.fillStyle = rim;
        ctx.fillRect(m.x, bottomY - 4 * unit, m.w, 20 * unit);
      }
    });
  }

  function drawRocket(now) {
    const k = unit;
    const r = 12.5 * k;
    ctx.save();
    ctx.translate(rocketX, rocketY);
    ctx.rotate(tilt);

    if (state === 'running' || (state === 'landing' && land.t < 1.5)) {
      const flicker = 0.72 + Math.abs(Math.sin(now / 55)) * 0.38;
      const flame = ctx.createLinearGradient(-r * 0.9, 0, -r * 2.9 * flicker, 0);
      flame.addColorStop(0, 'rgba(255,236,180,.95)');
      flame.addColorStop(0.45, 'rgba(255,176,71,.85)');
      flame.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-r * 0.95, -r * 0.42);
      ctx.lineTo(-r * 2.9 * flicker, 0);
      ctx.lineTo(-r * 0.95, r * 0.42);
      ctx.closePath();
      ctx.fill();
    }

    ctx.shadowColor = 'rgba(37,183,227,.75)';
    ctx.shadowBlur = 16 * k;

    const body = ctx.createLinearGradient(0, -r, 0, r);
    body.addColorStop(0, '#f4fbff');
    body.addColorStop(0.55, '#cfe4f0');
    body.addColorStop(1, '#8fb2c6');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(r * 0.75, -r * 0.72);
    ctx.quadraticCurveTo(r * 1.55, 0, r * 0.75, r * 0.72);
    ctx.lineTo(-r * 0.95, r * 0.72);
    ctx.quadraticCurveTo(-r * 1.35, 0, -r * 0.95, -r * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(37,183,227,.85)';
    ctx.lineWidth = 1.2 * k;
    ctx.stroke();

    ctx.fillStyle = C.lime;
    ctx.beginPath();
    ctx.moveTo(r * 0.7, -r * 0.6);
    ctx.quadraticCurveTo(r * 1.9, 0, r * 0.7, r * 0.6);
    ctx.quadraticCurveTo(r * 1.15, 0, r * 0.7, -r * 0.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = C.blueDeep;
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, -r * 0.7);
    ctx.lineTo(-r * 1.85, -r * 1.25);
    ctx.lineTo(-r * 1.3, -r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.9, r * 0.7);
    ctx.lineTo(-r * 1.85, r * 1.25);
    ctx.lineTo(-r * 1.3, r * 0.15);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0a2a3d';
    ctx.beginPath();
    ctx.arc(r * 0.18, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(184,229,27,.9)';
    ctx.beginPath();
    ctx.arc(r * 0.18, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.arc(r * 0.26, -r * 0.12, r * 0.07, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawParticles() {
    particles.forEach((p) => {
      const left = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, left);
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * (0.4 + left * 0.8), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function roundRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, radius);
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawGround() {
    const gy = land.groundY;
    const surface = ctx.createLinearGradient(0, gy - 12 * unit, 0, viewH);
    surface.addColorStop(0, cssColor(mixColor(pal.accent, [12, 20, 30], 0.5)));
    surface.addColorStop(0.18, cssColor(mixColor(pal.accent, [8, 14, 22], 0.82)));
    surface.addColorStop(1, '#040a11');
    ctx.fillStyle = surface;
    ctx.fillRect(0, gy, viewW, viewH - gy);

    ctx.strokeStyle = cssColor(pal.accent, 0.65);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, gy + 0.5);
    ctx.lineTo(viewW, gy + 0.5);
    ctx.stroke();

    for (let i = 0; i < 4; i += 1) {
      const cx = (0.12 + i * 0.26) * viewW;
      const cy = gy + (12 + (i % 2) * 16) * unit;
      const r = (10 + (i % 3) * 7) * unit;
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = cssColor(pal.accent, 0.22);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawFlag(x, baseY, grow, now) {
    const k = unit;
    if (grow <= 0.02) return;
    const poleH = 48 * k * Math.min(1, grow);
    ctx.save();
    ctx.strokeStyle = '#dfe9f2';
    ctx.lineWidth = 2 * k;
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.lineTo(x, baseY - poleH);
    ctx.stroke();
    ctx.fillStyle = cssColor(pal.accent, 0.9);
    ctx.beginPath();
    ctx.arc(x, baseY - poleH, 1.9 * k, 0, Math.PI * 2);
    ctx.fill();

    if (grow > 0.4) {
      const w = 26 * k * Math.min(1, (grow - 0.4) / 0.6);
      const top = baseY - poleH + 3 * k;
      const wave = Math.sin(now / 260) * 2 * k;
      ctx.fillStyle = '#e02b2b';
      ctx.beginPath();
      ctx.moveTo(x + 1 * k, top);
      ctx.quadraticCurveTo(x + w * 0.55, top + wave, x + w, top + 3 * k);
      ctx.lineTo(x + w, top + 16 * k + wave);
      ctx.quadraticCurveTo(x + w * 0.55, top + 15 * k, x + 1 * k, top + 13 * k);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 0.8 * k;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawAstronaut(x, baseY, walkPhase, walking) {
    const k = unit;
    ctx.save();
    ctx.translate(x, baseY);
    if (walking) ctx.translate(0, -Math.abs(Math.sin(walkPhase)) * 1.4 * k);

    ctx.fillStyle = '#b9c9d8';
    roundRect(-8 * k, -28 * k, 7 * k, 13 * k, 2.5 * k);
    ctx.fill();

    const swing = walking ? Math.sin(walkPhase) * 3.2 * k : 0;
    ctx.fillStyle = '#e8f1f8';
    roundRect(-5 * k, -13 * k, 4.4 * k, 12 * k + swing, 2 * k);
    ctx.fill();
    roundRect(0.6 * k, -13 * k, 4.4 * k, 12 * k - swing, 2 * k);
    ctx.fill();
    ctx.fillStyle = '#9fb3c4';
    roundRect(-5.2 * k, -2.8 * k + swing, 4.8 * k, 3 * k, 1.4 * k);
    ctx.fill();
    roundRect(0.4 * k, -2.8 * k - swing, 4.8 * k, 3 * k, 1.4 * k);
    ctx.fill();

    const body = ctx.createLinearGradient(0, -30 * k, 0, -10 * k);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(1, '#cdddea');
    ctx.fillStyle = body;
    roundRect(-6.5 * k, -30 * k, 13 * k, 18 * k, 5 * k);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,160,190,.5)';
    ctx.lineWidth = 0.8 * k;
    ctx.stroke();

    ctx.fillStyle = '#e8f1f8';
    roundRect(4 * k, -27 * k, 4 * k, 11 * k, 1.8 * k);
    ctx.fill();

    ctx.fillStyle = '#f7fbff';
    ctx.beginPath();
    ctx.arc(0, -35 * k, 6.8 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,160,190,.55)';
    ctx.stroke();
    ctx.fillStyle = '#0d3a55';
    ctx.beginPath();
    ctx.ellipse(1.2 * k, -35 * k, 4.6 * k, 3.9 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.ellipse(2.6 * k, -36.4 * k, 1.3 * k, 0.9 * k, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawLanding(now) {
    const t = land.t;
    drawGround();
    drawParticles();
    drawRocket(now);

    if (t <= 1.66) return;

    const x0 = rocketX + 14 * unit;
    const x1 = Math.min(viewW - 40 * unit, x0 + 96 * unit);
    const walkP = Math.min(1, Math.max(0, (t - 1.7) / 1.3));
    const ax = x0 + (x1 - x0) * walkP;
    const walking = walkP > 0 && walkP < 1;
    drawAstronaut(ax, land.groundY, t * 9, walking);

    if (t < 3.0) {
      drawFlag(ax + 7 * unit, land.groundY - 20 * unit, 0.4, now);
    } else {
      drawFlag(x1 + 12 * unit, land.groundY, Math.min(1, (t - 3.0) / 0.55), now);
    }
  }

  function drawScore() {
    if (state === 'idle') return;
    ctx.save();
    ctx.font = `700 ${Math.round(40 * unit)}px 'Space Grotesk', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(246,249,252,.92)';
    ctx.shadowColor = 'rgba(4,18,31,.85)';
    ctx.shadowBlur = 10;
    ctx.fillText(String(score), viewW / 2, 16 * unit);
    ctx.restore();

    ctx.save();
    ctx.font = `800 ${Math.round(10 * unit)}px 'Space Grotesk', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = cssColor(pal.accent, 0.95);
    ctx.fillText(ZONES[zoneIndex].name.toUpperCase(), 14 * unit, 14 * unit);
    ctx.restore();

    const barW = Math.min(viewW * 0.42, 230 * unit);
    const barX = (viewW - barW) / 2;
    const barY = 62 * unit;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    roundRect(barX, barY, barW, 4 * unit, 2 * unit);
    ctx.fill();
    ctx.fillStyle = cssColor(pal.accent, 0.95);
    roundRect(barX, barY, Math.max(4 * unit, barW * Math.min(1, score / TARGET)), 4 * unit, 2 * unit);
    ctx.fill();
    ctx.restore();
  }

  function draw(now) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackground(now);
    if (state === 'landing') {
      drawLanding(now);
      return;
    }
    drawMeteors();
    drawParticles();
    if (state !== 'over') drawRocket(now);
    drawScore();
  }

  function frame(now) {
    const dt = Math.min(0.033, lastFrame ? (now - lastFrame) / 1000 : 0.016);
    lastFrame = now;
    update(dt);
    draw(now);
    requestAnimationFrame(frame);
  }

  function onKey(event) {
    if (!inView) return;
    if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'Enter' || event.code === 'KeyW') {
      if (event.target && event.target.closest && event.target.closest('button')) return;
      event.preventDefault();
      flap();
      return;
    }
    if (event.code === 'KeyP') toggleAction();
  }

  if (stage) {
    stage.addEventListener('pointerdown', (event) => {
      if (event.target && event.target.closest && event.target.closest('button')) return;
      event.preventDefault();
      flap();
    });
  }

  if (actionBtn) {
    actionBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleAction();
    });
  }

  if (padBtn) {
    padBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      flap();
    });
  }

  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', resize);
  window.addEventListener('blur', () => {
    if (state === 'running') pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') pause();
  });

  if ('IntersectionObserver' in window && stage) {
    new IntersectionObserver((entries) => {
      inView = entries[0].isIntersecting;
    }, { threshold: 0.25 }).observe(stage);
  }

  function init() {
    resize();
    reset();
    state = 'idle';

    updateHud();
    showOverlay(
      'Полёт к поясу астероидов',
      'Двигатель готов',
      'Пробел, клик или тап по полю — импульс двигателя. Пролетайте в проходы между метеоритами и не заденьте камни.',
      'Начать полёт'
    );
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
