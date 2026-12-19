/**
 * 流星背景特效（纯 canvas，无依赖）。
 *
 * 随机数由固定种子驱动（mulberry32），因此每次打开页面的流星轨迹完全可复现，
 * 不依赖系统时钟或未排序集合，便于排查与回归。
 * 系统开启「减少动态效果」时只画一帧静态流星，不跑动画循环；
 * 标签页隐藏时自动暂停，避免空转耗电。
 */
(() => {
  const SEED = 20251219;
  const MAX_METEORS = 18;
  const COLORS = ['79, 107, 255', '139, 92, 246', '6, 182, 212'];

  /** 固定种子的 PRNG（同一台机器上每次打开页面都是同一串序列） */
  function mulberry32(start) {
    let a = start;
    return function next() {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  const rand = mulberry32(SEED);
  const canvas = document.createElement('canvas');
  canvas.id = 'meteors';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  const meteors = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** 生成一颗流星：角度固定在 20°~30°，保证都是同方向的斜向划过 */
  function makeMeteor(initial) {
    const angle = (20 + rand() * 10) * (Math.PI / 180);
    const speed = 5 + rand() * 7;
    const len = 110 + rand() * 210;
    return {
      x: rand() * (width + height * 0.6) - height * 0.4,
      y: initial ? rand() * height - height * 0.6 : -len * 0.6,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      cos: Math.cos(angle),
      sin: Math.sin(angle),
      len,
      alpha: 0.55 + rand() * 0.4,
      fade: 0.0025 + rand() * 0.004,
      width: 1 + rand() * 1.6,
      color: COLORS[Math.floor(rand() * COLORS.length)],
    };
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.x += m.vx;
      m.y += m.vy;
      m.alpha -= m.fade;
      if (m.alpha <= 0 || m.y - m.len * 0.5 > height + 80 || m.x - m.len > width + 80) {
        meteors.splice(i, 1);
        continue;
      }
      const tailX = m.x - m.cos * m.len;
      const tailY = m.y - m.sin * m.len;
      const grad = ctx.createLinearGradient(tailX, tailY, m.x, m.y);
      grad.addColorStop(0, `rgba(${m.color}, 0)`);
      grad.addColorStop(0.72, `rgba(${m.color}, ${(m.alpha * 0.45).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${m.color}, ${m.alpha.toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = m.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(m.x, m.y);
      ctx.stroke();
      // 流星头部的小光点，浅色背景上更醒目
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, m.alpha + 0.15).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.width * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let raf = 0;
  let frame = 0;

  function loop() {
    raf = window.requestAnimationFrame(loop);
    frame += 1;
    if (!document.hidden && meteors.length < MAX_METEORS && frame % 18 === 0) {
      meteors.push(makeMeteor(false));
    }
    draw();
  }

  function start() {
    if (raf) return;
    raf = window.requestAnimationFrame(loop);
  }

  function stop() {
    if (!raf) return;
    window.cancelAnimationFrame(raf);
    raf = 0;
  }

  resize();
  // 首屏先铺几颗，打开页面就能看到流星，而不是空等
  for (let i = 0; i < 6; i++) meteors.push(makeMeteor(true));
  draw();
  // 系统要求减少动态效果时只保留静态流星，不跑动画循环
  if (!reduce?.matches) start();

  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else if (!reduce?.matches) start();
  });
  reduce?.addEventListener?.('change', (event) => {
    if (event.matches) {
      stop();
    } else if (!document.hidden) {
      start();
    }
  });
})();
