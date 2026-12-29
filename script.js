(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  // Keep the value instead of reading .matches every frame: Chromium skips the
  // change event if .matches is read just before it would fire.
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = { matches: motionQuery.matches, listeners: [] };
  motionQuery.addEventListener('change', e => {
    reduced.matches = e.matches;
    for (const fn of reduced.listeners) fn();
  });
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  // Lerp factor that feels the same at 60 Hz and 120 Hz
  const ease = (speed, dt) => 1 - Math.exp(-speed * dt);

  hero();
  scrollReveal();
  tiltCards();
  magneticButtons();
  playground();

  /* ------------------------------------------------------------------ */
  /* Hero: Developer Reveal                                              */
  /* ------------------------------------------------------------------ */
  function hero() {
    const el = document.querySelector('.hero');
    const stage = el.querySelector('.stage');
    const photo = el.querySelector('.photo');
    const img = photo.querySelector('img');
    const canvas = photo.querySelector('canvas');
    const outline = el.querySelector('.outline');
    const ring = el.querySelector('.ring');
    const glows = [...el.querySelectorAll('.glow')].map((node, i) => ({ node, x: 0, y: 0, speed: 9 - i * 2.8 }));
    const ctx = canvas.getContext('2d');
    if (!ctx) { ring.style.display = 'none'; return; }

    const code = document.createElement('canvas'); // the prebuilt "code version" of the photo
    let ready = false;
    let box = { x: 0, y: 0, w: 0, h: 0 };          // photo position inside the hero
    let size = { w: 0, h: 0 };
    let dpr = 1, radius = 90;

    const pos = { x: 0, y: 0 };
    const target = { x: 0, y: 0 };
    const shift = { x: 0, y: 0, tx: 0, ty: 0 };    // outline text parallax
    let mode = 'auto';                             // 'auto' (drifting) or 'follow' (mouse / finger)
    let drift = 4.2, resumeTimer = 0;
    let raf = 0, last = 0, onScreen = true;
    let dirty = null;                              // canvas area painted last frame

    function measure() {
      const h = el.getBoundingClientRect(), p = photo.getBoundingClientRect();
      box = { x: p.left - h.left, y: p.top - h.top, w: p.width, h: p.height };
      size = { w: h.width, h: h.height };
      radius = ring.offsetWidth / 2;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    }

    function driftTarget() {
      target.x = box.x + box.w * (0.52 + 0.27 * Math.sin(drift * 0.62));
      target.y = box.y + box.h * (0.41 - 0.25 * Math.cos(drift * 0.37));
    }

    function build() {
      measure();
      if (!box.w || !img.naturalWidth) return;
      canvas.width = Math.round(box.w * dpr);
      canvas.height = Math.round(box.h * dpr);
      dirty = null;
      try {
        renderCode(img, code, canvas.width, canvas.height, dpr);
        ready = true;
      } catch (e) {
        // Pixels can't be read (for example when opened from disk): keep the normal photo
        ready = false;
        ring.style.display = 'none';
        return;
      }
      if (reduced.matches) {
        pos.x = box.x + box.w * 0.62;
        pos.y = box.y + box.h * 0.22;
      } else if (mode === 'auto') {
        driftTarget();
        pos.x = target.x; pos.y = target.y;
      }
      paint();
      start();
    }

    function paint() {
      ring.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      if (!ready) return;
      if (dirty) ctx.clearRect(dirty[0], dirty[1], dirty[2], dirty[3]);
      dirty = null;

      const x = (pos.x - box.x) * dpr, y = (pos.y - box.y) * dpr, r = (radius - 1) * dpr;
      const x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r));
      const x1 = Math.min(canvas.width, Math.ceil(x + r)), y1 = Math.min(canvas.height, Math.ceil(y + r));
      const over = x1 > x0 && y1 > y0;
      ring.style.opacity = over ? 1 : 0.35;
      if (!over) return;

      const w = x1 - x0, h = y1 - y0;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(code, x0, y0, w, h, x0, y0, w, h);
      ctx.restore();
      dirty = [x0 - 2, y0 - 2, w + 4, h + 4];
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (mode === 'auto') { drift += dt; driftTarget(); }

      const k = ease(mode === 'auto' ? 3 : 11, dt);
      const dx = target.x - pos.x, dy = target.y - pos.y;
      pos.x += dx * k; pos.y += dy * k;
      let moving = mode === 'auto' || Math.abs(dx) + Math.abs(dy) > 0.2;

      if (mouse.matches) {
        for (const g of glows) {
          const gx = target.x - g.x, gy = target.y - g.y, gk = ease(g.speed, dt);
          g.x += gx * gk; g.y += gy * gk;
          g.node.style.transform = `translate3d(${g.x}px, ${g.y}px, 0)`;
          if (Math.abs(gx) + Math.abs(gy) > 0.5) moving = true;
        }
        const sk = ease(5, dt);
        shift.x += (shift.tx - shift.x) * sk; shift.y += (shift.ty - shift.y) * sk;
        outline.style.setProperty('--px', shift.x.toFixed(2) + 'px');
        outline.style.setProperty('--py', shift.y.toFixed(2) + 'px');
        if (Math.abs(shift.tx - shift.x) + Math.abs(shift.ty - shift.y) > 0.1) moving = true;
      }

      paint();
      if (moving) start();
    }

    function start() {
      if (raf || !ready || !onScreen || document.hidden || reduced.matches) return;
      if (performance.now() - last > 100) last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; }

    function follow(clientX, clientY) {
      const h = el.getBoundingClientRect();
      target.x = clientX - h.left;
      target.y = clientY - h.top;
      clearTimeout(resumeTimer);
      mode = 'follow';
      start();
    }
    function release(delay) {
      clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => { mode = 'auto'; start(); }, delay);
    }

    // Mouse
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || reduced.matches) return;
      if (glows[0].node.style.opacity !== '1') {
        const h = el.getBoundingClientRect();
        for (const g of glows) { g.x = e.clientX - h.left; g.y = e.clientY - h.top; g.node.style.opacity = '1'; }
      }
      follow(e.clientX, e.clientY);
      shift.tx = (0.5 - target.x / size.w) * 36;
      shift.ty = (0.5 - target.y / size.h) * 22;
    }, { passive: true });
    el.addEventListener('pointerleave', e => {
      if (e.pointerType !== 'mouse' || reduced.matches) return;
      for (const g of glows) g.node.style.opacity = '0';
      shift.tx = shift.ty = 0;
      release(700);
      start();
    });

    // Finger. Passive listeners, so the page still scrolls normally over the photo
    const onTouch = e => { if (!reduced.matches) follow(e.touches[0].clientX, e.touches[0].clientY); };
    stage.addEventListener('touchstart', onTouch, { passive: true });
    stage.addEventListener('touchmove', onTouch, { passive: true });
    for (const type of ['touchend', 'touchcancel']) stage.addEventListener(type, () => release(900), { passive: true });

    // Only run while the hero is visible
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      onScreen ? start() : stop();
    }).observe(el);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));

    let resizeTimer = 0, seenW = 0, seenH = 0;
    new ResizeObserver(() => {
      const w = photo.offsetWidth, h = photo.offsetHeight;
      measure();
      if (w === seenW && h === seenH) { paint(); return; }
      seenW = w; seenH = h;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(build, 150);
    }).observe(el);

    reduced.listeners.push(() => {
      stop();
      clearTimeout(resumeTimer);
      mode = 'auto';
      for (const g of glows) g.node.style.opacity = '0';
      outline.style.removeProperty('--px');
      outline.style.removeProperty('--py');
      build();
    });

    const first = () => { seenW = photo.offsetWidth; seenH = photo.offsetHeight; build(); };
    if (img.complete && img.naturalWidth) first();
    else img.addEventListener('load', first, { once: true });
  }

  // Draws the photo as code: alpha decides where characters go, light and
  // local contrast decide how bright each one is.
  function renderCode(img, out, W, H, dpr) {
    const snippets = [
      'app.MapPost("/orders", async (OrderDto dto, AppDb db) => { var order = Order.From(dto); db.Add(order); await db.SaveChangesAsync(); return Results.Ok(order.Id); });',
      'def forecast(prices, days=7): X = build_features(prices); model = lgb.LGBMRegressor(objective="quantile"); return model.fit(X, y).predict(X[-days:])',
      'const quiz = await withRetry(() => gemini.generate({ model, schema, pdf })); res.json({ notes: quiz.notes, questions: quiz.items });',
      'public async Task<bool> ReserveStock(int id, int qty) => await db.Items.Where(i => i.Id == id && i.Stock >= qty).ExecuteUpdateAsync(s => s.SetProperty(i => i.Stock, i => i.Stock - qty)) == 1;',
      'graph.add_edge("planner", "price_agent"); graph.add_edge("price_agent", "validator"); if not all(rule(price) for rule in RULES): raise ValueError(price)',
      'export function useOrders() { const [orders, setOrders] = useState([]); useEffect(() => socket.on("order", o => setOrders(p => [o, ...p])), []); return orders; }',
    ].join(' ');

    const font = 6 * dpr, cw = 3.4 * dpr, ch = 5.4 * dpr;
    const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch);

    // Sample at 2x2 per character, then average
    const sw = cols * 2, sh = rows * 2;
    const small = document.createElement('canvas');
    small.width = sw; small.height = sh;
    const s = small.getContext('2d', { willReadFrequently: true });
    s.imageSmoothingQuality = 'high';
    s.drawImage(img, 0, 0, sw * (W / (cols * cw)), sh * (H / (rows * ch)));
    const sample = s.getImageData(0, 0, sw, sh), px = sample.data;

    const n = cols * rows, lum = new Float32Array(n), alpha = new Float32Array(n);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let l = 0, a = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const o = ((r * 2 + j) * sw + c * 2 + i) * 4, pa = px[o + 3] / 255;
        l += (0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2]) / 255 * pa;
        a += pa;
      }
      lum[r * cols + c] = a ? l / a : 0;
      alpha[r * cols + c] = a / 4;
    }

    // Navy silhouette that hides the photo, grown by 1px so no edge peeks out
    out.width = W; out.height = H;
    const g = out.getContext('2d');
    for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) g.drawImage(img, ox * dpr, oy * dpr, W, H);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#0A1524';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';

    // Average light around each character, so local contrast (eyes, beard, shirt folds) can be boosted
    const R = 5, local = new Float32Array(n);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let sum = 0, cnt = 0;
      for (let j = Math.max(0, r - R); j <= Math.min(rows - 1, r + R); j++)
        for (let i = Math.max(0, c - R); i <= Math.min(cols - 1, c + R); i++) {
          const p = j * cols + i;
          if (alpha[p] >= 0.5) { sum += lum[p]; cnt++; }
        }
      local[r * cols + c] = cnt ? sum / cnt : 0;
    }
    const tone = (l, mean) => {
      const t = clamp((l - 0.08) / 0.72, 0, 1);
      return clamp(0.62 * t * t * (3 - 2 * t) + 1.7 * (l - mean) + 0.1, 0, 0.999);
    };

    // Dim teal shading under the characters keeps the face recognisable
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const o = (y * sw + x) * 4, q = (y >> 1) * cols + (x >> 1);
      const v = tone((0.3 * px[o] + 0.59 * px[o + 1] + 0.11 * px[o + 2]) / 255, local[q]);
      px[o] = 10 + 34 * v; px[o + 1] = 21 + 170 * v; px[o + 2] = 36 + 140 * v;
      px[o + 3] = px[o + 3] > 127 ? 190 : 0;
    }
    s.putImageData(sample, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.imageSmoothingQuality = 'high';
    g.drawImage(small, 0, 0, cols * cw, rows * ch);
    g.globalCompositeOperation = 'source-over';

    // Characters, grouped by brightness
    const colours = ['#0F3B40', '#14534F', '#1B716A', '#249185', '#35B5A6', '#5EEAD4', '#A5F8E9', '#E2FFFA'];
    const buckets = colours.map(() => []);
    let k = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const q = r * cols + c;
      if (alpha[q] < 0.5) continue;
      const char = snippets[k++ % snippets.length];
      if (char !== ' ') buckets[Math.floor(tone(lum[q], local[q]) * colours.length)].push(char, c * cw, r * ch);
    }

    g.textBaseline = 'top';
    g.font = `600 ${font}px ui-monospace, Menlo, Consolas, "Courier New", monospace`;
    buckets.forEach((b, i) => {
      g.fillStyle = colours[i];
      for (let j = 0; j < b.length; j += 3) g.fillText(b[j], b[j + 1], b[j + 2]);
    });
  }

  /* ------------------------------------------------------------------ */
  /* Smaller effects                                                     */
  /* ------------------------------------------------------------------ */
  function scrollReveal() {
    const io = new IntersectionObserver(entries => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    document.querySelectorAll('.reveal').forEach(n => io.observe(n));
  }

  function tiltCards() {
    const MAX = 6; // degrees
    document.querySelectorAll('.card').forEach(card => {
      const glare = document.createElement('span');
      glare.className = 'glare';
      glare.setAttribute('aria-hidden', 'true');
      card.append(glare);

      const now = { x: 0, y: 0 }, to = { x: 0, y: 0 };
      let raf = 0, last = 0, rect = null;

      const step = t => {
        const k = ease(10, Math.min((t - last) / 1000, 0.05));
        last = t;
        now.x += (to.x - now.x) * k; now.y += (to.y - now.y) * k;
        const settled = Math.abs(to.x - now.x) + Math.abs(to.y - now.y) < 0.01;
        if (settled && !to.x && !to.y) { card.style.transform = ''; now.x = now.y = 0; raf = 0; return; }
        card.style.transform = `perspective(900px) rotateX(${now.x.toFixed(3)}deg) rotateY(${now.y.toFixed(3)}deg)`;
        raf = settled ? 0 : requestAnimationFrame(step);
      };
      const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };

      card.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse' || reduced.matches) return;
        rect = card.parentElement.getBoundingClientRect(); // the wrapper never tilts, so this is stable
        const x = clamp((e.clientX - rect.left) / rect.width, 0, 1), y = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        to.x = (0.5 - y) * 2 * MAX; to.y = (x - 0.5) * 2 * MAX;
        glare.style.transform = `translate3d(${x * rect.width}px, ${y * rect.height}px, 0)`;
        glare.style.opacity = '1';
        run();
      }, { passive: true });
      card.addEventListener('pointerleave', () => { to.x = to.y = 0; glare.style.opacity = '0'; run(); });
    });
  }

  function magneticButtons() {
    document.querySelectorAll('.btn').forEach(btn => {
      let x = 0, y = 0;
      btn.addEventListener('pointermove', e => {
        if (e.pointerType !== 'mouse' || reduced.matches) return;
        const r = btn.getBoundingClientRect();
        x = clamp((e.clientX - (r.left + r.width / 2 - x)) * 0.18, -8, 8);
        y = clamp((e.clientY - (r.top + r.height / 2 - y)) * 0.25, -6, 6);
        btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }, { passive: true });
      btn.addEventListener('pointerleave', () => { x = y = 0; btn.style.transform = ''; });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Skills: Floating Tech Playground                                    */
  /* ------------------------------------------------------------------ */
  function playground() {
    const play = document.querySelector('.play');
    const chips = [...play.querySelectorAll('.chip')];
    const groups = [...play.querySelectorAll('.skillset__group')];
    play.querySelector('.chips').hidden = false;

    let filter = 'all';
    let live = null; // the running playground, or null while the static list is shown

    function applyFilter() {
      for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.cat === filter));
      const mark = (node, cat) => {
        node.classList.toggle('is-on', filter !== 'all' && cat === filter);
        node.classList.toggle('is-dim', filter !== 'all' && cat !== filter);
      };
      for (const g of groups) mark(g, g.dataset.cat);
      if (live) for (const b of live.bubbles) mark(b.skin, b.cat);
    }
    for (const c of chips) c.addEventListener('click', () => { filter = c.dataset.cat; applyFilter(); });

    function setMode() {
      if (reduced.matches && live) { live.destroy(); live = null; }
      if (!reduced.matches && !live) live = createArena(play, groups, () => filter);
      play.classList.toggle('is-live', !!live);
      applyFilter();
    }
    reduced.listeners.push(setMode);
    setMode();
  }

  function createArena(play, groups, getFilter) {
    const STEP = 1 / 90;             // fixed physics step: same behaviour on every screen
    const CRUISE = 16;               // drift speed, px/s
    const DAMPING = 0.9;             // how quickly a thrown bubble settles back to drifting
    const BOUNCE = 0.82, WALL = 0.7; // energy kept when hitting a bubble / a wall
    const REACH = 105;               // how far the pointer's push reaches, px
    const MAX_SPEED = 1500;

    const off = new AbortController();
    const on = (node, type, fn, opts) => node.addEventListener(type, fn, { passive: true, ...opts, signal: off.signal });

    const arena = document.createElement('div');
    arena.className = 'arena';
    arena.tabIndex = 0;
    arena.setAttribute('role', 'group');
    arena.setAttribute('aria-label', 'Floating skills. Use the arrow keys to go through them.');
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.setAttribute('aria-hidden', 'true');
    const status = document.createElement('div'); // announces the bubble picked with the keyboard
    status.className = 'sr';
    status.setAttribute('role', 'status');

    // Bubbles are built from the list in the HTML, so each skill is only written once
    const bubbles = [];
    for (const g of groups) {
      const label = g.querySelector('h3').textContent;
      for (const li of g.querySelectorAll('li')) {
        // The outer element only moves; the inner one carries the look. Restyling
        // something that moves every frame is much cheaper this way.
        const el = document.createElement('div'), skin = document.createElement('div');
        el.className = 'bubble';
        el.setAttribute('aria-hidden', 'true');
        skin.className = 'bubble__skin';
        el.append(skin);
        const img = li.querySelector('img'), name = li.textContent.trim();
        const text = li.dataset.short || (img ? '' : name);
        if (img) {
          const logo = img.cloneNode();
          logo.draggable = false;
          skin.append(logo);
        }
        if (text) {
          const span = document.createElement('span');
          span.textContent = text.replace(' ', '\n'); // one word per line
          skin.append(span);
          skin.classList.toggle('has-label', !!img);
        }
        const b = {
          el, skin, name, label, text, cat: g.dataset.cat, big: 'big' in li.dataset, logo: !!img,
          x: 0, y: 0, vx: 0, vy: 0, r: 0, m: 1, held: false,
          angle: Math.random() * Math.PI * 2, turn: Math.random() * 0.8 - 0.4,
        };
        el.bubble = b;
        bubbles.push(b);
        arena.append(el);
      }
    }
    arena.append(tip);
    play.append(arena, status);

    let W = 0, H = 0, raf = 0, last = 0, acc = 0, onScreen = false;
    const pointer = { x: 0, y: 0, speed: 0, t: 0, active: false, over: null };
    let hovered = null, picked = null, tapped = null; // by mouse, keyboard, finger
    let drag = null;                                  // the grabbed bubble and its offset from the pointer
    let shown = null, tipW = 0, tipH = 0, tapTimer = 0;

    /* ----- Layout ----- */
    const ruler = document.createElement('canvas').getContext('2d');

    function layout(force) {
      const w = arena.clientWidth;
      if (!w || (w === W && !force)) return;
      const base = clamp(w * 0.068, 20, 37), font = clamp(w * 0.031, 10.5, 13);
      ruler.font = `600 ${font}px Inter, sans-serif`;
      let area = 0;
      for (const b of bubbles) {
        b.r = b.big ? base * 1.26 : base;
        if (b.text) {
          const words = b.text.split(' ');
          const half = Math.max(...words.map(t => ruler.measureText(t).width)) / 2;
          b.r = b.logo ? base * 1.12 : Math.max(b.r, Math.hypot(half, words.length > 1 ? font * 1.1 : font * 0.5) + 5);
        }
        b.m = b.r * b.r;
        area += Math.PI * b.m;
        b.el.style.width = b.el.style.height = b.r * 2 + 'px';
        b.el.style.fontSize = font + 'px';
      }
      const h = Math.round(Math.max(area / (w * (w < 500 ? 0.44 : 0.36)), 340));
      if (W) {
        for (const b of bubbles) { b.x *= w / W; b.y *= h / H; }
      } else {
        // Shuffled grid, so the categories start mixed together
        const n = bubbles.length, cols = Math.max(1, Math.round(Math.sqrt(n * w / h))), rows = Math.ceil(n / cols);
        const slots = [...bubbles].sort(() => Math.random() - 0.5);
        slots.forEach((b, i) => {
          b.x = (i % cols + 0.5) * w / cols;
          b.y = (Math.floor(i / cols) + 0.5) * h / rows;
        });
      }
      W = w; H = h;
      arena.style.height = H + arena.offsetHeight - arena.clientHeight + 'px';
      for (let i = 0; i < 80; i++) { collide(); walls(); }
      for (const b of bubbles) b.vx = b.vy = 0;
      draw();
    }

    /* ----- Physics ----- */
    // Bubbles being held, hovered or read by keyboard don't get pushed around
    const fixed = b => b.held || b === hovered || b === picked;

    function collide() {
      for (let i = 0; i < bubbles.length; i++) {
        const a = bubbles[i];
        for (let j = i + 1; j < bubbles.length; j++) {
          const b = bubbles[j], min = a.r + b.r + 1;
          const dx = b.x - a.x, dy = b.y - a.y;
          if (dx > min || dx < -min || dy > min || dy < -min) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          const d = Math.sqrt(d2);
          const nx = d ? dx / d : 1, ny = d ? dy / d : 0;
          const ia = fixed(a) ? 0 : 1 / a.m, ib = fixed(b) ? 0 : 1 / b.m, sum = ia + ib;
          if (!sum) continue;
          const push = (min - d) / sum * 0.6;
          a.x -= nx * push * ia; a.y -= ny * push * ia;
          b.x += nx * push * ib; b.y += ny * push * ib;
          const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vn >= 0) continue;
          const hit = -(1 + BOUNCE) * vn / sum;
          a.vx -= nx * hit * ia; a.vy -= ny * hit * ia;
          b.vx += nx * hit * ib; b.vy += ny * hit * ib;
        }
      }
    }

    function walls() {
      for (const b of bubbles) {
        const x = clamp(b.x, b.r, W - b.r), y = clamp(b.y, b.r, H - b.r);
        if (x !== b.x) { if ((x - b.x) * b.vx < 0) b.vx *= -WALL; b.x = x; }
        if (y !== b.y) { if ((y - b.y) * b.vy < 0) b.vy *= -WALL; b.y = y; }
      }
    }

    function step(dt) {
      const settle = ease(DAMPING, dt);
      // A slow pointer only nudges, so a bubble can still be caught and hovered
      const force = pointer.active && !drag ? 160 + Math.min(pointer.speed, 1200) * 1.1 : 0;
      for (const b of bubbles) {
        if (b.held) {
          const k = ease(38, dt);
          const dx = (clamp(pointer.x + drag.dx, b.r, W - b.r) - b.x) * k, dy = (clamp(pointer.y + drag.dy, b.r, H - b.r) - b.y) * k;
          b.x += dx; b.y += dy;
          b.vx = dx / dt; b.vy = dy / dt; // kept on release: that's the throw
          continue;
        }
        if (fixed(b)) { b.vx = b.vy = 0; continue; }
        b.angle += b.turn * dt;
        b.vx += (Math.cos(b.angle) * CRUISE - b.vx) * settle;
        b.vy += (Math.sin(b.angle) * CRUISE - b.vy) * settle;
        if (force) {
          const dx = b.x - pointer.x, dy = b.y - pointer.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
          const f = 1 - (d - b.r) / REACH;
          if (d > b.r && f > 0) { // never push the bubble the pointer is on, or it couldn't be caught
            b.vx += dx / d * force * f * f * dt;
            b.vy += dy / d * force * f * f * dt;
          }
        }
        const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (v > MAX_SPEED) { b.vx *= MAX_SPEED / v; b.vy *= MAX_SPEED / v; }
        b.x += b.vx * dt; b.y += b.vy * dt;
      }
      collide();
      walls();
    }

    /* ----- Drawing ----- */
    function draw() {
      for (const b of bubbles) b.el.style.transform = `translate3d(${(b.x - b.r).toFixed(2)}px, ${(b.y - b.r).toFixed(2)}px, 0)`;

      const b = drag ? drag.b : hovered || picked || tapped;
      if (b !== shown) {
        if (shown) { shown.skin.classList.remove('is-hot'); shown.el.style.zIndex = ''; }
        shown = b;
        tip.classList.toggle('is-shown', !!b);
        if (b) {
          b.skin.classList.add('is-hot');
          b.el.style.zIndex = 1;
          const cat = document.createElement('span');
          cat.textContent = ' · ' + b.label;
          tip.replaceChildren(b.name, cat);
          tipW = tip.offsetWidth; tipH = tip.offsetHeight;
        }
      }
      if (b) {
        const x = clamp(b.x - tipW / 2, 6, Math.max(6, W - tipW - 6));
        const above = b.y - b.r - tipH - 9;
        tip.style.transform = `translate3d(${x.toFixed(1)}px, ${(above > 4 ? above : b.y + b.r + 9).toFixed(1)}px, 0)`;
      }
    }

    function frame(now) {
      raf = 0;
      acc += clamp((now - last) / 1000, 0, 0.05);
      last = now;
      if (performance.now() - pointer.t > 60) pointer.speed *= 0.85;
      // Only count as hovering once the pointer slows down: a fast sweep pushes bubbles instead
      const o = pointer.over;
      hovered = o && !drag && pointer.speed < 500 && Math.hypot(o.x - pointer.x, o.y - pointer.y) <= o.r + 2 ? o : null;
      for (; acc >= STEP; acc -= STEP) step(STEP);
      draw();
      start();
    }
    function start() {
      if (raf || !onScreen || document.hidden || off.signal.aborted) return;
      if (performance.now() - last > 100) last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() { cancelAnimationFrame(raf); raf = 0; }

    /* ----- Mouse ----- */
    const bubbleAt = e => { const n = e.target.closest('.bubble'); return n ? n.bubble : null; };

    function track(p) {
      const a = arena.getBoundingClientRect(), now = performance.now(), dt = now - pointer.t;
      const x = p.clientX - a.left - arena.clientLeft, y = p.clientY - a.top - arena.clientTop;
      if (dt > 100) pointer.speed = 0;
      else pointer.speed += (Math.hypot(x - pointer.x, y - pointer.y) / Math.max(dt, 4) * 1000 - pointer.speed) * 0.4;
      pointer.x = x; pointer.y = y; pointer.t = now;
    }
    function grab(b) {
      drag = { b, dx: b.x - pointer.x, dy: b.y - pointer.y };
      b.held = true;
      pointer.over = hovered = tapped = null;
      arena.classList.add('is-grabbing');
    }
    function drop() {
      if (!drag) return;
      drag.b.held = false;
      drag = null;
      arena.classList.remove('is-grabbing');
    }

    on(arena, 'pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      track(e);
      pointer.active = true;
      pointer.over = bubbleAt(e);
    });
    on(arena, 'pointerleave', e => {
      if (e.pointerType !== 'mouse') return;
      pointer.active = false;
      pointer.over = hovered = null;
    });
    on(arena, 'pointerdown', e => {
      const b = bubbleAt(e);
      if (e.pointerType !== 'mouse' || e.button !== 0 || !b) return;
      track(e);
      arena.setPointerCapture(e.pointerId);
      grab(b);
    });
    for (const type of ['pointerup', 'pointercancel']) on(arena, type, e => { if (e.pointerType === 'mouse') drop(); });

    /* ----- Finger ----- */
    // A vertical swipe always scrolls the page, even when it starts on a bubble.
    // Moving sideways, or resting on a bubble for a moment, picks it up instead.
    let touch = null;
    const endTouch = () => { drop(); touch = null; pointer.active = false; };

    on(arena, 'touchstart', e => {
      if (e.touches.length > 1) { endTouch(); return; }
      const p = e.touches[0], b = bubbleAt(e);
      track(p);
      pointer.speed = 0;
      pointer.active = !b;
      touch = { b, x: p.clientX, y: p.clientY, at: performance.now(), state: b ? 'waiting' : 'pushing' };
    });
    on(arena, 'touchmove', e => {
      if (!touch) return;
      const p = e.touches[0];
      track(p);
      if (touch.state === 'waiting') {
        const sideways = Math.abs(p.clientX - touch.x) > Math.abs(p.clientY - touch.y);
        const rested = performance.now() - touch.at > 280;
        if (e.cancelable && (sideways || rested)) { touch.state = 'dragging'; grab(touch.b); }
        else { touch.state = 'pushing'; pointer.active = true; }
      }
      if (touch.state === 'dragging' && e.cancelable) e.preventDefault();
    }, { passive: false });
    on(arena, 'touchend', () => {
      if (touch && touch.state === 'waiting') { // a tap: show the name for a moment
        tapped = touch.b;
        clearTimeout(tapTimer);
        tapTimer = setTimeout(() => { tapped = null; }, 2500);
      }
      endTouch();
    });
    on(arena, 'touchcancel', endTouch);

    /* ----- Keyboard: one tab stop, arrows move between bubbles ----- */
    const choices = () => { const f = getFilter(); return f === 'all' ? bubbles : bubbles.filter(b => b.cat === f); };
    function pick(b) {
      picked = b;
      status.textContent = b ? `${b.name}, ${b.label}` : '';
      draw();
    }
    on(arena, 'focus', () => { if (arena.matches(':focus-visible')) pick(choices()[0]); });
    on(arena, 'blur', () => pick(null));
    on(arena, 'keydown', e => {
      if (e.key === 'Escape') { pick(null); return; }
      const list = choices(), i = list.indexOf(picked);
      let to;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = i + 1;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = i < 0 ? list.length - 1 : i - 1;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = list.length - 1;
      else return;
      e.preventDefault();
      pick(list[(to + list.length) % list.length]);
    }, { passive: false });

    /* ----- Lifecycle ----- */
    layout();
    const seen = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) start(); else stop(); });
    seen.observe(arena);
    const resized = new ResizeObserver(() => layout());
    resized.observe(arena);
    on(document, 'visibilitychange', () => (document.hidden ? stop() : start()));
    document.fonts.ready.then(() => { if (!off.signal.aborted) layout(true); }); // text bubbles fit the real font

    return {
      bubbles,
      destroy() {
        off.abort();
        stop();
        seen.disconnect();
        resized.disconnect();
        clearTimeout(tapTimer);
        arena.remove();
        status.remove();
      },
    };
  }
})();
