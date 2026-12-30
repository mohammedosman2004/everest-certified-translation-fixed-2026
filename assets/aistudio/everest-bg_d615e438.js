// EVEREST Living Alpine Motion Engine v5.0
// 60fps Volumetric Aurora, 3D Rotating Global Meridians, Alpine Horizon Parallax,
// Comet Trails synchronized with the EVEREST Royal Crest, and Scroll-Reveal Cascade
(function (global) {
  'use strict';

  const MOTION_PREF_KEY = 'everest_ambient_motion_v5';
  const instances = [];

  function isMotionEnabled() {
    const saved = localStorage.getItem(MOTION_PREF_KEY);
    if (saved !== null) return saved === '1';
    return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function setMotionEnabled(enabled) {
    localStorage.setItem(MOTION_PREF_KEY, enabled ? '1' : '0');
    document.body.classList.toggle('motion-paused', !enabled);
    instances.forEach(inst => { inst.enabled = enabled; });
    document.querySelectorAll('[data-motion-toggle]').forEach(btn => {
      btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      const isEn = document.documentElement.lang === 'en';
      btn.textContent = enabled
        ? (isEn ? '✦ Cinematic Motion: ON' : '✦ الخلفية السينمائية: تعمل')
        : (isEn ? '✦ Cinematic Motion: OFF' : '✦ الخلفية السينمائية: متوقفة');
    });
  }

  function mountCanvas(canvas, anchorSelector) {
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    const host = canvas.parentElement;
    const state = {
      canvas, ctx, host, anchorSelector,
      w: 0, h: 0,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      t: 0,
      enabled: isMotionEnabled(),
      mx: 0.5, my: 0.45,
      tx: 0.5, ty: 0.45,
      particles: []
    };

    function seedParticles() {
      const count = state.w < 680 ? 34 : 66;
      state.particles = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * state.w,
        y: Math.random() * state.h,
        r: 0.9 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 0.26,
        vy: -0.15 - Math.random() * 0.38,
        alpha: 0.25 + Math.random() * 0.65,
        gold: i % 3 === 0,
        phase: Math.random() * Math.PI * 2
      }));
    }

    function resize() {
      const rect = host.getBoundingClientRect();
      state.w = Math.max(320, Math.floor(rect.width));
      state.h = Math.max(240, Math.floor(rect.height));
      canvas.width = Math.floor(state.w * state.dpr);
      canvas.height = Math.floor(state.h * state.dpr);
      ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
      seedParticles();
    }

    function getAnchorCenter() {
      if (anchorSelector) {
        const el = host.querySelector(anchorSelector);
        if (el) {
          const hr = host.getBoundingClientRect();
          const er = el.getBoundingClientRect();
          if (er.width > 0 && er.height > 0) {
            return {
              x: (er.left - hr.left) + er.width / 2,
              y: (er.top - hr.top) + er.height / 2,
              radius: Math.max(er.width, er.height) * 0.72
            };
          }
        }
      }
      return { x: state.w * 0.5, y: state.h * 0.46, radius: Math.min(state.w, state.h) * 0.22 };
    }

    function drawVolumetricAurora() {
      const { w, h, t, mx, my } = state;
      const shiftX = (mx - 0.5) * 35;
      const shiftY = (my - 0.5) * 20;

      // Ambient royal nebula orbs
      const orb1 = ctx.createRadialGradient(w * 0.18 + shiftX, h * 0.22 + shiftY, 10, w * 0.18 + shiftX, h * 0.22 + shiftY, w * 0.42);
      orb1.addColorStop(0, 'rgba(28, 163, 199, 0.20)');
      orb1.addColorStop(1, 'rgba(4, 13, 26, 0)');
      ctx.fillStyle = orb1;
      ctx.fillRect(0, 0, w, h);

      const orb2 = ctx.createRadialGradient(w * 0.82 - shiftX, h * 0.76 - shiftY, 10, w * 0.82 - shiftX, h * 0.76 - shiftY, w * 0.38);
      orb2.addColorStop(0, 'rgba(212, 175, 95, 0.14)');
      orb2.addColorStop(1, 'rgba(4, 13, 26, 0)');
      ctx.fillStyle = orb2;
      ctx.fillRect(0, 0, w, h);

      // Silky Alpine Aurora Ribbons
      const waves = [
        { amp: 36, freq: 0.0024, speed: 0.52, yBase: h * 0.30, color: 'rgba(28, 163, 199, 0.13)' },
        { amp: 44, freq: 0.0019, speed: -0.36, yBase: h * 0.55, color: 'rgba(212, 175, 95, 0.10)' },
        { amp: 28, freq: 0.0031, speed: 0.65, yBase: h * 0.74, color: 'rgba(76, 195, 224, 0.10)' }
      ];
      waves.forEach(wv => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 22) {
          const y = wv.yBase
            + Math.sin(x * wv.freq + t * wv.speed) * wv.amp
            + Math.cos(x * wv.freq * 0.52 - t * wv.speed * 0.72) * (wv.amp * 0.45);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, wv.yBase - wv.amp, 0, h);
        g.addColorStop(0, wv.color);
        g.addColorStop(1, 'rgba(4, 13, 26, 0)');
        ctx.fillStyle = g;
        ctx.fill();
      });

      // Architectural Everest Mountain Range Silhouette along bottom horizon
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, h);
      const peaks = [
        [0, 0.94], [0.12, 0.84], [0.22, 0.90], [0.36, 0.77], [0.47, 0.87],
        [0.58, 0.73], [0.69, 0.86], [0.83, 0.79], [0.94, 0.89], [1.0, 0.93]
      ];
      peaks.forEach(([px, py], i) => {
        const x = px * w + (mx - 0.5) * (i % 2 === 0 ? 12 : -10);
        const y = py * h + Math.sin(t * 0.4 + i) * 2.5;
        ctx.lineTo(x, y);
      });
      ctx.lineTo(w, h);
      ctx.closePath();
      const mg = ctx.createLinearGradient(0, h * 0.72, 0, h);
      mg.addColorStop(0, 'rgba(212, 175, 95, 0.08)');
      mg.addColorStop(0.45, 'rgba(15, 44, 78, 0.25)');
      mg.addColorStop(1, 'rgba(4, 13, 26, 0.55)');
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 175, 95, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    function draw3DGlobeAndComets() {
      const anchor = getAnchorCenter();
      const { t, mx, my } = state;
      const ox = anchor.x + (mx - 0.5) * 16;
      const oy = anchor.y + (my - 0.5) * 12;
      const R = Math.max(92, anchor.radius * 1.48);

      // Luminous crest halo
      const glow = ctx.createRadialGradient(ox, oy, R * 0.12, ox, oy, R * 1.9);
      glow.addColorStop(0, 'rgba(28, 163, 199, 0.28)');
      glow.addColorStop(0.45, 'rgba(212, 175, 95, 0.13)');
      glow.addColorStop(1, 'rgba(4, 13, 26, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(ox, oy, R * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(ox, oy);

      // 3D Projected Rotating Wireframe Globe Meridians
      const meridianCount = 6;
      for (let i = 0; i < meridianCount; i++) {
        const angle = (i / meridianCount) * Math.PI + t * 0.22;
        const scaleX = Math.cos(angle);
        ctx.save();
        ctx.scale(Math.abs(scaleX) < 0.04 ? 0.04 : scaleX, 1);
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(212, 175, 95, 0.16)' : 'rgba(76, 195, 224, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Latitude ellipses
      [-0.55, 0, 0.55].forEach(lat => {
        const rLat = R * Math.sqrt(1 - lat * lat);
        const yOff = R * lat;
        ctx.save();
        ctx.translate(0, yOff);
        ctx.scale(1, 0.28);
        ctx.strokeStyle = lat === 0 ? 'rgba(230, 197, 122, 0.25)' : 'rgba(125, 211, 252, 0.14)';
        ctx.lineWidth = lat === 0 ? 1.3 : 0.9;
        ctx.beginPath();
        ctx.arc(0, 0, rLat, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Dual Orbiting Glowing Comets with Tapered Light Trails
      const orbits = [
        { rad: R * 1.12, speed: 0.72, tilt: 0.35, color: '#7dd3fc', head: '#ffffff' },
        { rad: R * 1.30, speed: -0.52, tilt: -0.45, color: '#e6c57a', head: '#fffbeb' }
      ];
      orbits.forEach(ob => {
        ctx.save();
        ctx.rotate(ob.tilt);
        const headA = t * ob.speed;
        const trailLen = 0.65;
        const steps = 14;
        for (let s = 0; s < steps; s++) {
          const frac = s / steps;
          const a1 = headA - frac * trailLen * Math.sign(ob.speed);
          const a2 = headA - (frac + 1 / steps) * trailLen * Math.sign(ob.speed);
          ctx.strokeStyle = ob.color;
          ctx.globalAlpha = (1 - frac) * 0.65;
          ctx.lineWidth = (1 - frac) * 2.8 + 0.5;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a1) * ob.rad, Math.sin(a1) * ob.rad * 0.48);
          ctx.lineTo(Math.cos(a2) * ob.rad, Math.sin(a2) * ob.rad * 0.48);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = ob.head;
        ctx.beginPath();
        ctx.arc(Math.cos(headA) * ob.rad, Math.sin(headA) * ob.rad * 0.48, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Harmonic expanding sonar ring
      const pulse = (t * 0.32) % 1;
      ctx.strokeStyle = `rgba(212, 175, 95, ${(1 - pulse) * 0.24})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, R * (0.72 + pulse * 0.95), 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    function drawParticles() {
      const { particles, w, h, t, mx, my } = state;
      const curX = mx * w;
      const curY = my * h;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -12) { p.y = h + 12; p.x = Math.random() * w; }
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;

        const twinkle = 0.52 + 0.48 * Math.sin(t * 2.0 + p.phase);
        const a = p.alpha * twinkle;
        ctx.fillStyle = p.gold ? `rgba(230, 197, 122, ${a.toFixed(3)})` : `rgba(125, 211, 252, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();

        const distM = Math.hypot(p.x - curX, p.y - curY);
        if (distM < 165) {
          ctx.strokeStyle = `rgba(125, 211, 252, ${((1 - distM / 165) * 0.26).toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(curX, curY);
          ctx.stroke();
        }
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < 90) {
            ctx.strokeStyle = `rgba(212, 175, 95, ${((1 - d / 90) * 0.11).toFixed(3)})`;
            ctx.lineWidth = 0.55;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }
      }
    }

    function frame() {
      if (!document.hidden && state.enabled) {
        state.t += 0.016;
        state.mx += (state.tx - state.mx) * 0.06;
        state.my += (state.ty - state.my) * 0.06;
        ctx.clearRect(0, 0, state.w, state.h);
        drawVolumetricAurora();
        draw3DGlobeAndComets();
        drawParticles();
      } else if (!state.enabled) {
        ctx.clearRect(0, 0, state.w, state.h);
        draw3DGlobeAndComets();
      }
      requestAnimationFrame(frame);
    }

    host.addEventListener('mousemove', (e) => {
      const r = host.getBoundingClientRect();
      state.tx = (e.clientX - r.left) / Math.max(1, r.width);
      state.ty = (e.clientY - r.top) / Math.max(1, r.height);
    }, { passive: true });

    window.addEventListener('resize', resize);
    resize();
    instances.push(state);
    requestAnimationFrame(frame);
    return state;
  }

  function initScrollReveal() {
    const targets = document.querySelectorAll('.process-card, .sector-card, .stat-card, .card, .cta-banner, .tracker-dock');
    if (!('IntersectionObserver' in window)) {
      targets.forEach(el => el.classList.add('in-view'));
      return;
    }
    const vh = window.innerHeight || 900;
    const io = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          en.target.classList.add('in-view');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.05, rootMargin: '0px 0px -10px 0px' });

    targets.forEach((el, idx) => {
      const rect = el.getBoundingClientRect();
      // Skip elements inside hidden views (display:none) until that tab becomes active
      if (rect.width === 0 && rect.height === 0) return;
      if (rect.top < vh * 0.98) {
        el.classList.add('reveal-item', 'in-view');
        return;
      }
      if (!el.classList.contains('reveal-item')) {
        el.classList.add('reveal-item');
        el.style.transitionDelay = `${Math.min(idx % 6, 4) * 50}ms`;
        io.observe(el);
      } else if (!el.classList.contains('in-view')) {
        io.observe(el);
      }
    });

    // Safety sweep: ensure no visible element in viewport ever stays hidden
    setTimeout(() => {
      document.querySelectorAll('.reveal-item:not(.in-view)').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top < (window.innerHeight || 900) * 1.05) {
          el.classList.add('in-view');
        }
      });
    }, 650);
  }

  function initAll() {
    document.body.classList.toggle('motion-paused', !isMotionEnabled());
    document.querySelectorAll('canvas[data-everest-bg]').forEach(cv => {
      mountCanvas(cv, cv.getAttribute('data-anchor') || '.hero-emblem');
    });
    setMotionEnabled(isMotionEnabled());
    setTimeout(initScrollReveal, 60);
  }

  function toggleMotion() { setMotionEnabled(!isMotionEnabled()); }

  global.EverestMotion = { initAll, toggleMotion, isMotionEnabled, setMotionEnabled, mountCanvas, initScrollReveal };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAll);
  else initAll();
})(window);
