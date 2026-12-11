/* Native scroll choreography for the architecture journey. */
const root = document.getElementById('ai-and-data');
const journey = root?.querySelector('.neon-journey');
const home = root?.closest('.chapter');
if (journey && home) mount();

function mount() {
  const stage = journey.querySelector('.neon-stage');
  const status = stage.querySelector('[role="status"]');
  const retry = stage.querySelector('.neon-retry');
  const phase = journey.querySelector('[data-neon-phase]');
  const acts = [...journey.querySelectorAll('[data-neon-act]')];
  const rail = [...journey.querySelectorAll('.neon-rail a')];
  const genesisHead = acts[0].querySelector('.neon-genesis-head');
  const genesisFoot = acts[0].querySelector('.neon-genesis-foot');
  const widePanels = [4, 5].map(index => acts[index].querySelector('.neon-panel'));
  const worlds = [...journey.querySelectorAll('[data-neon-world]')];
  const names = ['Genesis', 'Ontology Engine', 'Custom LLM', 'Provenance', 'Products', 'Synthesis'];
  const small = matchMedia('(max-width: 959px)');
  const quiet = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const printing = matchMedia('print');
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const poses = [0, 1.44, 2.42, 3.36, 4.44, 5.64];
  function scenePosition(progress) {
    const index = Math.min(poses.length - 2, Math.floor(progress));
    return poses[index] + (poses[index + 1] - poses[index]) * (progress - index);
  }
  let canvas = stage.querySelector('canvas'), scene, vendor, createScene;
  let startup = false, failed = false, lost = false, near = !('IntersectionObserver' in window);
  let request = 0, attempts = 0, current = null, active = -1, lastPaint = 0;
  let phaseStart = 0, motionEnd = 0, elapsed = 0;
  let pointerX = 0, pointerY = 0, boost = [0, 0], focused = [false, false], hovered = [false, false];
  let bindings, framing;

  function measureFraming(height) {
    const heads = [0.54, 0.50, 0.50, 0.50, 0.25, 0.25];
    const spans = [0.42, 0.84, 0.84, 0.84, 0.45, 0.45];
    if (!small.matches) {
      const inset = Math.min(32, height * 0.05);
      const genesisTop = acts[0].getBoundingClientRect().top;
      const upper = genesisHead.getBoundingClientRect().bottom - genesisTop + inset;
      const lower = genesisFoot.getBoundingClientRect().top - genesisTop - inset;
      reserve(0, upper, lower);
      widePanels.forEach((panel, index) => {
        const act = index + 4;
        reserve(act, inset, panel.getBoundingClientRect().top - acts[act].getBoundingClientRect().top - inset);
      });
    }
    return { heads, spans };

    function reserve(index, top, bottom) {
      const center = clamp((top + bottom) / (2 * height), 0.08, 0.92);
      heads[index] = center;
      spans[index] = clamp((bottom - top) / height, 0.08, 0.84);
    }
  }

  function layoutChanged() {
    framing = null;
    wake();
  }

  journey.classList.add('neon-enhanced');

  const homeVisible = () => home.classList.contains('is-active-chapter') && !document.hidden && !printing.matches;
  const mast = () => parseFloat(getComputedStyle(root).getPropertyValue('--mast-h')) || 0;
  function note(text, actionable = false) {
    journey.classList.remove('neon-live');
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
        createScene || import(`./neon-scene.v2.js${suffix}`).then(exports => (createScene = exports.createNeonScene))
      ]);
      // Defer GPU allocation if navigation happened during the network request.
      if (!homeVisible() || !near) return;
      try {
        scene = createScene(vendor, canvas);
        phaseStart = 0;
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
    phase.textContent = names[active];
    stage.dataset.phaseLabel = `${String(active).padStart(2, '0')} / ${names[active]}`;
    journey.dataset.active = String(active);
    rail.forEach((a, i) => {
      if (i === active) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
  }

  function scrollProgress(rect, mastBottom) {
    // Each chapter holds its pose, with a short reversible morph around the boundary.
    const origin = small.matches ? Math.max(mastBottom, rect.bottom) : Math.max(mastBottom, rect.top);
    const advance = small.matches ? clamp((innerHeight - origin) * 0.29, 33, 105) : rect.height * 0.49;
    const probe = origin + advance;
    const end = Math.max(24, Math.min(advance * 0.80, innerHeight * (small.matches ? 0.13 : 0.24)));
    let p = 0;
    for (let i = 1; i < acts.length; i++) {
      const distance = probe - acts[i].getBoundingClientRect().top;
      if (distance < -end) break;
      p = i - 1 + clamp((distance + end) / (end * 2), 0, 1);
    }
    return p;
  }

  function tick(now) {
    request = 0;
    if (!homeVisible()) return;
    const rect = stage.getBoundingClientRect();
    const mastBottom = mast();
    if (rect.width < 1 || rect.height < 1 || rect.bottom <= mastBottom + 1 || rect.top >= innerHeight) {
      lastPaint = 0;
      return;
    }

    const target = scrollProgress(rect, mastBottom);
    const chapter = Math.round(target);
    if (active !== chapter || !phaseStart) {
      phaseStart = now;
      motionEnd = now + (chapter === 0 ? 3600 : 1350);
    }
    setActive(chapter);
    if (!scene) {
      start();
      return;
    }
    if (lost || failed) return;
    const dt = lastPaint ? Math.min(now - lastPaint, 75) : 33;
    const minimumFrameTime = scene.quality === 'eco' || (small.matches && scene.quality !== 'full') ? 31 : 15;
    if (!quiet.matches && lastPaint && dt < minimumFrameTime) {
      wake();
      return;
    }
    lastPaint = now;
    const previous = current ?? target;
    if (quiet.matches) {
      current = chapter;
    } else {
      current = previous + (target - previous) * (1 - Math.exp(-dt / 85));
      if (Math.abs(target - current) < 0.005) current = target;
      elapsed += dt / 1000;
    }
    const worldTargets = worlds.map((_, i) => chapter === 4 && (focused[i] || hovered[i]) ? 1 : 0);
    boost = boost.map((value, i) => {
      const goal = worldTargets[i];
      return quiet.matches || Math.abs(goal - value) < 0.015 ? goal : value + (goal - value) * 0.22;
    });
    try {
      framing ??= measureFraming(rect.height);
      scene.resize(Math.round(rect.width), Math.round(rect.height), devicePixelRatio || 1, small.matches);
      const ok = scene.draw({
        act: scenePosition(current),
        framing,
        time: elapsed,
        dt: dt / 1000,
        entry: (now - phaseStart) / 1000,
        velocity: quiet.matches ? 0 : Math.min(1.5, Math.abs(current - previous) * 280 / dt),
        scrollDir: quiet.matches ? 0 : Math.sign(current - previous),
        x: quiet.matches ? 0 : pointerX,
        y: quiet.matches ? 0 : pointerY,
        vallabha: boost[0],
        agastya: boost[1],
        quiet: quiet.matches
      });
      if (!ok) {
        if (!lost) drawFailed();
        return;
      }
    } catch {
      if (!lost) drawFailed();
      return;
    }
    journey.classList.add('neon-live');
    retry.hidden = true;
    if (document.activeElement === status) {
      acts[chapter].querySelector('[tabindex="-1"]').focus({ preventScroll: true });
    }
    if (!quiet.matches && (now < motionEnd || current !== target || boost.some((v, i) => v !== worldTargets[i]))) {
      wake();
    } else {
      lastPaint = 0;
    }
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      near = entries[0].isIntersecting;
      if (!near) cancel();
      else if (homeVisible()) {
        // Fetch near the stage; the first paint waits for actual intersection.
        start();
        wake();
      }
    }, { rootMargin: '220px 0px' }).observe(journey.querySelector('.neon-acts'));
  }
  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(layoutChanged);
    [stage, genesisHead, genesisFoot, ...widePanels, ...acts].forEach(element => resize.observe(element));
  }
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', layoutChanged, { passive: true });
  window.addEventListener('hashchange', wake);
  const visibility = () => {
    if (!homeVisible()) {
      cancel();
      current = null;
      framing = null;
      phaseStart = 0;
      pointerX = pointerY = 0;
      hovered = [false, false];
      focused = [false, false];
      boost = [0, 0];
    } else {
      wake();
    }
  };
  new MutationObserver(visibility).observe(home, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', visibility);
  [small, quiet, printing].forEach(query => query.addEventListener('change', visibility));
  journey.addEventListener('pointermove', event => {
    if (!scene || !fine.matches || quiet.matches || event.pointerType === 'touch') return;
    const rect = stage.getBoundingClientRect();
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
