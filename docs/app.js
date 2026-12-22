/* Googol v2 Documentation Site — Warp Canvas, Playable Mini-Game, Web Audio Synth, Rarity Lab & Lightbox */

(function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const html = document.documentElement;

  /* ── Theme Toggle ───────────────────────────────────────────── */
  const themeBtn = document.getElementById("theme-btn");
  const themeIcon = document.getElementById("theme-icon");

  function setTheme(next) {
    html.setAttribute("data-theme", next);
    if (themeIcon) themeIcon.textContent = next === "dark" ? "☀" : "☾";
    try { localStorage.setItem("googol-pages-theme", next); } catch (_) {}
  }
  try {
    const saved = localStorage.getItem("googol-pages-theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
  } catch (_) {}
  themeBtn?.addEventListener("click", () => {
    setTheme(html.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });

  /* ── Procedural Web Audio SFX + Synth Preview Pad ───────────── */
  let audioCtx = null;
  let sfxOn = false;
  let synthTimer = null;
  let activeSynth = null;
  const audioLabel = document.getElementById("audio-label");
  const audioBtn = document.getElementById("audio-btn");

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
    g.gain.linearRampToValueAtTime(vol || 0.18, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + dur + 0.04);
  }

  function playTierSound(tier, force) {
    if (tier === "echo") tone(392, 0.2, "sine", 0.18, 0, null, force);
    else if (tier === "decoy") {
      tone(520, 0.16, "triangle", 0.18, 0, 310, force);
      tone(300, 0.24, "sawtooth", 0.1, 0.12, 190, force);
    } else if (tier === "drifter") {
      tone(392, 0.18, "sine", 0.16, 0, null, force);
      tone(587.3, 0.26, "triangle", 0.16, 0.08, null, force);
    } else if (tier === "comet") {
      [523.2, 659.2, 784].forEach((f, i) => tone(f, 0.26, "triangle", 0.16, i * 0.07, null, force));
    } else if (tier === "nebula") {
      [440, 554.4, 659.2, 880].forEach((f, i) => tone(f, 0.32, "sine", 0.16, i * 0.07, null, force));
    } else if (tier === "googol") {
      tone(130.8, 0.6, "sine", 0.22, 0, 98, force);
      [523.2, 659.2, 784, 1046.5, 1318.5, 1568].forEach((f, i) =>
        tone(f, 0.44, "triangle", 0.16, i * 0.06, null, force)
      );
    } else {
      tone(220, 0.16, "sawtooth", 0.1, 0, 140, force);
    }
  }

  audioBtn?.addEventListener("click", () => {
    sfxOn = !sfxOn;
    if (audioLabel) audioLabel.textContent = sfxOn ? "SFX On" : "SFX Off";
    audioBtn.classList.toggle("active", sfxOn);
    if (sfxOn) tone(720, 0.08, "sine", 0.12, 0, 960, true);
  });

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
        triggerWarp(9.5, "#f5b731");
        triggerBurst("#f5b731", 56);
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
          chord.forEach((n) => tone(m2f(n), (ms * 8) / 1000, "triangle", 0.06, 0, null, true));
        }
        if (mode === "play" || mode === "urgent") {
          const arp = chord[step % chord.length] + 12;
          tone(m2f(arp), 0.22, mode === "urgent" ? "sawtooth" : "sine", 0.06, 0, null, true);
          if (step % 4 === 0 || (mode === "urgent" && step % 2 === 0)) {
            tone(110, 0.14, "sine", 0.16, 0, 44, true);
          }
        } else if (step % 2 === 0) {
          const sky = [72, 74, 76, 79, 81, 84];
          tone(m2f(sky[step % sky.length]), 0.9, "sine", 0.055, 0, null, true);
        }
        step++;
      };
      tick();
      synthTimer = setInterval(tick, ms);
    });
  });

  /* ── 60fps Warp Starfield + Particle Emitter ────────────────── */
  const canvas = document.getElementById("warp-canvas");
  const ctx = canvas?.getContext("2d");
  let stars = [];
  let particles = [];
  let warpBoost = 0;
  let warpColor = "#f5b731";
  let shockwave = 0;
  let px = 0, py = 0;

  function resize() {
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function seedStars() {
    const count = Math.min(130, Math.floor((window.innerWidth * window.innerHeight) / 9500));
    stars = Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * 1600,
      y: (Math.random() - 0.5) * 1000,
      z: Math.random() * 900 + 100,
      pz: 900,
      size: Math.random() * 1.5 + 0.4,
    }));
  }
  function triggerWarp(intensity, color) {
    warpBoost = Math.max(warpBoost, intensity || 5);
    warpColor = color || "#f5b731";
    shockwave = 1;
  }
  function triggerBurst(color, count) {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.42;
    for (let i = 0; i < (count || 32); i++) {
      const a = (Math.PI * 2 * i) / (count || 32) + (Math.random() - 0.5) * 0.3;
      const sp = 2.4 + Math.random() * 6.5;
      particles.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1, color: color || "#f5b731", size: 2 + Math.random() * 3.5 });
    }
  }

  window.addEventListener("mousemove", (e) => {
    px = (e.clientX / window.innerWidth - 0.5) * 26;
    py = (e.clientY / window.innerHeight - 0.5) * 18;
  });
  window.addEventListener("resize", () => { resize(); seedStars(); });
  resize();
  seedStars();

  function frame() {
    if (!ctx || !canvas) return;
    const w = window.innerWidth, h = window.innerHeight;
    const isLight = html.getAttribute("data-theme") === "light";
    ctx.clearRect(0, 0, w, h);

    if (reduced) {
      ctx.fillStyle = isLight ? "rgba(15,23,42,0.12)" : "rgba(224,231,255,0.28)";
      stars.forEach((s, i) => {
        if (i % 2) return;
        ctx.beginPath();
        ctx.arc((s.x / s.z) * 420 + w / 2, (s.y / s.z) * 420 + h / 2, s.size, 0, Math.PI * 2);
        ctx.fill();
      });
      return;
    }

    const speed = 1.3 + warpBoost * 18;
    warpBoost = warpBoost * 0.935 < 0.02 ? 0 : warpBoost * 0.935;
    const cx = w / 2 + px, cy = h / 2 + py;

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
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;
      const a = Math.max(0.1, Math.min(0.92, 1 - s.z / 980));
      if (warpBoost > 0.35) {
        ctx.strokeStyle = isLight ? "rgba(2,132,199,0.35)" : warpColor;
        ctx.globalAlpha = a * Math.min(1, warpBoost / 3.2);
        ctx.lineWidth = s.size * 1.45;
        ctx.beginPath();
        ctx.moveTo((s.x / s.pz) * 520 + cx, (s.y / s.pz) * 520 + cy);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }
      ctx.globalAlpha = isLight ? a * 0.2 : a * 0.65;
      ctx.fillStyle = isLight ? "#0f172a" : "#e0e7ff";
      ctx.beginPath();
      ctx.arc(sx, sy, s.size * (0.6 + a * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }

    if (shockwave > 0.02) {
      ctx.globalAlpha = shockwave * 0.42;
      ctx.strokeStyle = warpColor;
      ctx.lineWidth = 2.5 * shockwave;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, (1 - shockwave) * Math.max(w, h) * 0.5 + 36, 0, Math.PI * 2);
      ctx.stroke();
      shockwave *= 0.91;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx; p.y += p.vy; p.vy += 0.14; p.vx *= 0.975; p.life -= 0.02;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ── Tier Warp Buttons ──────────────────────────────────────── */
  document.querySelectorAll("[data-tier]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tier = btn.getAttribute("data-tier");
      const warp = Number(btn.getAttribute("data-warp") || "4");
      const color = btn.getAttribute("data-color") || "#f5b731";
      triggerWarp(warp, color);
      if (warp >= 4) triggerBurst(color, warp >= 9 ? 54 : 26);
      playTierSound(tier, false);
    });
  });

  /* ── PLAYABLE 3-ROUND MINI-GAME (Hero) ──────────────────────── */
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

  const DEMO_ROUNDS = [
    {
      prompt: "Name a traditional dish from any world cuisine.",
      contract: "Global scope · Articles & typos auto-handled (try “pizza”, “shakshuka”, or “egusi”)",
      chips: ["Pizza", "Shakshuka", "Khachapuri", "Egusi", "Biryani"],
      answers: [
        { k: "pizza", label: "Pizza", qid: "Q177", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 168 sitelinks" },
        { k: "sushi", label: "Sushi", qid: "Q46383", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 133 sitelinks" },
        { k: "biryani", label: "Biryani", qid: "Q271555", tier: "drifter", pts: 35, color: "#34d399", note: "Solid global staple" },
        { k: "shakshuka", label: "Shakshuka", qid: "Q1413283", tier: "decoy", pts: 20, color: "#f43f5e", note: "Decoy trap — everyone tries it!" },
        { k: "bibimbap", label: "Bibimbap", qid: "Q183328", tier: "decoy", pts: 20, color: "#f43f5e", note: "Decoy trap — crowd spike" },
        { k: "khachapuri", label: "Khachapuri", qid: "Q1145689", tier: "comet", pts: 60, color: "#a78bfa", note: "Georgian cheese bread · rare cut" },
        { k: "plov", label: "Plov", qid: "Q19184", tier: "drifter", pts: 35, color: "#34d399", note: "93 global sitelinks (anti-US fairness!)" },
        { k: "mofongo", label: "Mofongo", qid: "Q1518896", tier: "nebula", pts: 85, color: "#fb923c", note: "Puerto Rican deep cut" },
        { k: "egusi", label: "Egusi", qid: "Q5348573", tier: "googol", pts: 100, color: "#f5b731", note: "Verified gem · 11 sitelinks!" },
        { k: "amok trey", label: "Amok trey", qid: "Q4747506", tier: "googol", pts: 100, color: "#f5b731", note: "Cambodian deep cut · 11 sitelinks!" },
      ],
    },
    {
      prompt: "Name a wild mammal.",
      contract: "Global fauna · Try a typo like “the platipus” or pull “numbat”",
      chips: ["Lion", "the platipus", "Okapi", "Fossa", "Numbat"],
      answers: [
        { k: "lion", label: "Lion", qid: "Q140", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 274 sitelinks" },
        { k: "tiger", label: "Tiger", qid: "Q19939", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 237 sitelinks" },
        { k: "elephant", label: "Elephant", qid: "Q7378", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 223 sitelinks" },
        { k: "platypus", label: "Platypus", qid: "Q15343", tier: "decoy", pts: 20, color: "#f43f5e", note: "Classic Decoy trap!" },
        { k: "capybara", label: "Capybara", qid: "Q131538", tier: "decoy", pts: 20, color: "#f43f5e", note: "Meme spike Decoy trap!" },
        { k: "narwhal", label: "Narwhal", qid: "Q161784", tier: "decoy", pts: 20, color: "#f43f5e", note: "Crowd spike Decoy trap!" },
        { k: "okapi", label: "Okapi", qid: "Q102212", tier: "comet", pts: 60, color: "#a78bfa", note: "Rare cut · forest giraffe" },
        { k: "pangolin", label: "Pangolin", qid: "Q25397", tier: "comet", pts: 60, color: "#a78bfa", note: "Rare cut · scaly mammal" },
        { k: "fossa", label: "Fossa", qid: "Q177526", tier: "nebula", pts: 85, color: "#fb923c", note: "Malagasy deep cut!" },
        { k: "numbat", label: "Numbat", qid: "Q193446", tier: "googol", pts: 100, color: "#f5b731", note: "Verified One in a Googol gem!" },
        { k: "bilby", label: "Bilby", qid: "Q623192", tier: "googol", pts: 100, color: "#f5b731", note: "Australian deep cut!" },
      ],
    },
    {
      prompt: "Name a programming language.",
      contract: "Languages (not frameworks) · Try “python”, “rust”, “ocaml”, or “gleam”",
      chips: ["Python", "Rust", "Haskell", "OCaml", "Gleam"],
      answers: [
        { k: "python", label: "Python", qid: "Q28865", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 164 sitelinks" },
        { k: "php", label: "PHP", qid: "Q59", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 166 sitelinks" },
        { k: "javascript", label: "JavaScript", qid: "Q2005", tier: "echo", pts: 10, color: "#60a5fa", note: "Surface pick · 163 sitelinks" },
        { k: "rust", label: "Rust", qid: "Q575650", tier: "decoy", pts: 20, color: "#f43f5e", note: "Hacker-favorite Decoy trap!" },
        { k: "cobol", label: "COBOL", qid: "Q131140", tier: "decoy", pts: 20, color: "#f43f5e", note: "Everyone tries COBOL!" },
        { k: "haskell", label: "Haskell", qid: "Q34010", tier: "comet", pts: 60, color: "#a78bfa", note: "Rare functional cut" },
        { k: "ocaml", label: "OCaml", qid: "Q212587", tier: "nebula", pts: 85, color: "#fb923c", note: "Deep cut · ML lineage" },
        { k: "gleam", label: "Gleam", qid: "Q124653780", tier: "googol", pts: 100, color: "#f5b731", note: "BEAM gem · 0.04% rarity!" },
        { k: "rescript", label: "ReScript", qid: "Q109680982", tier: "googol", pts: 100, color: "#f5b731", note: "Verified gem · 0.02% rarity!" },
      ],
    },
  ];

  let demoIdx = 0;
  let demoScore = 0;
  let demoLocked = false;

  function renderDemoRound() {
    const r = DEMO_ROUNDS[demoIdx];
    demoLocked = false;
    document.getElementById("demo-round-label").textContent = `LIVE DEMO · ROUND ${demoIdx + 1} / 3`;
    document.getElementById("demo-prompt").textContent = r.prompt;
    document.getElementById("demo-contract").textContent = r.contract;
    document.getElementById("demo-input").value = "";
    document.getElementById("demo-input").disabled = false;
    document.getElementById("demo-submit").disabled = false;
    document.getElementById("demo-result").style.display = "none";
    document.getElementById("demo-next").style.display = "none";
    const chips = document.getElementById("demo-chips");
    chips.innerHTML = r.chips
      .map((c) => `<button type="button" class="chip-try" data-try="${c}">${c}</button>`)
      .join("");
    chips.querySelectorAll("[data-try]").forEach((b) => {
      b.addEventListener("click", () => {
        document.getElementById("demo-input").value = b.getAttribute("data-try");
        evaluateDemoGuess(b.getAttribute("data-try"));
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

    const resBox = document.getElementById("demo-result");
    const badge = document.getElementById("demo-badge");
    const ans = document.getElementById("demo-ans");
    const note = document.getElementById("demo-note");
    const pts = document.getElementById("demo-pts");
    resBox.style.display = "flex";

    if (!hit) {
      // Demo simulates First Discovery bonus for obscure unindexed real-looking words
      resBox.style.borderColor = "rgba(56,189,248,0.5)";
      badge.textContent = "TIER 2 LIVE WIKIDATA";
      badge.style.color = "var(--sky)";
      ans.textContent = `“${raw.trim()}”`;
      note.textContent = "In the full app, your clock freezes while Wikidata checks this live (100 pts if valid!)";
      pts.textContent = "Try →";
      pts.style.color = "var(--sky)";
      playTierSound("miss", false);
      return;
    }

    demoLocked = true;
    demoScore += hit.pts;
    document.getElementById("demo-total").textContent = `${demoScore} pts`;
    document.getElementById(`pip-${demoIdx}`).style.background = hit.color;
    document.getElementById("demo-input").disabled = true;
    document.getElementById("demo-submit").disabled = true;

    resBox.style.borderColor = `${hit.color}88`;
    badge.textContent = `${hit.tier === "googol" ? "ONE IN A GOOGOL" : hit.tier.toUpperCase()} · ${hit.qid}`;
    badge.style.color = hit.color;
    ans.textContent = `${hit.label}${fuzzy ? " (typo recovered!)" : ""}`;
    note.textContent = hit.note;
    pts.textContent = `+${hit.pts}`;
    pts.style.color = hit.color;

    const nextBtn = document.getElementById("demo-next");
    nextBtn.style.display = "inline-flex";
    nextBtn.textContent = demoIdx < 2 ? "Next Round →" : `Replay Demo (${demoScore}/300) ↻`;

    triggerWarp(hit.pts >= 100 ? 9.5 : hit.pts >= 60 ? 5 : 2, hit.color);
    if (hit.pts >= 60) triggerBurst(hit.color, hit.pts >= 100 ? 56 : 28);
    playTierSound(hit.tier, false);
  }

  document.getElementById("demo-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    evaluateDemoGuess(document.getElementById("demo-input").value);
  });

  document.getElementById("demo-next")?.addEventListener("click", () => {
    if (demoIdx < 2) {
      demoIdx++;
    } else {
      demoIdx = 0;
      demoScore = 0;
      document.getElementById("demo-total").textContent = "0 pts";
      [0, 1, 2].forEach((i) => (document.getElementById(`pip-${i}`).style.background = "rgba(255,255,255,0.12)"));
    }
    renderDemoRound();
  });

  renderDemoRound();

  /* ── Screenshot Gallery + Lightbox ──────────────────────────── */
  const SHOTS = {
    home: { src: "./assets/shot-home.png", url: "googol.app/", cap: "Split flagship Launch Hub with Daily #, Free Unlimited, Multiplayer Rooms, interactive sample card, and tier warp previews." },
    play: { src: "./assets/shot-play.png", url: "googol.app/play/run_…", cap: "Focus-mode Play Arena with Category Contract Chips, SVG countdown timer ring, orbital trajectory bar, and inline source dispute button." },
    atlas: { src: "./assets/shot-atlas.png", url: "googol.app/atlas", cap: "The Atlas Explorer: clickable tier histogram, “Test another answer” live checker, sorting, search, and Wikidata QID links." },
    results: { src: "./assets/shot-results.png", url: "googol.app/results/run_…", cap: "Flight Log Recap with retroactive dispute credit, Unassisted badge, spoiler-free share card, and Echo/Decoy/Googol breakdowns." },
    lobby: { src: "./assets/shot-v2-lobby.png", url: "googol.app/rooms/CFKLSZ", cap: "Supernova Room pre-launch lobby with shareable 6-char code, Collision −50% badge, live Ready pills, and floating emoji reactions." },
    reveal: { src: "./assets/shot-v2-room-reveal.png", url: "googol.app/rooms/CFKLSZ", cap: "Synchronized Round Reveal firing real-time hyperspace warp streaks and shockwave ring beside live Race Leaderboard." },
    auth: { src: "./assets/shot-v2-auth.png", url: "googol.app/auth", cap: "Email + Password account creation secured with scrypt, live 4-segment Cosmic strength meter, and automatic guest progress merge." },
    leaderboard: { src: "./assets/shot-v2-leaderboard.png", url: "googol.app/leaderboard", cap: "Privacy-safe Daily Leaderboard with Unassisted Only filter, verified account badges, and zero exposed emails." },
  };

  const shotImg = document.getElementById("shot-img");
  document.querySelectorAll("#shot-tabs [data-shot]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#shot-tabs [data-shot]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const info = SHOTS[btn.getAttribute("data-shot")];
      if (!info) return;
      shotImg.src = info.src;
      document.getElementById("shot-url").textContent = info.url;
      document.getElementById("shot-caption").textContent = info.cap;
    });
  });

  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  shotImg?.addEventListener("click", () => {
    lightboxImg.src = shotImg.src;
    lightbox.classList.add("open");
  });
  lightbox?.addEventListener("click", () => lightbox.classList.remove("open"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") lightbox?.classList.remove("open");
  });

  /* ── Empirical Bayes Rarity Lab + SVG Curve ─────────────────── */
  const ALPHA = 40;
  const TIERS = {
    echo: { label: "ECHO · +10", pts: 10, color: "#60a5fa", warp: 1.4 },
    decoy: { label: "DECOY · +20", pts: 20, color: "#f43f5e", warp: 2.0 },
    drifter: { label: "DRIFTER · +35", pts: 35, color: "#34d399", warp: 2.6 },
    comet: { label: "COMET · +60", pts: 60, color: "#a78bfa", warp: 4.0 },
    nebula: { label: "NEBULA · +85", pts: 85, color: "#fb923c", warp: 6.0 },
    googol: { label: "ONE IN A GOOGOL · +100", pts: 100, color: "#f5b731", warp: 9.5 },
  };
  let labTier = TIERS.echo;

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
      .map((r) => `<line x1="${x0}" y1="${y0 - r * (y0 - y1)}" x2="${x1}" y2="${y0 - r * (y0 - y1)}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>`)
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

    let id = "googol", reason = "Ultra-rare verified gem — full 100 points.";
    if (isDisc) { id = "googol"; reason = "First Discovery! Verified live on Wikidata with 0 prior crowd picks."; }
    else if (isDecoy) { id = "decoy"; reason = `Crowd spike: ${(share * 100).toFixed(1)}% picked vs. ${(priorFreq * 100).toFixed(2)}% baseline.`; }
    else if (eff >= 0.045) { id = "echo"; reason = "Common top-of-mind answer with high familiarity or crowd share."; }
    else if (eff >= 0.015) { id = "drifter"; reason = "Clears obvious surface guesses comfortably."; }
    else if (eff >= 0.0045) { id = "comet"; reason = "Rare pull well outside mainstream recall."; }
    else if (eff >= 0.0012) { id = "nebula"; reason = "Deep cut with very low global recognition."; }

    labTier = TIERS[id];
    const badge = document.getElementById("lab-badge");
    badge.textContent = labTier.label;
    badge.style.background = labTier.color;
    document.getElementById("lab-out").style.borderColor = `${labTier.color}77`;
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
  document.getElementById("lab-warp")?.addEventListener("click", () => {
    triggerWarp(labTier.warp, labTier.color);
    if (labTier.pts >= 60) triggerBurst(labTier.color, labTier.pts === 100 ? 52 : 26);
    playTierSound(labTier.pts === 100 ? "googol" : labTier.pts === 85 ? "nebula" : labTier.pts === 60 ? "comet" : labTier.pts === 35 ? "drifter" : labTier.pts === 20 ? "decoy" : "echo", false);
  });
  updateLab();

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
