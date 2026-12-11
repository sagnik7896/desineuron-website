/* Native scroll choreography for the architecture journey. */
const root = document.getElementById('ai-and-data');
const journey = root?.querySelector('.neon-journey');
const home = root?.closest('.chapter');
if (journey && home) mount();

function mount() {
  const stage = journey.querySelector('.neon-stage');
  const status = stage.querySelector('[role="status"]');
  const retry = stage.querySelector('.neon-retry');
  const play = journey.querySelector('.neon-play');
  const hud = journey.querySelector('.neon-hud');
  const acts = [...journey.querySelectorAll('[data-neon-act]')];
  const rail = [...journey.querySelectorAll('.neon-rail a')];
  const worlds = [...journey.querySelectorAll('[data-neon-world]')];
  const names = ['Genesis', 'Ontology Engine', 'Custom LLM', 'Provenance', 'Products', 'Synthesis'];
  const small = matchMedia('(max-width: 959px) and (min-height: 521px), (max-width: 699px)');
  const quiet = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const printing = matchMedia('print');
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  let canvas = stage.querySelector('canvas'), scene, vendor, createScene;
  let startup = false, failed = false, lost = false, near = !('IntersectionObserver' in window);
  let request = 0, attempts = 0, current = null, active = -1, lastPaint = 0;
  let drawnWidth, drawnHeight, lastQuiet, lastDpr;
  let elapsed = 0, paused = false, dirty = true, onStage = false;
  let pointerX = 0, pointerY = 0, x = 0, y = 0;
  const boost = [0, 0], focused = [false, false], hovered = [false, false];
  let bindings, bounds, target = 0;
  function layoutChanged() {
    dirty = true;
    wake();
  }

  journey.classList.add('neon-enhanced');

  const homeVisible = () => home.classList.contains('is-active-chapter') && !document.hidden && !printing.matches;
  function note(text, actionable = false) {
    journey.classList.remove('neon-live');
    play.hidden = true;
    status.hidden = !actionable;
    if (status.textContent !== text) status.textContent = text;
    retry.hidden = !actionable;
  }
  function drawFailed() {
    failed = true;
    note('3D requires working WebGL. The scene couldn’t start.', true);
  }
  function bindCanvas() {
    bindings?.abort();
    bindings = new AbortController();
    const options = { signal: bindings.signal };
    canvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      lost = true;
      cancel();
      note('3D connection lost. Waiting for WebGL to restore.', true);
    }, options);
    canvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      dirty = true;
      failed = false;
      note('Restoring the 3D scene…');
      wake();
    }, options);
  }
  bindCanvas();
  note('Loading the 3D scene…');

  async function start() {
    if (startup || scene || failed || lost) return;
    startup = true;
    const suffix = attempts ? `?retry=${attempts}` : '';
    try {
      await Promise.all([
        vendor || import(`./neon-three.r128.min.js${suffix}`).then(exports => (vendor = exports.default)),
        createScene || import(`./neon-scene.v3.js${suffix}`).then(exports => (createScene = exports.createNeonScene))
      ]);
      // Defer GPU allocation if navigation happened during the network request.
      if (!homeVisible() || !near) return;
      try {
        scene = createScene(vendor, canvas);
        dirty = true;
        wake();
      } catch {
        drawFailed();
      }
    } catch {
      failed = true;
      note('The 3D files couldn’t load. Try loading the scene again.', true);
    } finally {
      startup = false;
    }
  }

  function retryScene() {
    const hadFocus = document.activeElement === retry;
    cancel();
    bindings.abort();
    scene?.dispose();
    scene = null;
    createScene = null;
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    bindCanvas();
    failed = lost = false;
    attempts++;
    current = null;
    note('Loading the 3D scene…');
    if (hadFocus) {
      status.tabIndex = -1;
      status.focus({ preventScroll: true });
    }
    wake();
  }
  retry.addEventListener('click', retryScene);

  function cancel() {
    if (request) cancelAnimationFrame(request);
    request = 0;
    lastPaint = 0;
  }
  function wake() {
    if (!request && near && homeVisible()) request = requestAnimationFrame(tick);
  }

  function setActive(next) {
    if (active === next) return;
    active = next;
    stage.dataset.phaseLabel = `${String(active + 1).padStart(2, '0')} / ${names[active]}`;
    journey.dataset.active = String(active);
    rail.forEach((a, i) => {
      if (i === active) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
  }

  // The DOM is measured only when it moves. A fixed art column lets the
  // camera and copy share the same scroll position in both directions.
  function measure() {
    dirty = false;
    bounds = stage.getBoundingClientRect();
    const top = hud.getBoundingClientRect().bottom;
    const stacked = small.matches;
    const origin = stacked ? Math.max(top, bounds.bottom) : Math.max(top, bounds.top);
    const space = Math.min(innerHeight - origin, stacked ? innerHeight : bounds.height);
    onStage = bounds.bottom > top && bounds.top < innerHeight;
    target = 0;
    if (space <= 0) return;
    const midpoint = origin + space * (stacked ? .42 : .5);
    const blend = Math.max(1, space * .75);
    for (let i = 1; i < acts.length; i++) {
      const fraction = .5 + (midpoint - acts[i].getBoundingClientRect().top) / blend;
      if (fraction <= 0) break;
      target = i - 1 + Math.min(1, fraction);
      if (fraction < 1) break;
    }
    setActive(Math.round(target));
  }

  play.addEventListener('click', () => {
    paused = !paused;
    play.textContent = paused ? 'Play' : 'Pause';
    play.setAttribute('aria-label', paused ? 'Play animation' : 'Pause animation');
    wake();
  });

  function tick(now) {
    request = 0;
    if (!homeVisible()) return;
    if (dirty) measure();
    if (!bounds?.width || !bounds.height || lost || failed) return;
    if (!scene) { start(); return; }
    // Warm the first frame on approach. Stop all GPU work out of view.
    if (!onStage && current !== null) { lastPaint = 0; return; }
    const still = quiet.matches || paused;
    if (still && lastPaint === 0 && current === Math.round(target) &&
        bounds.width === drawnWidth && bounds.height === drawnHeight &&
        lastQuiet === quiet.matches && lastDpr === devicePixelRatio && journey.classList.contains('neon-live')) return;
    const dt = lastPaint ? clamp((now - lastPaint) / 1000, .001, .05) : 1/60;
    const previous = current ?? target;
    const distance = target - previous;
    const delta = distance * (1 - Math.exp(-dt / .064));
    // Keep single transitions readable, catch up promptly on multi-stop jumps.
    const step = dt * Math.max(3.6, Math.abs(distance) * 6);
    current = still ? Math.round(target) : Math.abs(distance) < .0005 ? target :
      previous + clamp(delta, -step, step);
    if (!still) elapsed += dt;
    const follow = still ? 1 : 1 - Math.exp(-dt * 10);
    x += (pointerX - x) * follow;
    y += (pointerY - y) * follow;
    for (let i = 0; i < worlds.length; i++) {
      const goal = active === 4 && (focused[i] || hovered[i]) ? 1 : 0;
      boost[i] += (goal - boost[i]) * follow;
    }
    try {
      scene.resize(Math.round(bounds.width), Math.round(bounds.height), devicePixelRatio || 1, small.matches);
      drawnWidth = bounds.width;
      drawnHeight = bounds.height;
      lastQuiet = quiet.matches;
      lastDpr = devicePixelRatio;
      const chapter = active;
      const ok = scene.draw({
        progress: current, time: elapsed, dt, quiet: quiet.matches, paused,
        velocity: still ? 0 : Math.min(1, Math.abs(current - previous) / (dt * 2.5)),
        scrollDir: still ? 0 : Math.sign(current - previous),
        x: still ? 0 : x, y: still ? 0 : y,
        vallabha: boost[0], agastya: boost[1]
      });
      if (!ok) {
        if (!lost) drawFailed();
        return;
      }
      if (!journey.classList.contains('neon-live')) {
        journey.classList.add('neon-live');
        retry.hidden = true;
        if (document.activeElement === status) {
          acts[chapter].querySelector('[tabindex="-1"]').focus({ preventScroll: true });
        }
      }
      if (play.hidden !== quiet.matches) play.hidden = quiet.matches;
    } catch {
      if (!lost) drawFailed();
      return;
    }
    lastPaint = still || !onStage ? 0 : now;
    if (lastPaint) wake();
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      near = entries[0].isIntersecting;
      dirty = true;
      if (!near) { cancel(); current = null; }
      else if (homeVisible()) {
        // Compile the first pose before it enters the viewport.
        start();
        wake();
      }
    }, { rootMargin: '420px 0px' }).observe(journey.querySelector('.neon-acts'));
  }
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(layoutChanged);
    [stage, hud, ...acts].forEach(element => resize.observe(element));
  }
  window.addEventListener('scroll', layoutChanged, { passive: true });
  window.addEventListener('resize', layoutChanged, { passive: true });
  window.addEventListener('hashchange', layoutChanged);
  const visibility = () => {
    if (!homeVisible()) {
      cancel();
      current = null;
      dirty = true;
      x = y = pointerX = pointerY = 0;
      hovered.fill(false);
      focused.fill(false);
      boost.fill(0);
    } else {
      layoutChanged();
    }
  };
  new MutationObserver(visibility).observe(home, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', visibility);
  [small, quiet, printing].forEach(query => query.addEventListener('change', visibility));
  journey.addEventListener('pointermove', event => {
    if (!scene || !onStage || paused || !fine.matches || quiet.matches || event.pointerType === 'touch') return;
    const rect = bounds;
    pointerX = clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1);
    pointerY = clamp(1 - (event.clientY - rect.top) / rect.height * 2, -1, 1);
    wake();
  }, { passive: true });
  journey.addEventListener('pointerleave', () => { pointerX = pointerY = 0; wake(); });
  worlds.forEach((link, i) => {
    link.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') { hovered[i] = true; wake(); } });
    link.addEventListener('pointerleave', () => { hovered[i] = false; wake(); });
    link.addEventListener('focus', () => { focused[i] = true; wake(); });
    link.addEventListener('blur', () => { focused[i] = false; wake(); });
  });

  // The homepage router retains native hashes/history. Give keyboard users a
  // sensible point of regard at the destination without initiating another scroll.
  journey.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const destination = document.getElementById(link.hash.slice(1));
    const heading = destination?.querySelector('h1, h2, h3');
    if (!heading) return;
    requestAnimationFrame(() => {
      wake();
      if (location.hash === link.hash && heading.getClientRects().length) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    });
  });
  wake();
}
