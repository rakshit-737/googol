/* Googol Documentation Site — Interactive Warp Starfield, Rarity Lab & UI */

(function () {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── Theme Toggle ───────────────────────────────────────────── */
  const html = document.documentElement;
  const themeBtn = document.getElementById("theme-toggle");
  const themeIcon = document.getElementById("theme-icon");

  function setTheme(theme) {
    html.setAttribute("data-theme", theme);
    if (themeIcon) themeIcon.textContent = theme === "dark" ? "☀" : "☾";
    try {
      localStorage.setItem("googol-docs-theme", theme);
    } catch (_) {}
  }

  try {
    const saved = localStorage.getItem("googol-docs-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  } catch (_) {}

  themeBtn?.addEventListener("click", () => {
    setTheme(html.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });

  /* ── 60fps Parallax Warp Starfield Canvas ───────────────────── */
  const canvas = document.getElementById("warp-canvas");
  const ctx = canvas?.getContext("2d");
  let stars = [];
  let warpBoost = 0;
  let warpColor = "#f59e0b";
  let shockwave = 0;
  let pointerX = 0;
  let pointerY = 0;

  function resize() {
    if (!canvas) return;
    canvas.width = window.innerWidth * Math.min(window.devicePixelRatio || 1, 2);
    canvas.height = window.innerHeight * Math.min(window.devicePixelRatio || 1, 2);
    if (ctx) {
      ctx.setTransform(
        Math.min(window.devicePixelRatio || 1, 2),
        0,
        0,
        Math.min(window.devicePixelRatio || 1, 2),
        0,
        0
      );
    }
  }

  function initStars() {
    stars = [];
    const count = Math.min(140, Math.floor((window.innerWidth * window.innerHeight) / 9000));
    for (let i = 0; i < count; i++) {
      stars.push({
        x: (Math.random() - 0.5) * 1600,
        y: (Math.random() - 0.5) * 1000,
        z: Math.random() * 900 + 100,
        pz: 900,
        size: Math.random() * 1.6 + 0.4,
      });
    }
  }

  function triggerWarp(intensity = 5, color = "#f59e0b") {
    warpBoost = Math.max(warpBoost, intensity);
    warpColor = color;
    shockwave = 1;
  }

  window.addEventListener("mousemove", (e) => {
    pointerX = (e.clientX / window.innerWidth - 0.5) * 28;
    pointerY = (e.clientY / window.innerHeight - 0.5) * 20;
  });

  window.addEventListener("resize", () => {
    resize();
    initStars();
  });

  resize();
  initStars();

  function render() {
    if (!ctx || !canvas) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const isLight = html.getAttribute("data-theme") === "light";

    ctx.clearRect(0, 0, w, h);

    if (reducedMotion) {
      ctx.fillStyle = isLight ? "rgba(15,23,42,0.16)" : "rgba(224,231,255,0.35)";
      for (let i = 0; i < stars.length; i += 2) {
        const s = stars[i];
        const sx = (s.x / s.z) * 420 + w / 2;
        const sy = (s.y / s.z) * 420 + h / 2;
        ctx.beginPath();
        ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    const speed = 1.6 + warpBoost * 16;
    warpBoost *= 0.94;
    if (warpBoost < 0.02) warpBoost = 0;

    const cx = w / 2 + pointerX;
    const cy = h / 2 + pointerY;

    for (const s of stars) {
      s.pz = s.z;
      s.z -= speed;
      if (s.z <= 2) {
        s.x = (Math.random() - 0.5) * 1600;
        s.y = (Math.random() - 0.5) * 1000;
        s.z = 980;
        s.pz = 980;
      }

      const sx = (s.x / s.z) * 520 + cx;
      const sy = (s.y / s.z) * 520 + cy;
      const px = (s.x / s.pz) * 520 + cx;
      const py = (s.y / s.pz) * 520 + cy;

      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
      const alpha = Math.max(0.12, Math.min(0.95, 1 - s.z / 980));

      if (warpBoost > 0.35) {
        ctx.strokeStyle = isLight ? "rgba(8,145,178,0.35)" : warpColor;
        ctx.globalAlpha = alpha * Math.min(1, warpBoost / 3.5);
        ctx.lineWidth = s.size * 1.4;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }

      ctx.globalAlpha = isLight ? alpha * 0.25 : alpha * 0.72;
      ctx.fillStyle = isLight ? "#0f172a" : "#e0e7ff";
      ctx.beginPath();
      ctx.arc(sx, sy, s.size * (0.6 + alpha * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }

    // Shockwave ring on warp trigger
    if (shockwave > 0.02) {
      ctx.globalAlpha = shockwave * 0.45;
      ctx.strokeStyle = warpColor;
      ctx.lineWidth = 2.5 * shockwave;
      const radius = (1 - shockwave) * Math.max(w, h) * 0.55 + 40;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, radius, 0, Math.PI * 2);
      ctx.stroke();
      shockwave *= 0.92;
    }

    ctx.globalAlpha = 1;
    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);

  // Tier cards trigger live warp preview
  document.querySelectorAll(".tier-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const intensity = Number(btn.getAttribute("data-warp") || "4");
      const color = btn.getAttribute("data-color") || "#f59e0b";
      triggerWarp(intensity, color);
    });
  });

  /* ── 3-Tier Engine Tabs ─────────────────────────────────────── */
  const ENGINE_DATA = {
    t1: {
      eyebrow: "Stage 1 · Instant Deterministic Match",
      title: "Canonicalizer, Aliases & Forgiving Fuzzy Recovery",
      desc: "Every guess runs through Unicode NFKC + diacritic folding, leading-article stripping (preserving titles like “The The”), conservative plural variants (protecting proper nouns like Mars and Platypus), 7,301 Wikidata aliases, and length-scaled Damerau-Levenshtein typo tolerance — with numeric tokens protected so “Apollo 11” never matches “Apollo 13”.",
      bullets: [
        "<strong>&lt;5ms latency</strong> inside indexed SQLite / Turso tables",
        "<strong>99.3% verified QIDs</strong> after full disambiguation hygiene audit",
        "Shows clear match note when a typo or alias is recovered",
      ],
      code: `"The Platipus"
  → normalizeInput()   → "platipus"
  → alias lookup       → miss
  → fuzzy (dist ≤ 1)   → "platypus" (Q15343)
  → result: ACCEPTED · Typo recovered ✓`,
    },
    t2: {
      eyebrow: "Stage 2 · Clock-Paused Live Lookup",
      title: "Structured Wikidata Claim Traversal & Discovery",
      desc: "When an obscure real answer isn't in the pre-seeded list, your countdown ring freezes immediately while Googol queries Wikidata REST (wbsearchentities + wbgetentities) and walks P31/P279/P171 ancestor claims up to 3 hops. Valid finds earn First Discovery (100 pts) and save permanently for future players!",
      bullets: [
        "<strong>Zero lag-stolen answers:</strong> client timer pauses automatically",
        "Uses <strong>REST batch APIs</strong> (works reliably even when SPARQL returns 403)",
        "Returns specific hints when a real entity misses a category rule",
      ],
      code: `"Goliath tigerfish"
  → Tier 1 local       → miss
  → Clock paused       → wbsearchentities("Goliath tigerfish")
  → P31/P279/P171 walk → matches Q152 (Fish) ✓
  → Saved to Atlas     → FIRST DISCOVERY · +100 pts!`,
    },
    t3: {
      eyebrow: "Stage 3 · Community Accuracy Loop",
      title: "Source-Backed Disputes & Retroactive Score Awards",
      desc: "If a genuine regional synonym or edge-case answer still misses automatic verification, players click “Challenge with Source” to attach an https:// Wikipedia, Wikidata, or official link. Admin approval inserts the answer permanently and recalculates the player's run total, best score, and unlocked probes retroactively.",
      bullets: [
        "Strict <strong>https://</strong> validation &amp; bearer-protected moderation API",
        "Atomic transaction updates submission, run total &amp; probe unlocks",
        "Optional Tier 3 grounded verifier adapter stubbed for future opt-in",
      ],
      code: `POST /api/disputes
  { rawInput: "Pakhala", sourceUrl: "https://en.wikipedia.org/wiki/Pakhala" }

PATCH /api/admin/disputes/dsp_...  (Bearer ADMIN_REVIEW_TOKEN)
  → Answer added permanently to Atlas
  → Player run updated retroactively (+100 pts!)`,
    },
  };

  document.querySelectorAll("[data-engine]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-engine]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const info = ENGINE_DATA[btn.getAttribute("data-engine")];
      if (!info) return;
      document.getElementById("engine-eyebrow").textContent = info.eyebrow;
      document.getElementById("engine-title").textContent = info.title;
      document.getElementById("engine-desc").textContent = info.desc;
      document.getElementById("engine-bullets").innerHTML = info.bullets
        .map((b) => `<li>${b}</li>`)
        .join("");
      document.getElementById("engine-code").textContent = info.code;
    });
  });

  /* ── Interactive Empirical Bayes Rarity Simulator ───────────── */
  const ALPHA = 40;
  const TIER_MAP = {
    echo: { label: "Echo", pts: 10, zone: "Low Orbit", color: "#60a5fa", warp: 1.3 },
    decoy: { label: "Decoy", pts: 20, zone: "Lunar Trap", color: "#f43f5e", warp: 1.9 },
    drifter: { label: "Drifter", pts: 35, zone: "Asteroid Belt", color: "#34d399", warp: 2.5 },
    comet: { label: "Comet", pts: 60, zone: "Kuiper Rim", color: "#a78bfa", warp: 3.8 },
    nebula: { label: "Nebula", pts: 85, zone: "Deep Space", color: "#fb923c", warp: 5.5 },
    googol: { label: "One in a Googol", pts: 100, zone: "Googol Horizon", color: "#f59e0b", warp: 9 },
  };

  const priorSlider = document.getElementById("sim-prior");
  const playsSlider = document.getElementById("sim-plays");
  const crowdSlider = document.getElementById("sim-crowd");
  const discCheck = document.getElementById("sim-discovery");

  let lastTier = TIER_MAP.echo;

  function fmtPct(f) {
    const pct = f * 100;
    if (pct < 0.01) return "<0.01%";
    if (pct < 1) return `${pct.toFixed(2)}%`;
    return `${pct.toFixed(1)}%`;
  }

  function updateSim() {
    if (!priorSlider || !playsSlider || !crowdSlider || !discCheck) return;
    const priorFreq = Number(priorSlider.value) / 100;
    const totalPlays = Number(playsSlider.value);
    const crowdCount = Math.min(Number(crowdSlider.value), Math.max(totalPlays, 0));
    if (Number(crowdSlider.value) > totalPlays) crowdSlider.value = String(totalPlays);

    document.getElementById("sim-prior-val").textContent = `${Number(priorSlider.value).toFixed(2)}%`;
    document.getElementById("sim-plays-val").textContent = String(totalPlays);
    document.getElementById("sim-crowd-val").textContent = String(crowdCount);

    const crowdShare = totalPlays > 0 ? crowdCount / totalPlays : 0;
    const effectiveFreq = (ALPHA * Math.max(0.0001, priorFreq) + crowdCount) / (ALPHA + totalPlays);

    const isFirstDiscovery = discCheck.checked && crowdCount === 0 && priorFreq < 0.004;
    const isDecoy =
      totalPlays >= 25 &&
      crowdShare >= 0.045 &&
      crowdShare >= Math.max(0.045, priorFreq * 3) &&
      effectiveFreq < 0.14;

    let tierId;
    let headline;
    let reason;

    if (isFirstDiscovery) {
      tierId = "googol";
      headline = "First Discovery! Verified Live";
      reason = "Never picked before + low baseline familiarity → permanently added to the Atlas for 100 pts.";
    } else if (isDecoy) {
      tierId = "decoy";
      headline = "Crowd Trap Detected!";
      reason = `Crowd spike: ${(crowdShare * 100).toFixed(1)}% picked this vs. ${(priorFreq * 100).toFixed(2)}% baseline.`;
    } else if (effectiveFreq >= 0.045) {
      tierId = "echo";
      headline = "Popular surface answer";
      reason = "High familiarity or crowd share keeps your probe in Low Orbit.";
    } else if (effectiveFreq >= 0.015) {
      tierId = "drifter";
      headline = "Solid uncommon pull";
      reason = "Clears the obvious household answers comfortably.";
    } else if (effectiveFreq >= 0.0045) {
      tierId = "comet";
      headline = "Rare outer-system cut";
      reason = "Well beyond mainstream recall — strong deep-space jump.";
    } else if (effectiveFreq >= 0.0012) {
      tierId = "nebula";
      headline = "True deep-space cut";
      reason = "Very low global familiarity and crowd pick rate.";
    } else {
      tierId = "googol";
      headline = "One in a Googol Gem!";
      reason = "Ultra-rare verified knowledge hitting the Googol Horizon.";
    }

    const t = TIER_MAP[tierId];
    lastTier = t;

    const badge = document.getElementById("sim-badge");
    badge.textContent = `${t.label} · +${t.pts} pts`;
    badge.style.background = t.color;

    const outputBox = document.getElementById("sim-output");
    outputBox.style.borderColor = `${t.color}88`;
    outputBox.style.boxShadow = `0 18px 46px -22px ${t.color}66`;

    document.getElementById("sim-zone").textContent = t.zone;
    document.getElementById("sim-headline").textContent = headline;
    document.getElementById("sim-reason").textContent = reason;
    document.getElementById("sim-eff").textContent = fmtPct(effectiveFreq);
    document.getElementById("sim-share").textContent = totalPlays > 0 ? fmtPct(crowdShare) : "0%";
    document.getElementById("sim-proj").textContent = `${t.pts * 7}/700`;

    const pctWidth = Math.max(4, t.pts);
    document.getElementById("sim-fill").style.width = `${pctWidth}%`;
    document.getElementById("sim-probe").style.left = `${pctWidth}%`;
  }

  const PRESETS = {
    france: { prior: 7.5, plays: 100, crowd: 10, disc: false },
    platypus: { prior: 1.4, plays: 120, crowd: 15, disc: false },
    okapi: { prior: 0.7, plays: 150, crowd: 1, disc: false },
    egusi: { prior: 0.25, plays: 150, crowd: 0, disc: false },
    discovery: { prior: 0.06, plays: 200, crowd: 0, disc: true },
  };

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const p = PRESETS[btn.getAttribute("data-preset")];
      if (!p) return;
      priorSlider.value = String(p.prior);
      playsSlider.value = String(p.plays);
      crowdSlider.value = String(p.crowd);
      discCheck.checked = p.disc;
      updateSim();
      triggerWarp(lastTier.warp, lastTier.color);
    });
  });

  [priorSlider, playsSlider, crowdSlider, discCheck].forEach((el) => {
    el?.addEventListener("input", updateSim);
    el?.addEventListener("change", updateSim);
  });

  document.getElementById("sim-warp-btn")?.addEventListener("click", () => {
    triggerWarp(lastTier.warp, lastTier.color);
  });

  updateSim();

  /* ── Screenshot Gallery Tabs ────────────────────────────────── */
  const SHOTS = {
    home: {
      src: "./assets/shot-home.png",
      alt: "Googol Launch Hub screenshot",
      caption:
        "Launch Hub with Daily #, Free Unlimited, Zen Practice (Untimed), Hardcore (20s), live streak stats, and cosmic tier legend.",
    },
    play: {
      src: "./assets/shot-play.png",
      alt: "Googol Play Arena screenshot showing category contract chips and inline dispute trigger",
      caption:
        "Focus-mode Play Arena featuring Category Contract Chips, SVG countdown timer ring, logarithmic progress bar, and 1-click source disputes.",
    },
    atlas: {
      src: "./assets/shot-atlas.png",
      alt: "The Atlas Explorer modal screenshot",
      caption:
        "The Atlas Explorer: clickable tier distribution histogram, “Test another answer” checker, sort by Popular/Rarest/Crowd/Tier/A–Z, and live Wikidata links.",
    },
    results: {
      src: "./assets/shot-results.png",
      alt: "Googol Flight Log recap screenshot",
      caption:
        "Flight Log Recap showing spoiler-free share card, retroactive dispute credit, Unassisted badge, and Echo vs Decoy vs Googol breakdowns.",
    },
  };

  document.querySelectorAll("[data-shot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-shot]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const info = SHOTS[btn.getAttribute("data-shot")];
      if (!info) return;
      const img = document.getElementById("gallery-img");
      img.src = info.src;
      img.alt = info.alt;
      document.getElementById("gallery-caption-text").textContent = info.caption;
    });
  });

  /* ── Copy Command Buttons ───────────────────────────────────── */
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = document.getElementById(btn.getAttribute("data-copy"));
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent || "");
        const prev = btn.textContent;
        btn.textContent = "Copied ✓";
        setTimeout(() => (btn.textContent = prev), 1600);
      } catch (_) {}
    });
  });

  /* ── Scroll Reveal Observer ─────────────────────────────────── */
  if (!reducedMotion && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
  } else {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("visible"));
  }
})();
