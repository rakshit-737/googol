/* Googol Field Manual — Interactive Sample Slip, Empirical Bayes Curve & Lightbox */

(function () {
  /* ── Theme Toggle (Paper / Carbon) ──────────────────────────── */
  const html = document.documentElement;
  const themeBtn = document.getElementById("theme-toggle");
  const themeLabel = document.getElementById("theme-label");

  function applyTheme(next) {
    html.setAttribute("data-theme", next);
    if (themeLabel) themeLabel.textContent = next === "paper" ? "Carbon" : "Paper";
    try {
      localStorage.setItem("googol-almanac-theme", next);
    } catch (_) {}
  }

  try {
    const saved = localStorage.getItem("googol-almanac-theme");
    if (saved === "paper" || saved === "carbon") applyTheme(saved);
  } catch (_) {}

  themeBtn?.addEventListener("click", () => {
    applyTheme(html.getAttribute("data-theme") === "paper" ? "carbon" : "paper");
  });

  /* ── Hero Interactive Sample Prompt Slip ────────────────────── */
  const SAMPLES = {
    pizza: {
      stamp: "ECHO · LOW ORBIT",
      pts: "+10",
      color: "var(--cobalt)",
      text: "First dish everyone names. 168 Wikimedia language editions — solidly mainstream.",
    },
    shakshuka: {
      stamp: "DECOY · LUNAR TRAP",
      pts: "+20",
      color: "var(--vermilion)",
      text: "Feels clever, so tons of players rush straight to it. Flagged transparently instead of mocked.",
    },
    khachapuri: {
      stamp: "COMET · KUIPER RIM",
      pts: "+60",
      color: "var(--plum)",
      text: "Beloved Georgian cheese bread well outside surface recall. Strong orbital push.",
    },
    egusi: {
      stamp: "ONE IN A GOOGOL",
      pts: "+100",
      color: "var(--ochre)",
      text: "Classic West African melon-seed soup with 11 sitelinks — genuine verified deep cut.",
    },
  };

  document.querySelectorAll("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-sample]").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      const info = SAMPLES[btn.getAttribute("data-sample")];
      if (!info) return;
      const stamp = document.getElementById("slip-stamp");
      const pts = document.getElementById("slip-pts");
      const verdict = document.getElementById("slip-verdict");
      stamp.textContent = info.stamp;
      stamp.style.color = info.color;
      pts.textContent = info.pts;
      pts.style.color = info.color;
      verdict.textContent = info.text;
    });
  });

  /* ── Empirical Bayes Calculator + Real SVG Convergence Curve ── */
  const ALPHA = 40;
  const TIERS = {
    echo: { label: "ECHO · LOW ORBIT", pts: 10, color: "var(--cobalt)" },
    decoy: { label: "DECOY · LUNAR TRAP", pts: 20, color: "var(--vermilion)" },
    drifter: { label: "DRIFTER · ASTEROID BELT", pts: 35, color: "var(--forest)" },
    comet: { label: "COMET · KUIPER RIM", pts: 60, color: "var(--plum)" },
    nebula: { label: "NEBULA · DEEP SPACE", pts: 85, color: "var(--burnt)" },
    googol: { label: "ONE IN A GOOGOL", pts: 100, color: "var(--ochre)" },
  };

  const priorEl = document.getElementById("sim-prior");
  const playsEl = document.getElementById("sim-plays");
  const crowdEl = document.getElementById("sim-crowd");
  const discEl = document.getElementById("sim-discovery");

  function fmtPct(f) {
    const pct = f * 100;
    if (pct < 0.01) return "<0.01%";
    if (pct < 1) return `${pct.toFixed(2)}%`;
    return `${pct.toFixed(1)}%`;
  }

  function drawCurve(priorFreq, crowdShare, totalPlays, currentEff) {
    const x0 = 38;
    const x1 = 444;
    const y0 = 126; // 0%
    const y1 = 12; // maxY
    const maxY = Math.max(0.05, Math.min(0.45, Math.max(priorFreq, crowdShare, currentEff) * 1.28));

    const toX = (n) => x0 + (n / 500) * (x1 - x0);
    const toY = (f) => y0 - Math.min(1, f / maxY) * (y0 - y1);

    document.getElementById("eb-ymax").textContent = `${Math.round(maxY * 100)}%`;

    // Horizontal grid lines
    const grid = document.getElementById("eb-grid");
    grid.innerHTML = [0.25, 0.5, 0.75]
      .map((r) => {
        const y = y0 - r * (y0 - y1);
        return `<line x1="${x0}" y1="${y}" x2="${x1}" y2="${y}" stroke="var(--rule)" stroke-width="0.8"/>`;
      })
      .join("");

    // Prior & Crowd asymptote guides
    const pLine = document.getElementById("eb-prior-line");
    pLine.setAttribute("x1", x0);
    pLine.setAttribute("x2", x1);
    pLine.setAttribute("y1", toY(priorFreq));
    pLine.setAttribute("y2", toY(priorFreq));

    const cLine = document.getElementById("eb-crowd-line");
    cLine.setAttribute("x1", x0);
    cLine.setAttribute("x2", x1);
    cLine.setAttribute("y1", toY(crowdShare));
    cLine.setAttribute("y2", toY(crowdShare));

    // Curve: effectiveFreq holding crowdShare constant from 0 -> 500 plays
    const pts = [];
    for (let n = 0; n <= 500; n += 10) {
      const eff = (ALPHA * Math.max(0.0001, priorFreq) + crowdShare * n) / (ALPHA + n);
      pts.push(`${n === 0 ? "M" : "L"}${toX(n).toFixed(1)},${toY(eff).toFixed(1)}`);
    }
    document.getElementById("eb-curve").setAttribute("d", pts.join(" "));

    const dot = document.getElementById("eb-dot");
    dot.setAttribute("cx", toX(totalPlays).toFixed(1));
    dot.setAttribute("cy", toY(currentEff).toFixed(1));
  }

  function updateSim() {
    if (!priorEl || !playsEl || !crowdEl || !discEl) return;
    const priorFreq = Number(priorEl.value) / 100;
    const totalPlays = Number(playsEl.value);
    let crowdCount = Number(crowdEl.value);
    if (crowdCount > totalPlays) {
      crowdCount = totalPlays;
      crowdEl.value = String(totalPlays);
    }

    document.getElementById("sim-prior-val").textContent = `${Number(priorEl.value).toFixed(2)}%`;
    document.getElementById("sim-plays-val").textContent = String(totalPlays);
    document.getElementById("sim-crowd-val").textContent = String(crowdCount);

    const crowdShare = totalPlays > 0 ? crowdCount / totalPlays : 0;
    const effectiveFreq = (ALPHA * Math.max(0.0001, priorFreq) + crowdCount) / (ALPHA + totalPlays);

    const isFirstDiscovery = discEl.checked && crowdCount === 0 && priorFreq < 0.004;
    const isDecoy =
      totalPlays >= 25 &&
      crowdShare >= 0.045 &&
      crowdShare >= Math.max(0.045, priorFreq * 3) &&
      effectiveFreq < 0.14;

    let id = "googol";
    let reason = "Ultra-rare verified entry — full 100 points.";
    if (isFirstDiscovery) {
      id = "googol";
      reason = "Verified live on Wikidata with zero prior crowd picks. Added permanently to the Atlas.";
    } else if (isDecoy) {
      id = "decoy";
      reason = `Crowd spike: ${(crowdShare * 100).toFixed(1)}% picked it vs. ${(priorFreq * 100).toFixed(2)}% baseline.`;
    } else if (effectiveFreq >= 0.045) {
      id = "echo";
      reason = "Common top-of-mind answer with high baseline familiarity or crowd share.";
    } else if (effectiveFreq >= 0.015) {
      id = "drifter";
      reason = "Clears the obvious surface picks comfortably.";
    } else if (effectiveFreq >= 0.0045) {
      id = "comet";
      reason = "Rare recall well past mainstream guesses.";
    } else if (effectiveFreq >= 0.0012) {
      id = "nebula";
      reason = "Deep-cut knowledge with very low global recognition.";
    }

    const t = TIERS[id];
    const stamp = document.getElementById("sim-stamp");
    const pts = document.getElementById("sim-pts");
    stamp.textContent = t.label;
    stamp.style.color = t.color;
    pts.textContent = `+${t.pts}`;
    pts.style.color = t.color;
    document.getElementById("sim-reason").textContent = reason;
    document.getElementById("sim-eff").textContent = fmtPct(effectiveFreq);
    document.getElementById("sim-share").textContent = totalPlays > 0 ? fmtPct(crowdShare) : "0%";
    document.getElementById("sim-proj").textContent = `${t.pts * 7}/700`;

    drawCurve(priorFreq, totalPlays > 0 ? crowdShare : priorFreq, totalPlays, effectiveFreq);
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
      priorEl.value = String(p.prior);
      playsEl.value = String(p.plays);
      crowdEl.value = String(p.crowd);
      discEl.checked = p.disc;
      updateSim();
    });
  });

  [priorEl, playsEl, crowdEl, discEl].forEach((el) => {
    el?.addEventListener("input", updateSim);
    el?.addEventListener("change", updateSim);
  });

  updateSim();

  /* ── Screenshot Lightbox (keyboard accessible) ──────────────── */
  const PLATES = [
    { src: "./assets/shot-home.png", cap: "FIG. 01 — Launch Hub (Daily, Free Unlimited, Zen Practice, Hardcore 20s)." },
    { src: "./assets/shot-play.png", cap: "FIG. 02 — Play Arena with Category Contract Chips and inline Challenge with Source." },
    { src: "./assets/shot-atlas.png", cap: "FIG. 03 — The Atlas Explorer with tier histogram, search, sort, and live Wikidata QID links." },
    { src: "./assets/shot-results.png", cap: "FIG. 04 — Flight Log recap with retroactive dispute awards and spoiler-free share card." },
  ];

  let activeIdx = 0;
  const lb = document.getElementById("lightbox");
  const lbImg = document.getElementById("lb-img");
  const lbCap = document.getElementById("lb-cap");

  function openPlate(idx) {
    activeIdx = (idx + PLATES.length) % PLATES.length;
    lbImg.src = PLATES[activeIdx].src;
    lbImg.alt = PLATES[activeIdx].cap;
    lbCap.textContent = PLATES[activeIdx].cap;
    lb.classList.add("open");
  }

  function closePlate() {
    lb.classList.remove("open");
  }

  document.querySelectorAll(".plate").forEach((el) => {
    el.addEventListener("click", () => openPlate(Number(el.getAttribute("data-idx") || "0")));
  });

  document.getElementById("lb-prev")?.addEventListener("click", () => openPlate(activeIdx - 1));
  document.getElementById("lb-next")?.addEventListener("click", () => openPlate(activeIdx + 1));
  document.getElementById("lb-close")?.addEventListener("click", closePlate);
  lb?.addEventListener("click", (e) => {
    if (e.target === lb) closePlate();
  });
  window.addEventListener("keydown", (e) => {
    if (!lb?.classList.contains("open")) return;
    if (e.key === "Escape") closePlate();
    if (e.key === "ArrowLeft") openPlate(activeIdx - 1);
    if (e.key === "ArrowRight") openPlate(activeIdx + 1);
  });

  /* ── Copy Command ───────────────────────────────────────────── */
  document.getElementById("copy-setup")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const pre = document.getElementById("setup-cmd");
    if (!pre) return;
    try {
      await navigator.clipboard.writeText(pre.textContent || "");
      btn.textContent = "Copied";
      setTimeout(() => (btn.textContent = "Copy"), 1500);
    } catch (_) {}
  });
})();
