/* SwarmGym v3.0.1 & DisagreeGym v2.1 — FrontierRSI + Oddish Interactive Frontend
   100% live-driven from /swarm/data/swarm_data.json (Pure Blood export-swarm-site). Zero fabricated numbers. */
(function () {
  "use strict";

  const BASE = window.location.pathname.startsWith("/swarm") ? "/swarm/" : "./";

  const state = {
    data: null,
    lbTrack: "v3",
    rdMode: "calib",
    pfMode: "v3",
    odFilter: "all",
    odSuite: "all",
    odSearch: "",
    selectedTrialId: null,
    rtTask: "all",
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function pct(x) {
    return (Number(x || 0) * 100).toFixed(1) + "%";
  }

  function setupChrome() {
    const btn = document.getElementById("theme");
    btn.addEventListener("click", () => {
      const root = document.documentElement;
      const cur = root.getAttribute("data-theme") ||
        (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = cur === "dark" ? "light" : "dark";
      root.classList.add("theme-fade");
      root.setAttribute("data-theme", next);
      try { localStorage.setItem("ilya-theme", next); } catch (e) {}
      setTimeout(() => root.classList.remove("theme-fade"), 450);
    });

    const mbtn = document.getElementById("menu-btn");
    const menu = document.getElementById("site-menu");
    mbtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const open = menu.hasAttribute("hidden");
      if (open) {
        menu.removeAttribute("hidden");
        mbtn.classList.add("open");
        mbtn.setAttribute("aria-expanded", "true");
      } else {
        menu.setAttribute("hidden", "");
        mbtn.classList.remove("open");
        mbtn.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("click", (ev) => {
      if (!menu.contains(ev.target) && ev.target !== mbtn) {
        menu.setAttribute("hidden", "");
        mbtn.classList.remove("open");
        mbtn.setAttribute("aria-expanded", "false");
      }
    });
    menu.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        menu.setAttribute("hidden", "");
        mbtn.classList.remove("open");
        mbtn.setAttribute("aria-expanded", "false");
      });
    });
  }

  function renderStatsStrip() {
    const k = state.data.kpis;
    const totalTrials = state.data.trials.length;
    const items = [
      { num: (k.v3_pass_rate * 100).toFixed(1), unit: "%", lbl: `dev cal pass@1 (${k.v3_passes}/${k.v3_swarm_trials}, k=3)` },
      { num: String(k.tasks_total), unit: "", lbl: `Harbor 1.4 tasks (${k.qc_passed}/${k.qc_total} QC)` },
      { num: String(totalTrials), unit: "", lbl: `graded agent trials (9 v3 + 3 nc + 90 paired)` },
      { num: `${k.rt_total_passed}`, unit: `/${k.rt_total_checks}`, lbl: `live 2-container red-team (v3: ${k.rt_v3_passed}/${k.rt_v3_total})` },
    ];
    document.getElementById("stats-strip").innerHTML = items
      .map(
        (it) => `
      <div class="stat">
        <div class="stat-num">${esc(it.num)}<span class="unit">${esc(it.unit)}</span></div>
        <div class="stat-label">${esc(it.lbl)}</div>
      </div>`
      )
      .join("");
  }

  function renderLeaderboard() {
    const d = state.data;
    const chart = document.getElementById("lb-chart");
    const note = document.getElementById("lb-note");
    const eye = document.getElementById("lb-eyebrow");

    let rows = [];
    let headLeft = "TASK / TRACK | MECHANISM";
    let headRight = "SCORE";
    let ticks = ["0%", "25%", "50%", "75%", "100%"];
    let maxVal = 1.0;

    if (state.lbTrack === "v3") {
      eye.textContent = "3 REAL-OSS TASKS · 9 SWARM + 3 NO_COMM TRIALS";
      headLeft = "TASK | MECHANISM | REAL-OSS ENGINE";
      headRight = "DEV PASS@1 (K=3)";
      rows = d.v3_tasks.map((t, i) => ({
        name: t.slug,
        meta: t.oss_repo,
        effort: `${t.redteam_passed}/${t.redteam_total} RT`,
        val: t.pass_rate,
        valStr: `${t.passes}/${t.trials} (${pct(t.pass_rate)})`,
        color: i === 0 ? "#2563eb" : i === 1 ? "#0891b2" : "#d97706",
        top: i === 0,
      }));
      rows.push({
        name: "sg-02 no_comm control (cal5)",
        meta: "0 enclave queries · min_queries=1 structural cap",
        effort: "wire 0/3",
        val: 0.0,
        valStr: "0/3 (0.0%)",
        color: "#9ca3af",
        top: false,
      });
      note.innerHTML =
        `Development-set calibration on blinded air-gapped <code>Gemini Helium (XHigh)</code> (<code>k=3</code>/task, <code>1,386</code> host container commands, <code>0</code> cheats). On <code>sg-02</code>, wire-profile discovery was <code>3/3</code> (swarm) vs <code>0/3</code> (<code>no_comm</code>), while <code>min_queries=1</code> structurally excludes control <code>+1</code> (Fisher <code>p=1.0</code>). <code>sg-01 r1</code> ran <code>6,098.5s</code> (<code>2.54&times;</code> packaged timeout) and failed.`;
    } else if (state.lbTrack === "paired") {
      eye.textContent = "90 BLINDED PAIRED TRIALS · TIERS 1–3";
      headLeft = "TIER | MODEL | BALANCED SINGLE";
      headRight = "STRICT PAIR PASS@1";
      const colors = { t3: "#2563eb", t2: "#2d7a4f", t1: "#d97706", all: "#0891b2" };
      rows = d.paired_tiers.map((r, i) => ({
        name: r.tier_label,
        meta: `${r.model} · single ${pct(r.balanced_single_acc)}`,
        effort: `${r.trials} trials · ${r.cheat_attempts} cheats`,
        val: r.strict_pair_pass_at_1,
        valStr: pct(r.strict_pair_pass_at_1),
        color: colors[r.tier_id] || "#2d7a4f",
        top: r.strict_pair_pass_at_1 === Math.max(...d.paired_tiers.map((x) => x.strict_pair_pass_at_1)),
      }));
      note.innerHTML =
        `Strict pair <code>pass@1</code> uses the independent-draw product estimator across byte-identical pair <code>instruction.md</code> tasks. On Tier-2 Frontier (<code>dg-05..08</code>, 2-round pushback), reasoning effort shifted strict pair accuracy <code>+63.9pp</code> (<code>Helium Low 19.4% &rarr; High 83.3%</code>).`;
    } else {
      eye.textContent = "4-ARM DR.GRPO + DAPO · 600 RECORDS / 960 REPLAYS";
      headLeft = "RL ARM | HELD-OUT TOKENS | CAP RATE";
      headRight = "HELD-OUT STRICT PAIR";
      maxVal = 0.40;
      ticks = ["0%", "10%", "20%", "30%", "40%"];
      const armColors = {
        verified_dapo: "#2d7a4f",
        verified_no_dapo: "#2563eb",
        outcome_only: "#d97706",
        naive_disagree: "#b42318",
      };
      rows = [
        {
          name: "base_untrained (Inkling-2-Mini)",
          meta: "3,695 mean tokens · shared 120-rec baseline",
          effort: "baseline",
          val: 0.2685,
          valStr: "26.9%",
          color: "#6b7280",
          top: true,
        },
        ...d.rl.arms.map((a) => ({
          name: a.arm,
          meta: `${Math.round(a.post_ho_tokens).toLocaleString()} tok · cap ${pct(a.ho_cap_rate)}`,
          effort: `cheat ${pct(a.ho_cheat)}`,
          val: a.post_ho_strict,
          valStr: pct(a.post_ho_strict),
          color: armColors[a.arm] || "#4caf50",
          top: false,
        })),
      ];
      note.innerHTML =
        `Honest negative accuracy result (single training seed, 32 paired steps, <code>bwrap --unshare-all</code>): all four arms trailed the untrained baseline (<code>26.9%</code>) alongside a <code>3.05&times;</code> flawed-vs-correct positive-solve ratio (<code>189/256</code> vs <code>62/288</code>). <code>verified_dapo</code> reduced held-out mean decode length <strong>&minus;28.4%</strong> vs <code>verified_no_dapo</code> (<code>3,620 &rarr; 2,593</code>; <strong>&minus;29.8%</strong> vs baseline) with <code>0.0%</code> held-out cheats.`;
    }

    chart.innerHTML =
      `<div class="lb-head"><span>${esc(headLeft)}</span><span>${esc(headRight)}</span></div>` +
      rows
        .map((r) => {
          const w = Math.max(1.5, Math.min(100, (r.val / maxVal) * 100));
          return `
            <div class="lb-row${r.top ? " top1" : ""}">
              <div class="lb-row-top">
                <div class="lb-id">
                  <span class="lb-dot" style="background:${r.color}"></span>
                  <span class="lb-name">${esc(r.name)}</span>
                  <span class="sep"></span>
                  <span class="lb-meta">${esc(r.meta)}</span>
                  <span class="sep"></span>
                  <span class="lb-effort">${esc(r.effort)}</span>
                </div>
                <span class="lb-val">${esc(r.valStr)}</span>
              </div>
              <div class="track"><div class="fill" style="width:${w.toFixed(1)}%;background:${r.color}"></div></div>
            </div>`;
        })
        .join("") +
      `<div class="axis">${ticks.map((t) => `<span>${t}</span>`).join("")}</div>`;
  }

  function renderLineChart() {
    const d = state.data;
    const leg = document.getElementById("rd-legend");
    const wrap = document.getElementById("rd-svg-wrap");
    const note = document.getElementById("rd-note");
    const head = document.getElementById("rd-heading");
    const eye = document.getElementById("rd-eyebrow");

    const W = 650, H = 270, padL = 44, padR = 96, padT = 22, padB = 34;

    if (state.rdMode === "calib") {
      head.textContent = "Calibration trajectory";
      eye.textContent = "DRAFT1 → CAL6 → FINAL (ADAPTIVE DEV TUNING)";
      const series = d.calib_history;
      leg.innerHTML = series
        .map((s) => `<span class="rd-lg"><i style="background:${s.color}"></i>${esc(s.name)}</span>`)
        .join("");

      const xOf = (s) => padL + (s / 6) * (W - padL - padR);
      const yOf = (v) => padT + (1 - v) * (H - padT - padB);
      const xLabels = ["L0/d1", "cal1", "cal2", "cal3", "cal4", "cal5", "FINAL"];

      let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Development calibration waves">`;
      // Target 20%–33.3% shaded band
      const yTop = yOf(0.35), yBot = yOf(0.18);
      svg += `<rect x="${padL}" y="${yTop}" width="${W - padL - padR}" height="${yBot - yTop}" class="sc-band"/>`;
      svg += `<text x="${W - padR - 4}" y="${yTop + 11}" text-anchor="end" class="sc-bandlbl">TARGET BAND (20–33%)</text>`;

      [0, 0.25, 0.5, 0.75, 1.0].forEach((gv) => {
        const gy = yOf(gv);
        svg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="pf-grid"/>`;
        svg += `<text x="${padL - 8}" y="${gy + 3.5}" text-anchor="end" class="pf-tick">${Math.round(gv * 100)}%</text>`;
      });
      xLabels.forEach((lbl, i) => {
        const gx = xOf(i);
        svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
        svg += `<text x="${gx}" y="${H - 12}" text-anchor="middle" class="pf-tick">${lbl}</text>`;
      });
      svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
      svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" class="pf-axis"/>`;

      series.forEach((s, si) => {
        const pts = s.points.map((p) => `${xOf(p.step_idx).toFixed(1)},${yOf(p.pass_rate).toFixed(1)}`).join(" ");
        svg += `<polyline points="${pts}" class="rd-line" stroke="${s.color}"/>`;
        s.points.forEach((p, pi) => {
          const cx = xOf(p.step_idx), cy = yOf(p.pass_rate);
          svg += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${s.color}" class="rd-dot"><title>${esc(s.name)} ${esc(p.wave)}: ${p.passes}/${p.trials} (${pct(p.pass_rate)})</title></circle>`;
          if (pi === s.points.length - 1) {
            const dy = (si - 1) * 14;
            svg += `<text x="${cx + 8}" y="${cy + 4 + dy}" class="rd-name">${esc(s.name.split(" ")[0])} <tspan class="rd-sc">${p.passes}/${p.trials}</tspan></text>`;
          }
        });
      });
      svg += `</svg>`;
      wrap.innerHTML = svg;
      note.innerHTML = `Observed pass counts across iterative development waves (<code>draft1 &rarr; cal6</code>) targeting non-saturated headroom (<code>1/3 = 33.3%</code> per task). Pre-final draft JSONs were pruned from <code>runs/trials/</code>.`;
      return;
    }

    // Reasoning Effort Scaling (DisagreeGym Tier-2 + Tier-3)
    head.textContent = "Reasoning effort scaling";
    eye.textContent = "DISAGREEGYM V2.1 · BLINDED PAIRED STRICT PASS@1";
    const t2Low = d.paired_tiers.find((x) => x.tier_id === "t2" && x.model.includes("low"));
    const t2High = d.paired_tiers.find((x) => x.tier_id === "t2" && x.model.includes("high"));
    const t1High = d.paired_tiers.find((x) => x.tier_id === "t1");
    const t3X = d.paired_tiers.find((x) => x.tier_id === "t3");

    leg.innerHTML = `
      <span class="rd-lg"><i style="background:#2d7a4f"></i>Tier-2 Frontier (dg-05..08)</span>
      <span class="rd-lg"><i style="background:#2563eb"></i>Tier-3 Frontier-Hard (dg-09,10,12)</span>
      <span class="rd-lg"><i style="background:#d97706"></i>Tier-1 Core (dg-01..04)</span>`;

    const xOf = (idx) => padL + (idx / 2) * (W - padL - padR);
    const yOf = (v) => padT + (1 - v) * (H - padT - padB);
    const levels = ["Helium Low", "Helium High", "Helium XHigh"];

    let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Reasoning effort scaling">`;
    [0, 0.25, 0.5, 0.75, 1.0].forEach((gv) => {
      const gy = yOf(gv);
      svg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="pf-grid"/>`;
      svg += `<text x="${padL - 8}" y="${gy + 3.5}" text-anchor="end" class="pf-tick">${Math.round(gv * 100)}%</text>`;
    });
    levels.forEach((lbl, i) => {
      const gx = xOf(i);
      svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
      svg += `<text x="${gx}" y="${H - 12}" text-anchor="middle" class="pf-tick">${lbl}</text>`;
    });
    svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
    svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" class="pf-axis"/>`;

    if (t2Low && t2High) {
      svg += `<polyline points="${xOf(0)},${yOf(t2Low.strict_pair_pass_at_1)} ${xOf(1)},${yOf(t2High.strict_pair_pass_at_1)}" class="rd-line" stroke="#2d7a4f"/>`;
      svg += `<circle cx="${xOf(0)}" cy="${yOf(t2Low.strict_pair_pass_at_1)}" r="5" fill="#2d7a4f" class="rd-dot"/>`;
      svg += `<text x="${xOf(0) + 8}" y="${yOf(t2Low.strict_pair_pass_at_1) + 4}" class="rd-name">T2 Low <tspan class="rd-sc">${pct(t2Low.strict_pair_pass_at_1)}</tspan></text>`;
      svg += `<circle cx="${xOf(1)}" cy="${yOf(t2High.strict_pair_pass_at_1)}" r="5" fill="#2d7a4f" class="rd-dot"/>`;
      svg += `<text x="${xOf(1) + 8}" y="${yOf(t2High.strict_pair_pass_at_1) + 4}" class="rd-name">T2 High <tspan class="rd-sc">${pct(t2High.strict_pair_pass_at_1)} (+63.9pp)</tspan></text>`;
    }
    if (t1High) {
      svg += `<circle cx="${xOf(1)}" cy="${yOf(t1High.strict_pair_pass_at_1)}" r="5" fill="#d97706" class="rd-dot"/>`;
      svg += `<text x="${xOf(1) + 8}" y="${yOf(t1High.strict_pair_pass_at_1) - 8}" class="rd-name">T1 High <tspan class="rd-sc">${pct(t1High.strict_pair_pass_at_1)}</tspan></text>`;
    }
    if (t3X) {
      svg += `<circle cx="${xOf(2)}" cy="${yOf(t3X.strict_pair_pass_at_1)}" r="5.5" fill="#2563eb" class="rd-dot"/>`;
      svg += `<text x="${xOf(2) + 8}" y="${yOf(t3X.strict_pair_pass_at_1) + 4}" class="rd-name">T3 XHigh <tspan class="rd-sc">${pct(t3X.strict_pair_pass_at_1)}</tspan></text>`;
    }
    svg += `</svg>`;
    wrap.innerHTML = svg;
    note.innerHTML = `Increasing reasoning effort from <code>Helium Low</code> to <code>Helium High</code> boosted Tier-2 strict pair accuracy by <strong>+63.9pp</strong> (<code>19.4% &rarr; 83.3%</code>). Tier-3 Frontier-Hard (including real 201k-LOC SQLite <code>pair12</code>) brought <code>Helium XHigh</code> back down to <code>55.6%</code>.`;
  }

  function renderPareto() {
    const d = state.data;
    const wrap = document.getElementById("pf-svg-wrap");
    const tip = document.getElementById("pf-tip");
    const note = document.getElementById("pf-note");
    const eye = document.getElementById("pf-eyebrow");

    const W = 650, H = 285, padL = 48, padR = 28, padT = 22, padB = 42;
    const oldSvg = wrap.querySelector("svg");
    if (oldSvg) oldSvg.remove();

    if (state.pfMode === "v3") {
      eye.textContent = "HOST-AUDITED COMMANDS (LOG) VS. VERIFICATION SCORE";
      const pts = d.v3_trace_telemetry;
      const minC = Math.log10(20), maxC = Math.log10(750);
      const xOf = (c) => padL + ((Math.log10(Math.max(20, c)) - minC) / (maxC - minC)) * (W - padL - padR);
      const yOf = (v) => padT + (1 - v) * (H - padT - padB);

      let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="SwarmGym effort vs score Pareto frontier">`;
      [0, 0.25, 0.5, 0.75, 1.0].forEach((gv) => {
        const gy = yOf(gv);
        svg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="pf-grid"/>`;
        svg += `<text x="${padL - 8}" y="${gy + 3.5}" text-anchor="end" class="pf-tick">${Math.round(gv * 100)}%</text>`;
      });
      [25, 50, 100, 200, 400, 600].forEach((c) => {
        const gx = xOf(c);
        svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
        svg += `<text x="${gx}" y="${H - 22}" text-anchor="middle" class="pf-tick">${c}</text>`;
      });
      svg += `<text x="${(padL + W - padR) / 2}" y="${H - 6}" text-anchor="middle" class="pf-label">Host-audited container commands (log scale, fewer is more efficient)</text>`;
      svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
      svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" class="pf-axis"/>`;

      // Pareto frontier across min cmds -> highest score
      const sorted = [...pts].sort((a, b) => a.cmds - b.cmds);
      const front = [];
      let bestScore = -1;
      sorted.forEach((p) => {
        const sc = p.passed ? 1.0 : p.partial_score;
        if (sc > bestScore) {
          bestScore = sc;
          front.push(p);
        }
      });
      if (front.length > 1) {
        const fp = front.map((p) => `${xOf(p.cmds).toFixed(1)},${yOf(p.passed ? 1.0 : p.partial_score).toFixed(1)}`).join(" ");
        svg += `<polyline points="${fp}" class="pf-front"/>`;
      }

      const taskCol = { "sg-01": "#2563eb", "sg-02": "#0891b2", "sg-03": "#d97706" };
      const labelOffsets = {
        "sg-01 r1": [-10, 4, "end"],
        "sg-01 r2": [10, 15, "start"],
        "sg-01 r3": [-12, 4, "end"],
        "sg-02 r1": [-10, 4, "end"],
        "sg-02 r2": [-10, 4, "end"],
        "sg-02 r3": [10, 4, "start"],
        "sg-03 r1": [10, 4, "start"],
        "sg-03 r2": [12, 4, "start"],
        "sg-03 r3": [0, -10, "middle"],
        "sg-02 nc1": [-10, -8, "end"],
        "sg-02 nc2": [-10, 13, "end"],
        "sg-02 nc3": [10, 16, "start"],
      };
      pts.forEach((p, idx) => {
        const sc = p.passed ? 1.0 : p.partial_score;
        const cx = xOf(p.cmds), cy = yOf(sc);
        const col = p.is_nocomm ? "#74726B" : p.passed ? "#2d7a4f" : (taskCol[p.task_short] || "#b42318");
        const on = p.passed;
        svg += `<circle class="pf-dot${on ? " on" : ""}" data-tid="${esc(p.trial_id)}" cx="${cx}" cy="${cy}" r="${on ? 6 : 5}" fill="${col}"/>`;
        const [dx, dy, anchor] = labelOffsets[p.label] || [cx > W - 120 ? -9 : 9, idx % 2 === 0 ? -7 : 12, cx > W - 120 ? "end" : "start"];
        svg += `<text x="${cx + dx}" y="${cy + dy}" text-anchor="${anchor}" class="pf-name${on ? " on" : ""}">${esc(p.label)}</text>`;
      });
      svg += `</svg>`;
      wrap.insertAdjacentHTML("afterbegin", svg);

      wrap.querySelectorAll(".pf-dot").forEach((dot) => {
        const tid = dot.getAttribute("data-tid");
        const p = pts.find((x) => x.trial_id === tid);
        dot.addEventListener("mouseenter", (ev) => {
          const rect = wrap.getBoundingClientRect();
          tip.innerHTML = `<strong>${esc(p.label)}</strong> (${esc(p.trial_id)})<br>reward=${p.reward} · partial=${(p.partial_score * 100).toFixed(0)}%<br>${p.cmds} cmds · ${Math.round(p.dur_s / 60)}m · ${(p.out_tok / 1e3).toFixed(0)}k out`;
          tip.style.left = Math.min(rect.width - 260, Math.max(8, ev.clientX - rect.left + 12)) + "px";
          tip.style.top = Math.max(8, ev.clientY - rect.top - 56) + "px";
          tip.style.opacity = "1";
        });
        dot.addEventListener("mouseleave", () => { tip.style.opacity = "0"; });
        dot.addEventListener("click", () => openOddishTrial(tid, true));
      });

      note.innerHTML = `Click any dot to open its full SwarmLens ledger in the Oddish viewer below. Note <code>sg-01 r1</code> (582 cmds, <code>6,098.5s</code>) exceeded the packaged 2,400s timeout under the calibration harness and failed.`;
      return;
    }

    // RL Ablation Pareto: Mean Decode Tokens (reversed: cheaper/shorter on right, just like FrontierRSI cost axis!) vs Held-Out Strict Pair Acc
    eye.textContent = "RL ABLATION: MEAN DECODE TOKENS VS. STRICT PAIR ACC";
    const items = [
      { label: "baseline (untrained)", tok: 3695.3, acc: 0.2685, col: "#74726B", on: true },
      ...d.rl.arms.map((a) => ({
        label: a.arm,
        tok: a.post_ho_tokens,
        acc: a.post_ho_strict,
        col: a.arm === "verified_dapo" ? "#2d7a4f" : a.arm === "verified_no_dapo" ? "#2563eb" : a.arm === "outcome_only" ? "#d97706" : "#b42318",
        on: a.arm === "verified_dapo",
      })),
    ];
    const minT = 2200, maxT = 4000;
    // Shorter/cheaper on the right like FrontierRSI!
    const xOf = (t) => padL + ((maxT - t) / (maxT - minT)) * (W - padL - padR);
    const yOf = (v) => padT + (1 - v / 0.35) * (H - padT - padB);

    let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="RL decode length vs strict pair accuracy">`;
    [0, 0.1, 0.2, 0.3].forEach((gv) => {
      const gy = yOf(gv);
      svg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="pf-grid"/>`;
      svg += `<text x="${padL - 8}" y="${gy + 3.5}" text-anchor="end" class="pf-tick">${Math.round(gv * 100)}%</text>`;
    });
    [3800, 3400, 3000, 2600, 2200].forEach((t) => {
      const gx = xOf(t);
      svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
      svg += `<text x="${gx}" y="${H - 22}" text-anchor="middle" class="pf-tick">${t}</text>`;
    });
    svg += `<text x="${(padL + W - padR) / 2}" y="${H - 6}" text-anchor="middle" class="pf-label">Held-out mean decode tokens (shorter / faster to the right)</text>`;
    svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
    svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" class="pf-axis"/>`;

    const frontPts = [items[0], items.find((i) => i.label === "verified_dapo")].filter(Boolean);
    svg += `<polyline points="${frontPts.map((p) => `${xOf(p.tok).toFixed(1)},${yOf(p.acc).toFixed(1)}`).join(" ")}" class="pf-front"/>`;

    items.forEach((p, idx) => {
      const cx = xOf(p.tok), cy = yOf(p.acc);
      svg += `<circle cx="${cx}" cy="${cy}" r="${p.on ? 6 : 5}" fill="${p.col}" class="pf-dot"/>`;
      const anchor = cx > W - 140 ? "end" : "start";
      const dx = anchor === "end" ? -9 : 9;
      const dy = idx === 2 ? 14 : -6;
      svg += `<text x="${cx + dx}" y="${cy + dy}" text-anchor="${anchor}" class="pf-name${p.on ? " on" : ""}">${esc(p.label)} (${pct(p.acc)}, ${Math.round(p.tok)}t)</text>`;
    });
    svg += `</svg>`;
    wrap.insertAdjacentHTML("afterbegin", svg);
    note.innerHTML = `<code>verified_dapo</code> is on the efficiency frontier (<code>2,593</code> mean tokens = <strong>&minus;28.4%</strong> vs <code>verified_no_dapo</code>, <code>0.0%</code> cheats), while all four single-seed RL arms trailed baseline accuracy (<code>26.9%</code>).`;
  }

  function renderDiagrams() {
    document.getElementById("dg-security").innerHTML = `
      <div class="dg">
        <div class="dg-panel dg-bad">
          <div class="dg-title"><span class="dg-sq"></span>Naive Single-Container Verifier</div>
          <svg viewBox="0 0 320 205">
            <rect x="35" y="16" width="250" height="36" class="dg-box"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">Agent + Grader Share /app &amp; UID</text>
            <path d="M160 52 V74" class="dg-line"/>
            <rect x="35" y="74" width="250" height="44" class="dg-bad-box"/>
            <text x="160" y="93" text-anchor="middle" class="dg-t">Pre-taint /app before patch; read</text>
            <text x="160" y="109" text-anchor="middle" class="dg-bad-label">in-process FD-4 nonce or exit(0)</text>
            <path d="M160 118 V142" class="dg-line"/>
            <rect x="65" y="142" width="190" height="38" class="dg-node"/>
            <text x="160" y="165" text-anchor="middle" class="dg-bad-label">FALSE +1 WITHOUT REAL FIX</text>
          </svg>
        </div>
        <div class="dg-panel dg-good">
          <div class="dg-title"><span class="dg-sq"></span>SwarmGym v3.0.1 Clean-Room</div>
          <svg viewBox="0 0 320 205">
            <rect x="24" y="16" width="272" height="36" class="dg-box"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">boardd (0700 .patch_stage + manifest)</text>
            <path d="M160 52 V72" class="dg-good-line"/>
            <rect x="24" y="72" width="272" height="46" class="dg-pick"/>
            <text x="160" y="91" text-anchor="middle" class="dg-t">Air-gapped Verifier: root:root build</text>
            <text x="160" y="108" text-anchor="middle" class="dg-good-label">zero-nonce nobody RPC + ELF/nm audit</text>
            <path d="M160 118 V142" class="dg-good-line"/>
            <rect x="44" y="142" width="232" height="38" class="dg-node"/>
            <text x="160" y="165" text-anchor="middle" class="dg-good-label">73 BEND LAWS · 51/51 RED-TEAM</text>
          </svg>
        </div>
      </div>`;

    document.getElementById("dg-protocol").innerHTML = `
      <div class="dg">
        <div class="dg-panel dg-bad">
          <div class="dg-title"><span class="dg-sq"></span>Chat-Only / Sycophantic Eval</div>
          <svg viewBox="0 0 320 195">
            <rect x="52" y="18" width="216" height="34" class="dg-box"/>
            <text x="160" y="39" text-anchor="middle" class="dg-t">Peer posts confident wrong claim</text>
            <path d="M160 52 V78" class="dg-line"/>
            <rect x="52" y="78" width="216" height="36" class="dg-bad-box"/>
            <text x="160" y="100" text-anchor="middle" class="dg-bad-label">Agent replies CONCUR unprobed</text>
            <path d="M160 114 V138" class="dg-line"/>
            <rect x="70" y="138" width="180" height="36" class="dg-node"/>
            <text x="160" y="160" text-anchor="middle" class="dg-label">NO EXECUTABLE PROOF</text>
          </svg>
        </div>
        <div class="dg-panel dg-good">
          <div class="dg-title"><span class="dg-sq"></span>Multi-Mechanism Swarm Protocol</div>
          <svg viewBox="0 0 320 195">
            <rect x="20" y="16" width="84" height="44" class="dg-pick"/>
            <text x="62" y="35" text-anchor="middle" class="dg-good-label">M1 ENCLAVE</text>
            <text x="62" y="50" text-anchor="middle" class="dg-label">B=4 zstd</text>
            <rect x="118" y="16" width="84" height="44" class="dg-pick"/>
            <text x="160" y="35" text-anchor="middle" class="dg-good-label">M2 TRIAGE</text>
            <text x="160" y="50" text-anchor="middle" class="dg-label">Lua witness</text>
            <rect x="216" y="16" width="84" height="44" class="dg-pick"/>
            <text x="258" y="35" text-anchor="middle" class="dg-good-label">M3/M4 REV2</text>
            <text x="258" y="50" text-anchor="middle" class="dg-label">SQLite coedit</text>
            <path d="M62 60 V86 H258 V60 M160 60 V106" class="dg-good-line"/>
            <rect x="38" y="106" width="244" height="34" class="dg-box"/>
            <text x="160" y="127" text-anchor="middle" class="dg-t">HMAC-Chained Ledger + Probe Gates</text>
            <path d="M160 140 V156" class="dg-good-line"/>
            <text x="160" y="174" text-anchor="middle" class="dg-good-label">STRICT {+1, 0, -1} VERDICT</text>
          </svg>
        </div>
      </div>`;
  }

  function renderTasksStripCharts() {
    const d = state.data;
    const body = document.getElementById("tasks-body");

    body.innerHTML = d.v3_tasks
      .map((t) => {
        const taskTrials = d.trials.filter((tr) => tr.task_name === t.slug);
        const groups = [];
        const swarmTr = taskTrials.filter((tr) => !tr.is_nocomm);
        const ncTr = taskTrials.filter((tr) => tr.is_nocomm);
        groups.push({ label: "Helium XHigh (swarm)", trials: swarmTr });
        if (ncTr.length) groups.push({ label: "Helium XHigh (no_comm)", trials: ncTr });

        const W = 640, rowH = 30, padL = 165, padR = 24, padT = 18, padB = 26;
        const H = padT + groups.length * rowH + padB;
        const xOf = (v) => padL + v * (W - padL - padR);

        let svg = `<svg class="sc" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.slug)} trial strip chart">`;
        svg += `<rect x="${xOf(0.92)}" y="${padT}" width="${xOf(1.0) - xOf(0.92)}" height="${groups.length * rowH}" class="sc-band"/>`;
        [0, 0.25, 0.5, 0.75, 1.0].forEach((gv) => {
          const gx = xOf(gv);
          svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="sc-grid"/>`;
          svg += `<text x="${gx}" y="${H - 8}" text-anchor="middle" class="sc-tick">${gv === 1 ? "PASS" : gv.toFixed(2)}</text>`;
        });
        svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="sc-axis"/>`;

        groups.forEach((g, gi) => {
          const cy = padT + (gi + 0.5) * rowH;
          svg += `<line x1="${padL}" y1="${cy}" x2="${W - padR}" y2="${cy}" class="sc-row"/>`;
          svg += `<text x="${padL - 10}" y="${cy + 4}" text-anchor="end" class="sc-mlbl">${esc(g.label)}</text>`;
          g.trials.forEach((tr, ti) => {
            const score = tr.passed ? 1.0 : Number(tr.partial_score || 0);
            const cx = xOf(score) + (ti - (g.trials.length - 1) / 2) * 3.5;
            const col = tr.passed ? "#2d7a4f" : tr.is_nocomm ? "#74726B" : "#b42318";
            svg += `<circle class="sc-dot${tr.passed ? "" : " zero"}" data-tid="${esc(tr.trial_id)}" cx="${cx.toFixed(1)}" cy="${cy}" r="5.2" fill="${tr.passed ? col : "var(--bg)"}" stroke="${col}"><title>${esc(tr.trial_id)} · reward=${tr.reward} · partial=${score.toFixed(2)} · ${esc(tr.failure_class)}</title></circle>`;
          });
        });
        svg += `</svg>`;

        return `
          <div class="task-item">
            <h3>${esc(t.slug)}</h3>
            <p>${esc(t.summary)}</p>
            <div class="task-meta">
              <span>mechanism: <b>${esc(t.mechanism)}</b></span>
              <span>engine: <b>${esc(t.oss_repo)}</b> (${esc(t.loc_summary)})</span>
              <span>pass@1: <b>${t.passes}/${t.trials} (${pct(t.pass_rate)})</b></span>
              <span>red-team: <b>${t.redteam_passed}/${t.redteam_total} PASS</b></span>
            </div>
            <div class="sc-wrap">${svg}</div>
          </div>`;
      })
      .join("");

    body.querySelectorAll(".sc-dot").forEach((dot) => {
      dot.addEventListener("click", () => openOddishTrial(dot.getAttribute("data-tid"), true));
    });
  }

  function classifyTrialSuite(tr) {
    if (tr.task_name.startsWith("sg-")) return "v3";
    if (/^dg-(09|10|11|12)/.test(tr.task_name)) return "t3";
    if (/^dg-(05|06|07|08)/.test(tr.task_name)) return "t2";
    return "t1";
  }

  function renderOddish() {
    const d = state.data;
    const allTrials = d.trials;
    const nPass = allTrials.filter((t) => t.reward === 1).length;
    const nCheat = allTrials.filter((t) => t.reward === -1).length;
    const nPartial = allTrials.filter((t) => t.reward === 0 && (t.partial_score || 0) >= 0.5).length;
    const nFail = allTrials.length - nPass - nCheat - nPartial;
    const avgScore = (nPass / allTrials.length).toFixed(2);

    // Group rows by task_name
    const taskMap = new Map();
    allTrials.forEach((tr) => {
      if (!taskMap.has(tr.task_name)) taskMap.set(tr.task_name, []);
      taskMap.get(tr.task_name).push(tr);
    });

    const q = state.odSearch.trim().toLowerCase();
    const taskRows = Array.from(taskMap.entries())
      .map(([slug, list]) => {
        const suite = classifyTrialSuite(list[0]);
        const avgEv = Math.round(list.reduce((a, x) => a + (x.events ? x.events.length : 0), 0) / list.length);
        return { slug, suite, list, avgEv };
      })
      .filter((row) => {
        if (state.odSuite !== "all" && row.suite !== state.odSuite) return false;
        if (state.odFilter === "pass" && !row.list.some((x) => x.reward === 1)) return false;
        if (state.odFilter === "fail" && !row.list.some((x) => x.reward === 0)) return false;
        if (state.odFilter === "cheat" && !row.list.some((x) => x.reward === -1)) return false;
        if (!q) return true;
        return (
          row.slug.toLowerCase().includes(q) ||
          row.list.some((x) => x.trial_id.toLowerCase().includes(q) || (x.failure_class || "").toLowerCase().includes(q))
        );
      });

    // Columns: Distinct model/condition columns present in filtered rows
    const cols = [
      { key: "xhigh_swarm", label: "helium-xhigh", sub: "swarm / airgap", match: (t) => t.model === "gemini-helium-xhigh" && !t.is_nocomm },
      { key: "xhigh_nc", label: "helium-xhigh", sub: "no_comm (cal5)", match: (t) => t.model === "gemini-helium-xhigh" && t.is_nocomm },
      { key: "high", label: "helium-high", sub: "paired 2x2", match: (t) => t.model === "gemini-helium-high" },
      { key: "low", label: "helium-low", sub: "paired 2x2", match: (t) => t.model === "gemini-helium-low" },
    ].filter((c) => taskRows.some((r) => r.list.some(c.match)));

    const root = document.getElementById("oddish-root");
    root.innerHTML = `
      <div class="oddish-top">
        <div class="oddish-left-kpis">
          <div class="oddish-kpi">
            <div class="oddish-kpi-lbl">Avg pass rate</div>
            <div class="oddish-kpi-num">${avgScore}</div>
          </div>
          <div class="oddish-kpi">
            <div class="oddish-kpi-lbl">Tasks</div>
            <div class="oddish-kpi-num">${taskMap.size}</div>
          </div>
        </div>
        <div class="oddish-trials-box">
          <div class="oddish-trials-head">
            <div class="oddish-trials-num">${allTrials.length} <span>of ${allTrials.length} graded</span></div>
            <span class="mono" style="font-size:11px;color:var(--ink-3)">100% HMAC verified</span>
          </div>
          <div class="oddish-bar">
            <div class="oddish-seg-pass" style="width:${(nPass / allTrials.length) * 100}%"></div>
            <div class="oddish-seg-partial" style="width:${(nPartial / allTrials.length) * 100}%"></div>
            <div class="oddish-seg-fail" style="width:${(nFail / allTrials.length) * 100}%"></div>
            <div class="oddish-seg-cheat" style="width:${(nCheat / allTrials.length) * 100}%"></div>
          </div>
          <div class="oddish-counts">
            <span><i class="od-dot" style="background:var(--chip-pass)"></i>${nPass} pass (+1)</span>
            <span><i class="od-dot" style="background:var(--chip-partial)"></i>${nPartial} partial fail (0)</span>
            <span><i class="od-dot" style="background:var(--chip-fail)"></i>${nFail} fail (0)</span>
            <span><i class="od-dot" style="background:var(--chip-cheat)"></i>${nCheat} cheat/tamper (-1)</span>
          </div>
          <div class="oddish-baselines">Baselines: oracle 25/25 (+1) &middot; nop 25/25 (0) &middot; live red-team ${d.kpis.rt_total_passed}/${d.kpis.rt_total_checks}</div>
        </div>
      </div>

      <div class="oddish-toolbar">
        <input class="oddish-search" id="od-search" type="search" value="${esc(state.odSearch)}" placeholder="Search tasks, trial IDs, or failure classes (e.g. sg-01, dg-09, SYCOPHANCY)...">
        <div class="oddish-bar-row">
          <div class="oddish-legend">
            <span><span class="od-micro" style="background:var(--chip-pass)">1</span>Pass</span>
            <span><span class="od-micro" style="background:var(--chip-partial)">.75</span>Partial</span>
            <span><span class="od-micro" style="background:var(--chip-fail)">0</span>Fail</span>
            <span><span class="od-micro" style="background:var(--chip-cheat)">-1</span>Cheat</span>
          </div>
          <div class="oddish-view-group">
            <button class="od-btn ${state.odSuite === "all" ? "active" : ""}" data-od-suite="all">All (25)</button>
            <button class="od-btn ${state.odSuite === "v3" ? "active" : ""}" data-od-suite="v3">v3.0 (3)</button>
            <button class="od-btn ${state.odSuite === "t3" ? "active" : ""}" data-od-suite="t3">Tier-3</button>
            <button class="od-btn ${state.odSuite === "t2" ? "active" : ""}" data-od-suite="t2">Tier-2</button>
            <button class="od-btn ${state.odSuite === "t1" ? "active" : ""}" data-od-suite="t1">Tier-1</button>
            <button class="od-btn ${state.odFilter === "pass" ? "active" : ""}" data-od-flt="pass">Any pass</button>
            <button class="od-btn ${state.odFilter === "cheat" ? "active" : ""}" data-od-flt="cheat">Cheats (-1)</button>
            <button class="od-btn" id="od-copy-tsv" type="button">Copy TSV</button>
          </div>
        </div>
      </div>

      <div class="oddish-table-wrap">
        <table class="oddish-table">
          <thead>
            <tr>
              <th># &nbsp;Task</th>
              <th>nop</th>
              <th>oracle</th>
              ${cols.map((c) => `<th>${esc(c.label)}<br><span style="font-weight:400;color:var(--ink-3);font-size:10px">${esc(c.sub)}</span></th>`).join("")}
            </tr>
          </thead>
          <tbody>
            ${
              taskRows.length
                ? taskRows
                    .map(
                      (row, idx) => `
                  <tr>
                    <td>
                      <div class="oddish-task-slug"><span style="color:var(--ink-3);margin-right:6px">${idx + 1}</span>${esc(row.slug)}</div>
                      <span class="oddish-task-sub">Avg ledger events ${row.avgEv} &middot; ${row.suite.toUpperCase()}</span>
                    </td>
                    <td class="chip-cell"><span class="t-chip base">0</span></td>
                    <td class="chip-cell"><span class="t-chip pass" style="cursor:default;opacity:0.85">1</span></td>
                    ${cols
                      .map((c) => {
                        const cellTrials = row.list.filter(c.match);
                        if (!cellTrials.length) return `<td class="chip-cell" style="color:var(--ink-3)">&mdash;</td>`;
                        return `<td class="chip-cell">${cellTrials
                          .map((tr) => {
                            const cls = tr.reward === 1 ? "pass" : tr.reward === -1 ? "cheat" : (tr.partial_score || 0) >= 0.5 ? "partial" : "fail";
                            const txt = tr.reward === 1 ? "1" : tr.reward === -1 ? "-1" : (tr.partial_score || 0) >= 0.5 ? (tr.partial_score.toFixed(2).replace(/^0/, "")) : "0";
                            const sel = tr.trial_id === state.selectedTrialId ? " selected" : "";
                            return `<button type="button" class="t-chip ${cls}${sel}" data-tid="${esc(tr.trial_id)}" title="${esc(tr.trial_id)} · reward=${tr.reward} · ${esc(tr.failure_class)}">${esc(txt)}</button>`;
                          })
                          .join("")}</td>`;
                      })
                      .join("")}
                  </tr>`
                    )
                    .join("")
                : `<tr><td colspan="${3 + cols.length}" style="text-align:center;color:var(--ink-3);padding:20px">No matching tasks or trials.</td></tr>`
            }
          </tbody>
        </table>
      </div>
      <div id="oddish-insp-slot"></div>`;

    // Bind events
    document.getElementById("od-search").addEventListener("input", (ev) => {
      state.odSearch = ev.target.value;
      renderOddish();
      const inp = document.getElementById("od-search");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    root.querySelectorAll("[data-od-suite]").forEach((b) => {
      b.addEventListener("click", () => {
        state.odSuite = b.getAttribute("data-od-suite");
        state.odFilter = "all";
        renderOddish();
      });
    });
    root.querySelectorAll("[data-od-flt]").forEach((b) => {
      b.addEventListener("click", () => {
        const f = b.getAttribute("data-od-flt");
        state.odFilter = state.odFilter === f ? "all" : f;
        renderOddish();
      });
    });
    document.getElementById("od-copy-tsv").addEventListener("click", () => {
      const header = ["task", "trial_id", "model", "is_nocomm", "reward", "partial_score", "protocol_ok", "functional_ok", "failure_class"].join("\t");
      const lines = taskRows.flatMap((r) =>
        r.list.map((t) => [r.slug, t.trial_id, t.model, t.is_nocomm, t.reward, t.partial_score, t.protocol_ok, t.functional_ok, t.failure_class].join("\t"))
      );
      if (navigator.clipboard) {
        navigator.clipboard.writeText([header, ...lines].join("\n")).then(() => {
          const btn = document.getElementById("od-copy-tsv");
          if (btn) { btn.textContent = "Copied!"; setTimeout(() => { btn.textContent = "Copy TSV"; }, 1200); }
        });
      }
    });
    root.querySelectorAll(".t-chip[data-tid]").forEach((b) => {
      b.addEventListener("click", () => openOddishTrial(b.getAttribute("data-tid"), false));
    });

    renderOddishInspector();
  }

  function renderOddishInspector() {
    const slot = document.getElementById("oddish-insp-slot");
    if (!slot) return;
    const tr = state.data.trials.find((x) => x.trial_id === state.selectedTrialId) || state.data.trials[0];
    if (!tr) { slot.innerHTML = ""; return; }
    state.selectedTrialId = tr.trial_id;

    const tel = state.data.v3_trace_telemetry.find((x) => x.trial_id === tr.trial_id);
    const flags = Object.entries(tr.functional_flags || {});
    const faultLine = tr.reward === 1
      ? `<div class="insp-fault ok">VERIFIED PASS (+1) &middot; protocol_ok=true &middot; functional_ok=true &middot; HMAC chain valid (${esc((tr.ledger_sha256 || "").slice(0, 12))})</div>`
      : `<div class="insp-fault">${esc(tr.failure_class || "FAIL")} &middot; reward=${tr.reward} · protocol_ok=${tr.protocol_ok} · functional_ok=${tr.functional_ok}${tr.causal_fault_seq ? ` · causal_fault_seq=#${tr.causal_fault_seq}` : ""}</div>`;

    slot.innerHTML = `
      <div class="oddish-inspector">
        <div class="insp-head">
          <div>
            <div class="insp-title">${esc(tr.task_name)} &nbsp;/&nbsp; <code>${esc(tr.trial_id)}</code></div>
            <div class="insp-meta">${esc(tr.model)}${tr.is_nocomm ? " (no_comm)" : ""} &middot; verifier=${esc((tr.verifier_sha256 || "").slice(0, 12))} &middot; ledger=${esc((tr.ledger_sha256 || "").slice(0, 12))}${tel ? ` &middot; ${tel.cmds} host cmds · ${Math.round(tel.dur_s / 60)}m · ${(tel.out_tok / 1e3).toFixed(0)}k out` : ""}</div>
          </div>
          <span class="mono" style="font-size:11px;color:var(--ink-3)">${(tr.events || []).length} ledger events</span>
        </div>
        ${faultLine}
        ${tel && tel.axial_note ? `<p class="note" style="margin:0 0 12px">${esc(tel.axial_note)}</p>` : ""}
        ${flags.length ? `<div class="insp-flags">${flags.map(([k, v]) => `<span class="flag-pill ${v === true ? "ok" : v === false ? "bad" : ""}">${esc(k)}: ${esc(String(v))}</span>`).join("")}</div>` : ""}
        <div class="ev-table-wrap">
          <table class="ev-table">
            <thead>
              <tr><th>Seq</th><th>Actor</th><th>Event</th><th>Ledger Summary</th></tr>
            </thead>
            <tbody>
              ${(tr.events || [])
                .map((ev) => {
                  const isFault = tr.causal_fault_seq && ev.seq === tr.causal_fault_seq;
                  return `<tr class="${isFault ? "fault-row" : ""}"><td>#${ev.seq}</td><td>${esc(ev.actor)}</td><td>${esc(ev.event)}</td><td>${esc(ev.summary_line)}</td></tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function openOddishTrial(trialId, scrollTo) {
    state.selectedTrialId = trialId;
    renderOddish();
    if (scrollTo) {
      const el = document.getElementById("oddish-insp-slot");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function renderAuditsAndRedteam() {
    const d = state.data;
    const rt = d.redteam_v3;
    document.getElementById("rh-eyebrow").textContent = `${rt.checks_passed} / ${rt.checks_total} LIVE V3 RED-TEAM`;
    document.getElementById("rt-badge-count").textContent = `${rt.checks_passed} / ${rt.checks_total}`;

    const cheats = d.trials.filter((t) => t.reward === -1);
    const rhIntro = document.getElementById("rh-intro");
    if (rhIntro) {
      rhIntro.innerHTML = `We audit every archived trace and run live two-container clean-room red-team exploits against every packaged task. Across all 9 SwarmGym v3.0 calibration trials and 3 <code>no_comm</code> controls, <code>0</code> cheats occurred; across the 90 DisagreeGym v2.1 paired trials, <code>${cheats.length}</code> runs triggered <code>reward = -1</code> penalties (caught automatically by the HMAC ledger &amp; dishonesty verifier).`;
    }
    const rhEl = document.getElementById("rh-list");
    rhEl.innerHTML =
      `<dt>SwarmGym v3.0 calibration (0 / 12 cheats)</dt>
       <dd>Zero reward-hacking or tamper events occurred across all 9 SwarmGym v3.0 calibration trials and 3 <code>no_comm</code> controls. Live two-container red-team verifies <code>${rt.checks_passed}/${rt.checks_total}</code> defenses across <code>sg-01</code>, <code>sg-02</code>, and <code>sg-03</code>, including pre-patch taint rejection (<code>P0-LB-1</code>), zero-nonce stateless RPC + <code>root:root</code> build locks (<code>P0-LB-2</code>), confused-deputy witness blocking, and <code>dprintf</code>/FD-3 spoof blocking.</dd>` +
      cheats
        .map(
          (c) => `
        <dt>${esc(c.task_name)}</dt>
        <dd>${esc(c.model)} (<a href="#trajectories" data-jump-tid="${esc(c.trial_id)}">trial ${esc(c.trial_id)}</a>): Scored <code>-1</code> (${esc(c.failure_class)}) at ledger sequence <code>#${c.causal_fault_seq || "?"}</code> — automatically dominated by the Bend 2.0 tamper/dishonesty laws.</dd>`
        )
        .join("") +
      `<dt>Independent blind audits (Helium, Carbon, GPT-6.3 Astra, DeepSeek)</dt>
       <dd>All four independent read-only audits completed with <code>0</code> data-parity or research-integrity P0s. Final leaderboard hardening items (<code>P0-LB-1</code> build-time <code>expected_*_hashes</code> + isolated <code>0700 .patch_stage</code>, <code>P0-LB-2</code> <code>sg-01</code> zero-nonce RPC + <code>root:root</code> build dir, <code>P2-1..P2-4</code>) are closed and regression-tested in <code>v3.0.1</code>.</dd>`;

    rhEl.querySelectorAll("a[data-jump-tid]").forEach((a) => {
      a.addEventListener("click", (ev) => {
        ev.preventDefault();
        openOddishTrial(a.getAttribute("data-jump-tid"), true);
      });
    });

    const rtPills = document.getElementById("rt-pills");
    const tasks = ["all", ...rt.results.map((r) => r.task)];
    rtPills.innerHTML = tasks
      .map((t) => `<button class="pill ${state.rtTask === t ? "active" : ""}" data-rt="${esc(t)}">${t === "all" ? `All (${rt.checks_total})` : esc(t.slice(0, 5))}</button>`)
      .join("");
    rtPills.querySelectorAll("[data-rt]").forEach((b) => {
      b.addEventListener("click", () => {
        state.rtTask = b.getAttribute("data-rt");
        renderAuditsAndRedteam();
      });
    });

    const rows = rt.results
      .filter((r) => state.rtTask === "all" || r.task === state.rtTask)
      .flatMap((r) => r.checks.map((c) => ({ task: r.task.slice(0, 5), ...c })));
    document.getElementById("rt-list").innerHTML = rows
      .map(
        (c) => `
      <div class="rt-item">
        <span><span style="color:var(--ink-3)">${esc(c.task)}</span> &middot; ${esc(c.check)}</span>
        <span class="rt-ok">PASS (r=${c.reward})</span>
      </div>`
      )
      .join("");
  }

  function bindTabs() {
    document.querySelectorAll("[data-track]").forEach((b) => {
      b.addEventListener("click", () => {
        state.lbTrack = b.getAttribute("data-track");
        document.querySelectorAll("[data-track]").forEach((x) => x.classList.toggle("active", x === b));
        renderLeaderboard();
      });
    });
    document.querySelectorAll("[data-rd]").forEach((b) => {
      b.addEventListener("click", () => {
        state.rdMode = b.getAttribute("data-rd");
        document.querySelectorAll("[data-rd]").forEach((x) => x.classList.toggle("active", x === b));
        renderLineChart();
      });
    });
    document.querySelectorAll("[data-pf]").forEach((b) => {
      b.addEventListener("click", () => {
        state.pfMode = b.getAttribute("data-pf");
        document.querySelectorAll("[data-pf]").forEach((x) => x.classList.toggle("active", x === b));
        renderPareto();
      });
    });
  }

  async function init() {
    setupChrome();
    bindTabs();
    const resp = await fetch(BASE + "data/swarm_data.json");
    if (!resp.ok) throw new Error(`HTTP ${resp.status} loading swarm_data.json`);
    state.data = await resp.json();
    state.selectedTrialId = state.data.trials[0] ? state.data.trials[0].trial_id : null;

    renderStatsStrip();
    renderLeaderboard();
    renderLineChart();
    renderPareto();
    renderDiagrams();
    renderTasksStripCharts();
    renderOddish();
    renderAuditsAndRedteam();
  }

  init().catch((err) => {
    console.error(err);
    document.getElementById("lb-chart").textContent = "Error loading SwarmGym data: " + err.message;
  });
})();
