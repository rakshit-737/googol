/* Googol Docs — Playable 3-Round Demo, Procedural Web Audio Synth, Paper Confetti,
   Empirical Bayes Rarity Lab, Screenshot Gallery & Lightbox (neobrutalism-theme edition) */

(function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── Procedural Web Audio SFX + Adaptive Synth Preview ──────── */
  let audioCtx = null;
  let sfxOn = false;
  let synthTimer = null;
  let activeSynth = null;

  const audioBtn = document.getElementById("audio-btn");
  const audioLabel = document.getElementById("audio-label");
  const audioBtnMobile = document.getElementById("audio-btn-mobile");
  const audioLabelMobile = document.getElementById("audio-label-mobile");

  function syncAudioButtons() {
    const text = sfxOn ? "SFX On" : "SFX Off";
    if (audioLabel) audioLabel.textContent = text;
    if (audioLabelMobile) audioLabelMobile.textContent = text;
    if (audioBtn) {
      audioBtn.classList.toggle("nav-sfx-active", sfxOn);
      audioBtn.setAttribute("aria-pressed", String(sfxOn));
    }
    if (audioBtnMobile) {
      audioBtnMobile.classList.toggle("nav-sfx-active", sfxOn);
      audioBtnMobile.setAttribute("aria-pressed", String(sfxOn));
    }
  }

  function ensureCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    return audioCtx;
  }

  function m2f(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function tone(freq, dur, type, vol, delay, slideTo, force) {
    if (!sfxOn && !force) return;
    const ctx = ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, now);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol || 0.16, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + dur + 0.04);
  }

  function playTierSound(tier, force) {
    if (tier === "echo") tone(392, 0.2, "sine", 0.16, 0, null, force);
    else if (tier === "decoy") {
      tone(520, 0.16, "triangle", 0.16, 0, 310, force);
      tone(300, 0.24, "sawtooth", 0.1, 0.12, 190, force);
    } else if (tier === "drifter") {
      tone(392, 0.18, "sine", 0.15, 0, null, force);
      tone(587.3, 0.24, "triangle", 0.15, 0.08, null, force);
    } else if (tier === "comet") {
      [523.2, 659.2, 784].forEach((f, i) => tone(f, 0.25, "triangle", 0.15, i * 0.07, null, force));
    } else if (tier === "nebula") {
      [440, 554.4, 659.2, 880].forEach((f, i) => tone(f, 0.3, "sine", 0.15, i * 0.07, null, force));
    } else if (tier === "googol") {
      tone(130.8, 0.55, "sine", 0.2, 0, 98, force);
      [523.2, 659.2, 784, 1046.5, 1318.5, 1568].forEach((f, i) =>
        tone(f, 0.42, "triangle", 0.15, i * 0.06, null, force)
      );
    } else {
      tone(220, 0.16, "sawtooth", 0.1, 0, 140, force);
    }
  }

  function toggleAudio() {
    sfxOn = !sfxOn;
    syncAudioButtons();
    if (sfxOn) tone(720, 0.08, "sine", 0.12, 0, 960, true);
  }
  audioBtn?.addEventListener("click", toggleAudio);
  audioBtnMobile?.addEventListener("click", toggleAudio);

  /* ── Tactile Paper Confetti Burst (respects reduced motion) ─── */
  const confettiLayer = document.getElementById("confetti-layer");
  const CONFETTI_VARS = [
    "var(--nb-fill-warning)",
    "var(--nb-fill-success)",
    "var(--nb-fill-info)",
    "var(--nb-fill-danger)",
    "var(--nb-accent)",
    "var(--nb-primary)",
  ];

  function burstConfetti(count, anchorEl) {
    if (reduced || !confettiLayer) return;
    const rect = anchorEl?.getBoundingClientRect();
    const ox = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const oy = rect ? rect.top + rect.height / 2 : window.innerHeight * 0.38;
    const n = count || 24;

    for (let i = 0; i < n; i++) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.left = `${ox}px`;
      piece.style.top = `${oy}px`;
      piece.style.background = CONFETTI_VARS[i % CONFETTI_VARS.length];
      confettiLayer.appendChild(piece);

      const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.4;
      const dist = 80 + Math.random() * 190;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist - 60 + Math.random() * 90;
      const rot = (Math.random() - 0.5) * 540;

      const anim = piece.animate(
        [
          { transform: "translate(-50%, -50%) rotate(0deg) scale(1)", opacity: 1 },
          { transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) rotate(${rot}deg) scale(0.75)`, opacity: 0 },
        ],
        { duration: 680 + Math.random() * 280, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "forwards" }
      );
      anim.onfinish = () => piece.remove();
    }
  }

  /* ── Synth Pad ──────────────────────────────────────────────── */
  function stopSynth() {
    if (synthTimer) { clearInterval(synthTimer); synthTimer = null; }
    activeSynth = null;
    document.querySelectorAll("[data-synth]").forEach((b) => b.classList.remove("playing"));
  }

  const CHORDS = [
    [48, 55, 59, 62],
    [45, 52, 55, 59],
    [41, 48, 52, 55],
    [43, 50, 55, 59],
  ];

  document.querySelectorAll("[data-synth]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-synth");
      if (mode === "googol") {
        playTierSound("googol", true);
        burstConfetti(32, btn);
        return;
      }
      if (activeSynth === mode) { stopSynth(); return; }
      stopSynth();
      activeSynth = mode;
      btn.classList.add("playing");
      let step = 0;
      const ms = mode === "urgent" ? 210 : mode === "play" ? 275 : 540;
      const tick = () => {
        const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
        if (step % 8 === 0) {
          chord.forEach((n) => tone(m2f(n), (ms * 8) / 1000, "triangle", 0.055, 0, null, true));
        }
        if (mode === "play" || mode === "urgent") {
          const arp = chord[step % chord.length] + 12;
          tone(m2f(arp), 0.22, mode === "urgent" ? "sawtooth" : "sine", 0.055, 0, null, true);
          if (step % 4 === 0 || (mode === "urgent" && step % 2 === 0)) {
            tone(110, 0.14, "sine", 0.15, 0, 44, true);
          }
        } else if (step % 2 === 0) {
          const sky = [72, 74, 76, 79, 81, 84];
          tone(m2f(sky[step % sky.length]), 0.9, "sine", 0.05, 0, null, true);
        }
        step++;
      };
      tick();
      synthTimer = setInterval(tick, ms);
    });
  });

  /* ── Tier Cards Sound Preview ───────────────────────────────── */
  document.querySelectorAll("[data-tier]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tier = btn.getAttribute("data-tier");
      playTierSound(tier, true);
      if (tier === "googol" || tier === "nebula") {
        burstConfetti(tier === "googol" ? 30 : 16, btn);
      }
    });
  });

  /* ── Playable 3-Round Mini-Game (Hero) ──────────────────────── */
  function norm(s) {
    return (s || "")
      .normalize("NFKC")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^(?:the|a|an)\s+/, "");
  }

  function lev(a, b) {
    const dp = Array.from({ length: a.length + 1 }, (_, i) =>
      Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
    );
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
    }
    return dp[a.length][b.length];
  }

  const TIER_CLASS = {
    echo: { box: "tier-info", badge: "nb-badge-info", pip: "pip-info", label: "ECHO" },
    decoy: { box: "tier-danger", badge: "nb-badge-danger", pip: "pip-danger", label: "DECOY" },
    drifter: { box: "tier-success", badge: "nb-badge-success", pip: "pip-success", label: "DRIFTER" },
    comet: { box: "tier-primary", badge: "nb-badge-info", pip: "pip-primary", label: "COMET" },
    nebula: { box: "tier-accent", badge: "nb-badge-warning", pip: "pip-accent", label: "NEBULA" },
    googol: { box: "tier-warning", badge: "nb-badge-success", pip: "pip-warning", label: "ONE IN A GOOGOL" },
  };

  const DEMO_ROUNDS = [
    {
      prompt: "Name a traditional dish from any world cuisine.",
      contract: "Global scope · Articles & typos auto-handled (try “pizza”, “shakshuka”, or “egusi”)",
      chips: ["Pizza", "Shakshuka", "Khachapuri", "Pesarattu", "Egusi"],
      answers: [
        { k: "pizza", label: "Pizza", qid: "Q177", tier: "echo", pts: 10, note: "Surface pick · 168 sitelinks" },
        { k: "sushi", label: "Sushi", qid: "Q46383", tier: "echo", pts: 10, note: "Surface pick · 133 sitelinks" },
        { k: "biryani", label: "Biryani", qid: "Q271555", tier: "drifter", pts: 35, note: "Solid global staple" },
        { k: "masala dosa", label: "Masala dosa", qid: "Q1071525", tier: "drifter", pts: 35, note: "Iconic South Indian classic!" },
        { k: "shakshuka", label: "Shakshuka", qid: "Q1413283", tier: "decoy", pts: 20, note: "Decoy trap — everyone tries it!" },
        { k: "bibimbap", label: "Bibimbap", qid: "Q183328", tier: "decoy", pts: 20, note: "Decoy trap — crowd spike" },
        { k: "khachapuri", label: "Khachapuri", qid: "Q1145689", tier: "comet", pts: 60, note: "Georgian cheese bread · rare cut" },
        { k: "pesarattu", label: "Pesarattu", qid: "Q7171342", tier: "nebula", pts: 85, note: "Andhra green-gram dosa deep cut!" },
        { k: "plov", label: "Plov", qid: "Q19184", tier: "drifter", pts: 35, note: "93 global sitelinks (anti-US fairness!)" },
        { k: "mofongo", label: "Mofongo", qid: "Q1518896", tier: "nebula", pts: 85, note: "Puerto Rican deep cut" },
        { k: "egusi", label: "Egusi", qid: "Q5348573", tier: "googol", pts: 100, note: "Verified gem · 11 sitelinks!" },
        { k: "ragi mudde", label: "Ragi mudde", qid: "Q7282962", tier: "googol", pts: 100, note: "Karnataka deep cut · verified gem!" },
        { k: "amok trey", label: "Amok trey", qid: "Q4747506", tier: "googol", pts: 100, note: "Cambodian deep cut · 11 sitelinks!" },
      ],
    },
    {
      prompt: "Name a wild mammal.",
      contract: "Global fauna · Try a typo like “the platipus” or pull “numbat”",
      chips: ["Lion", "the platipus", "Okapi", "Fossa", "Numbat"],
      answers: [
        { k: "lion", label: "Lion", qid: "Q140", tier: "echo", pts: 10, note: "Surface pick · 274 sitelinks" },
        { k: "tiger", label: "Tiger", qid: "Q19939", tier: "echo", pts: 10, note: "Surface pick · 237 sitelinks" },
        { k: "elephant", label: "Elephant", qid: "Q7378", tier: "echo", pts: 10, note: "Surface pick · 223 sitelinks" },
        { k: "platypus", label: "Platypus", qid: "Q15343", tier: "decoy", pts: 20, note: "Classic Decoy trap!" },
        { k: "capybara", label: "Capybara", qid: "Q131538", tier: "decoy", pts: 20, note: "Meme spike Decoy trap!" },
        { k: "narwhal", label: "Narwhal", qid: "Q161784", tier: "decoy", pts: 20, note: "Crowd spike Decoy trap!" },
        { k: "okapi", label: "Okapi", qid: "Q102212", tier: "comet", pts: 60, note: "Rare cut · forest giraffe" },
        { k: "pangolin", label: "Pangolin", qid: "Q25397", tier: "comet", pts: 60, note: "Rare cut · scaly mammal" },
        { k: "fossa", label: "Fossa", qid: "Q177526", tier: "nebula", pts: 85, note: "Malagasy deep cut!" },
        { k: "numbat", label: "Numbat", qid: "Q193446", tier: "googol", pts: 100, note: "Verified One in a Googol gem!" },
        { k: "bilby", label: "Bilby", qid: "Q623192", tier: "googol", pts: 100, note: "Australian deep cut!" },
      ],
    },
    {
      prompt: "Name a programming language.",
      contract: "Languages (not frameworks) · Try “python”, “rust”, “ocaml”, or “gleam”",
      chips: ["Python", "Rust", "Haskell", "OCaml", "Gleam"],
      answers: [
        { k: "python", label: "Python", qid: "Q28865", tier: "echo", pts: 10, note: "Surface pick · 164 sitelinks" },
        { k: "php", label: "PHP", qid: "Q59", tier: "echo", pts: 10, note: "Surface pick · 166 sitelinks" },
        { k: "javascript", label: "JavaScript", qid: "Q2005", tier: "echo", pts: 10, note: "Surface pick · 163 sitelinks" },
        { k: "rust", label: "Rust", qid: "Q575650", tier: "decoy", pts: 20, note: "Hacker-favorite Decoy trap!" },
        { k: "cobol", label: "COBOL", qid: "Q131140", tier: "decoy", pts: 20, note: "Everyone tries COBOL!" },
        { k: "haskell", label: "Haskell", qid: "Q34010", tier: "comet", pts: 60, note: "Rare functional cut" },
        { k: "ocaml", label: "OCaml", qid: "Q212587", tier: "nebula", pts: 85, note: "Deep cut · ML lineage" },
        { k: "gleam", label: "Gleam", qid: "Q124653780", tier: "googol", pts: 100, note: "BEAM gem · 0.04% rarity!" },
        { k: "rescript", label: "ReScript", qid: "Q109680982", tier: "googol", pts: 100, note: "Verified gem · 0.02% rarity!" },
      ],
    },
  ];

  let demoIdx = 0;
  let demoScore = 0;
  let demoLocked = false;

  const resBox = document.getElementById("demo-result");
  const demoInput = document.getElementById("demo-input");
  const demoSubmit = document.getElementById("demo-submit");
  const demoNext = document.getElementById("demo-next");

  function clearResultClasses() {
    resBox.className = "demo-result open";
  }

  function renderDemoRound() {
    const r = DEMO_ROUNDS[demoIdx];
    demoLocked = false;
    document.getElementById("demo-round-label").textContent = `ROUND ${demoIdx + 1} / 3`;
    document.getElementById("demo-prompt").textContent = r.prompt;
    document.getElementById("demo-contract").textContent = r.contract;
    demoInput.value = "";
    demoInput.disabled = false;
    demoSubmit.disabled = false;
    resBox.className = "demo-result";
    demoNext.style.display = "none";

    const chips = document.getElementById("demo-chips");
    chips.innerHTML = r.chips
      .map((c) => `<button type="button" class="chip-try" data-try="${c}">${c}</button>`)
      .join("");
    chips.querySelectorAll("[data-try]").forEach((b) => {
      b.addEventListener("click", () => {
        const val = b.getAttribute("data-try");
        demoInput.value = val;
        evaluateDemoGuess(val);
      });
    });
  }

  function evaluateDemoGuess(raw) {
    if (demoLocked) return;
    const r = DEMO_ROUNDS[demoIdx];
    const q = norm(raw);
    if (!q) return;

    let hit = r.answers.find((a) => a.k === q);
    let fuzzy = false;
    if (!hit && q.length >= 4) {
      const maxD = q.length <= 7 ? 1 : 2;
      hit = r.answers.find((a) => Math.abs(a.k.length - q.length) <= maxD && lev(q, a.k) <= maxD);
      if (hit) fuzzy = true;
    }

    const badge = document.getElementById("demo-badge");
    const ans = document.getElementById("demo-ans");
    const note = document.getElementById("demo-note");
    const pts = document.getElementById("demo-pts");

    clearResultClasses();

    if (!hit) {
      resBox.classList.add("tier-muted");
      badge.className = "nb-badge nb-badge-info";
      badge.textContent = "TIER 2 LIVE WIKIDATA";
      ans.textContent = `“${raw.trim()}”`;
      note.textContent = "In the full app, your clock freezes while Wikidata checks this live (100 pts if valid!).";
      pts.textContent = "→";
      playTierSound("miss", false);
      return;
    }

    const style = TIER_CLASS[hit.tier];
    demoLocked = true;
    demoScore += hit.pts;
    document.getElementById("demo-total").textContent = `${demoScore} pts`;
    const pip = document.getElementById(`pip-${demoIdx}`);
    pip.className = `demo-pip ${style.pip}`;
    demoInput.disabled = true;
    demoSubmit.disabled = true;

    resBox.classList.add(style.box);
    badge.className = `nb-badge ${style.badge}`;
    badge.textContent = `${style.label} · ${hit.qid}`;
    ans.textContent = `${hit.label}${fuzzy ? " (typo recovered!)" : ""}`;
    note.textContent = hit.note;
    pts.textContent = `+${hit.pts}`;

    demoNext.style.display = "inline-flex";
    demoNext.textContent = demoIdx < 2 ? "Next Round →" : `Replay (${demoScore}/300) ↻`;

    if (hit.pts >= 85) burstConfetti(hit.pts >= 100 ? 32 : 18, resBox);
    playTierSound(hit.tier, false);
  }

  document.getElementById("demo-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    evaluateDemoGuess(demoInput.value);
  });

  demoNext?.addEventListener("click", () => {
    if (demoIdx < 2) {
      demoIdx++;
    } else {
      demoIdx = 0;
      demoScore = 0;
      document.getElementById("demo-total").textContent = "0 pts";
      [0, 1, 2].forEach((i) => {
        document.getElementById(`pip-${i}`).className = "demo-pip";
      });
    }
    renderDemoRound();
  });

  renderDemoRound();

  /* ── Screenshot Gallery + Lightbox ──────────────────────────── */
  const SHOTS = {
    home: { src: "./assets/shot-home.png", alt: "Googol Launch Hub screenshot", url: "googol-omega.vercel.app/", cap: "Redesigned open-canvas Launch Hub with custom orbital GoogolMark, live test-ignition rocket deck, hairline telemetry strip (10,214 / 151), and interactive orbital spectrum bar." },
    light: { src: "./assets/shot-home-light.png", alt: "Googol Light Observatory theme screenshot", url: "googol-omega.vercel.app/ (light)", cap: "Solar Observatory light theme with high-contrast amber-to-cobalt headline, crisp solid tier pills, and bright atmospheric sky." },
    launch: { src: "./assets/shot-launch-active.png", alt: "Googol whole-page rocket launch surge screenshot", url: "googol-omega.vercel.app/play/…", cap: "Whole-website rocket ascent mid-surge: page recoil, vertical plasma speed-lines, roaring rocket, left altitude HUD, and right rarity sweep gauge." },
    play: { src: "./assets/shot-play.png", alt: "Googol Play Arena screenshot", url: "googol-omega.vercel.app/play/…", cap: "Focus-mode Play Arena with persistent vertical AltitudeRail, Category Contract hairline, SVG countdown ring, Rules modal button, and inline source dispute chip." },
    rules: { src: "./assets/shot-rules-modal.png", alt: "Googol Rules and Scoring Math modal screenshot", url: "googol-omega.vercel.app/play/… (rules)", cap: "Timer-pausing Rules & Scoring Math guide detailing forgiving qualifier matching, all 6 tiers, Empirical Bayes math, and source disputes." },
    packs: { src: "./assets/shot-packs.png", alt: "Googol 17 Free Packs explorer screenshot", url: "googol-omega.vercel.app/packs", cap: "All 17 free packs (151 prompts · 10,215 answers) with Global/Regional filter tabs, search, sample prompts, and the Featured India Mega-Pack." },
    atlas: { src: "./assets/shot-atlas.png", alt: "Googol Atlas Explorer screenshot", url: "googol-omega.vercel.app/atlas", cap: "The Atlas Explorer: clickable tier histogram, “Test another answer” live checker, sorting, search, and Wikidata QID links." },
    results: { src: "./assets/shot-results.png", alt: "Googol Flight Log recap screenshot", url: "googol-omega.vercel.app/results/…", cap: "Flight Log Recap with viewport-locked AltitudeRail, Replay Launch Flight, spoiler-free share card, and Indian deep gems (Morsing, Deodar, Mahua)." },
    lobby: { src: "./assets/shot-v2-lobby.png", alt: "Googol Supernova Room lobby screenshot", url: "googol-omega.vercel.app/rooms/QN3ECV", cap: "Supernova Room pre-launch lobby with shareable 6-char code, Collision −50% badge, live Ready pills, and floating emoji reactions." },
    reveal: { src: "./assets/shot-v2-room-reveal.png", alt: "Googol Supernova Room reveal screenshot", url: "googol-omega.vercel.app/rooms/QN3ECV", cap: "Synchronized Round Reveal firing real-time warp feedback beside the dual-rocket Race Leaderboard." },
    auth: { src: "./assets/shot-v2-auth.png", alt: "Googol authentication page screenshot", url: "googol-omega.vercel.app/auth", cap: "Email + Password account creation secured with scrypt, live strength meter, and automatic guest progress merge." },
    leaderboard: { src: "./assets/shot-v2-leaderboard.png", alt: "Googol global leaderboard screenshot", url: "googol-omega.vercel.app/leaderboard", cap: "Privacy-safe Daily Leaderboard with instrument-surface table, Unassisted Only filter, verified badges, and zero exposed emails." },
  };

  const shotImg = document.getElementById("shot-img");
  document.querySelectorAll("#shot-tabs [data-shot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#shot-tabs [data-shot]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const info = SHOTS[btn.getAttribute("data-shot")];
      if (!info) return;
      shotImg.src = info.src;
      shotImg.alt = info.alt;
      document.getElementById("shot-url").textContent = info.url;
      document.getElementById("shot-caption").textContent = info.cap;
    });
  });

  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  shotImg?.addEventListener("click", () => {
    lightboxImg.src = shotImg.src;
    lightboxImg.alt = shotImg.alt;
    lightbox.classList.add("open");
  });
  lightbox?.addEventListener("click", () => {
    lightbox.classList.remove("open");
    lightboxImg.removeAttribute("src");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightbox?.classList.contains("open")) {
      lightbox.classList.remove("open");
      lightboxImg.removeAttribute("src");
    }
  });

  /* ── Empirical Bayes Rarity Lab + SVG Curve ─────────────────── */
  const ALPHA = 40;
  const TIERS = {
    echo: { label: "ECHO · +10", badge: "nb-badge-info", pts: 10 },
    decoy: { label: "DECOY · +20", badge: "nb-badge-danger", pts: 20 },
    drifter: { label: "DRIFTER · +35", badge: "nb-badge-success", pts: 35 },
    comet: { label: "COMET · +60", badge: "nb-badge-info", pts: 60 },
    nebula: { label: "NEBULA · +85", badge: "nb-badge-warning", pts: 85 },
    googol: { label: "ONE IN A GOOGOL · +100", badge: "nb-badge-warning", pts: 100 },
  };
  let labKey = "echo";

  const priorEl = document.getElementById("lab-prior");
  const playsEl = document.getElementById("lab-plays");
  const crowdEl = document.getElementById("lab-crowd");
  const discEl = document.getElementById("lab-disc");

  function drawCurve(priorFreq, crowdShare, totalPlays, effNow) {
    const x0 = 38, x1 = 444, y0 = 126, y1 = 12;
    const maxY = Math.max(0.05, Math.min(0.45, Math.max(priorFreq, crowdShare, effNow) * 1.3));
    const toX = (n) => x0 + (n / 500) * (x1 - x0);
    const toY = (f) => y0 - Math.min(1, f / maxY) * (y0 - y1);
    document.getElementById("eb-ymax").textContent = `${Math.round(maxY * 100)}%`;
    document.getElementById("eb-grid").innerHTML = [0.25, 0.5, 0.75]
      .map((r) => `<line x1="${x0}" y1="${y0 - r * (y0 - y1)}" x2="${x1}" y2="${y0 - r * (y0 - y1)}" stroke="currentColor" opacity="0.16" stroke-width="1"/>`)
      .join("");
    const pl = document.getElementById("eb-prior-line");
    pl.setAttribute("x1", x0); pl.setAttribute("x2", x1); pl.setAttribute("y1", toY(priorFreq)); pl.setAttribute("y2", toY(priorFreq));
    const cl = document.getElementById("eb-crowd-line");
    cl.setAttribute("x1", x0); cl.setAttribute("x2", x1); cl.setAttribute("y1", toY(crowdShare)); cl.setAttribute("y2", toY(crowdShare));
    const pts = [];
    for (let n = 0; n <= 500; n += 10) {
      const e = (ALPHA * Math.max(0.0001, priorFreq) + crowdShare * n) / (ALPHA + n);
      pts.push(`${n === 0 ? "M" : "L"}${toX(n).toFixed(1)},${toY(e).toFixed(1)}`);
    }
    document.getElementById("eb-curve").setAttribute("d", pts.join(" "));
    const dot = document.getElementById("eb-dot");
    dot.setAttribute("cx", toX(totalPlays).toFixed(1));
    dot.setAttribute("cy", toY(effNow).toFixed(1));
  }

  function updateLab() {
    const priorFreq = Number(priorEl.value) / 100;
    const totalPlays = Number(playsEl.value);
    let crowdCount = Number(crowdEl.value);
    if (crowdCount > totalPlays) { crowdCount = totalPlays; crowdEl.value = String(totalPlays); }
    document.getElementById("lab-prior-v").textContent = `${Number(priorEl.value).toFixed(2)}%`;
    document.getElementById("lab-plays-v").textContent = String(totalPlays);
    document.getElementById("lab-crowd-v").textContent = String(crowdCount);

    const share = totalPlays > 0 ? crowdCount / totalPlays : 0;
    const eff = (ALPHA * Math.max(0.0001, priorFreq) + crowdCount) / (ALPHA + totalPlays);
    const isDisc = discEl.checked && crowdCount === 0 && priorFreq < 0.004;
    const isDecoy = totalPlays >= 25 && share >= 0.045 && share >= Math.max(0.045, priorFreq * 3) && eff < 0.14;

    let id = "googol";
    let reason = "Ultra-rare verified gem — full 100 points.";
    if (isDisc) { id = "googol"; reason = "First Discovery! Verified live on Wikidata with 0 prior crowd picks."; }
    else if (isDecoy) { id = "decoy"; reason = `Crowd spike: ${(share * 100).toFixed(1)}% picked vs. ${(priorFreq * 100).toFixed(2)}% baseline.`; }
    else if (eff >= 0.045) { id = "echo"; reason = "Common top-of-mind answer with high familiarity or crowd share."; }
    else if (eff >= 0.015) { id = "drifter"; reason = "Clears obvious surface guesses comfortably."; }
    else if (eff >= 0.0045) { id = "comet"; reason = "Rare pull well outside mainstream recall."; }
    else if (eff >= 0.0012) { id = "nebula"; reason = "Deep cut with very low global recognition."; }

    labKey = id;
    const t = TIERS[id];
    const badge = document.getElementById("lab-badge");
    badge.className = `nb-badge ${t.badge}`;
    badge.textContent = t.label;
    document.getElementById("lab-eff").textContent = eff * 100 < 0.01 ? "<0.01%" : `${(eff * 100).toFixed(eff * 100 < 1 ? 2 : 1)}%`;
    document.getElementById("lab-reason").textContent = reason;
    drawCurve(priorFreq, totalPlays > 0 ? share : priorFreq, totalPlays, eff);
  }

  const PRESETS = {
    france: { p: 7.5, n: 100, c: 10, d: false },
    platypus: { p: 1.4, n: 120, c: 15, d: false },
    okapi: { p: 0.7, n: 150, c: 1, d: false },
    egusi: { p: 0.25, n: 150, c: 0, d: false },
    discovery: { p: 0.06, n: 200, c: 0, d: true },
  };
  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-preset]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const pr = PRESETS[btn.getAttribute("data-preset")];
      priorEl.value = pr.p; playsEl.value = pr.n; crowdEl.value = pr.c; discEl.checked = pr.d;
      updateLab();
    });
  });
  [priorEl, playsEl, crowdEl, discEl].forEach((el) => {
    el?.addEventListener("input", updateLab);
    el?.addEventListener("change", updateLab);
  });
  document.getElementById("lab-sound")?.addEventListener("click", (e) => {
    playTierSound(labKey, true);
    burstConfetti(labKey === "googol" ? 32 : 16, e.currentTarget);
  });
  updateLab();

  /* ── Active Nav Highlight on Anchor Click ───────────────────── */
  document.querySelectorAll(".nb-nav-link[href^='#']").forEach((link) => {
    link.addEventListener("click", () => {
      const target = link.getAttribute("href");
      document.querySelectorAll(".nb-nav-link[href^='#']").forEach((l) => {
        if (l.getAttribute("href") === target) l.setAttribute("aria-current", "page");
        else l.removeAttribute("aria-current");
      });
      const details = link.closest("details");
      if (details) details.open = false;
    });
  });

  /* ── Copy Buttons ───────────────────────────────────────────── */
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const el = document.getElementById(btn.getAttribute("data-copy"));
      if (!el) return;
      try {
        await navigator.clipboard.writeText(el.textContent || "");
        const prev = btn.textContent;
        btn.textContent = "Copied ✓";
        setTimeout(() => (btn.textContent = prev), 1500);
      } catch (_) {}
    });
  });
})();
