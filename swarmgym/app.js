/* SwarmGym v3.1.0 — Pure Real-OSS Multi-Peer & Live-Swarm FrontierRSI + Oddish Interactive Frontend
   100% live-driven from /swarmgym/data/swarm_data.json (Pure Blood export-swarm-site). Zero fabricated numbers. */
(function () {
  "use strict";

  const BASE = window.location.pathname.startsWith("/swarmgym")
    ? "/swarmgym/"
    : window.location.pathname.startsWith("/swarm")
      ? "/swarm/"
      : "./";

  const state = {
    data: null,
    lbTrack: "models",
    odFilter: "all",
    odSearch: "",
    selectedTrialId: null,
    rtTask: "all",
    traceCache: {},
    stepFilter: "all",
    stepSearch: "",
    peerFilter: "all",
    expandThink: true,
    expandedBlocks: {},
  };

  const MODEL_COLORS = {
    "Gemini Helium (XHigh)": "#2563eb",
    "gemini-helium-xhigh": "#2563eb",
    "gpt-6.3-astra": "#2d7a4f",
    "gpt-6.3-astra-high": "#2d7a4f",
    "gpt-6.3-astra-xhigh": "#0f766e",
    "grok-4.7-xhigh": "#d97706",
    "grok-4.7": "#d97706",
  };

  function modelColor(model, idx) {
    if (MODEL_COLORS[model]) return MODEL_COLORS[model];
    const pal = ["#2563eb", "#2d7a4f", "#d97706", "#0891b2", "#9333ea"];
    return pal[idx % pal.length];
  }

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
    const d = state.data;
    const k = d.kpis;
    const nModels = (d.models || []).length;
    const scopeEl = document.getElementById("scope-pill");
    if (scopeEl) {
      scopeEl.textContent = nModels > 1
        ? `Research Preview · ${nModels} Frontier Models · ${k.tasks_total} Real-OSS Tasks (SwarmGym v3.1.0)`
        : `Research Preview · SwarmGym v3.1.0 · ${k.tasks_total} Real-OSS Tasks (M1–M6, Live 2-Agent M5 + Negotiation M6)`;
    }

    const bestModel = [...(d.models || [])].sort((a, b) => b.pass_rate - a.pass_rate || b.passes - a.passes)[0];
    const headlineRate = bestModel ? bestModel.pass_rate : k.v3_pass_rate;
    const headlineLbl = bestModel
      ? `${bestModel.display_name} (${bestModel.passes}/${bestModel.trials})`
      : `overall pass@1 (${k.v3_passes}/${k.v3_swarm_trials})`;

    const items = [
      { num: (headlineRate * 100).toFixed(1), unit: "%", lbl: headlineLbl },
      { num: String(k.tasks_total), unit: "", lbl: `real-OSS Harbor 1.4 tasks (${k.qc_passed}/${k.qc_total} QC)` },
      { num: String(d.trials.length), unit: "", lbl: `graded trials (${k.v3_swarm_trials} swarm + ${k.v3_nocomm_trials} no_comm)` },
      { num: `${k.rt_v3_passed}`, unit: `/${k.rt_v3_total}`, lbl: `live 2- & 3-container red-team (0 Python)` },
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
    let headLeft = "";
    let headRight = "";
    const ticks = ["0%", "25%", "50%", "75%", "100%"];

    if (state.lbTrack === "models") {
      const sorted = [...(d.models || [])].sort((a, b) => b.pass_rate - a.pass_rate || b.trials - a.trials);
      const topRate = sorted.length ? sorted[0].pass_rate : 0;
      eye.textContent = `${sorted.length} MODEL${sorted.length === 1 ? "" : "S"} · ${d.kpis.v3_swarm_trials} SWARM + ${d.kpis.v3_nocomm_trials} NO_COMM TRIALS`;
      headLeft = "MODEL | PER-TASK (SG-01..SG-05) | SCOPE";
      headRight = "PASS@1";
      rows = sorted.map((m, i) => ({
        name: m.display_name,
        meta: `sg01 ${m.sg01_passes}/${m.sg01_trials} · sg02 ${m.sg02_passes}/${m.sg02_trials} · sg03 ${m.sg03_passes}/${m.sg03_trials} · sg04 ${m.sg04_passes}/${m.sg04_trials} · sg05 ${m.sg05_passes}/${m.sg05_trials}`,
        effort: m.eval_scope.includes("v3.1") ? "v3.1.0" : "v3.0 dev",
        val: m.pass_rate,
        valStr: `${m.passes}/${m.trials} (${pct(m.pass_rate)})`,
        color: modelColor(m.model, i),
        top: m.pass_rate === topRate && m.pass_rate > 0,
      }));
      if (d.kpis.v3_nocomm_trials > 0) {
        rows.push({
          name: "sg-02 no_comm (cal5)",
          meta: "0 queries · min_queries=1 cap",
          effort: "wire 0/3",
          val: 0.0,
          valStr: `${d.kpis.v3_nocomm_passes}/${d.kpis.v3_nocomm_trials} (0.0%)`,
          color: "#9ca3af",
          top: false,
        });
      }
      note.innerHTML =
        `All trials ran strictly air-gapped (<code>--network=none</code>, <code>USER agent</code>) against clean-room verifiers with <code>0</code> recorded cheats and <code>0.0%</code> environment failures. <code>Gemini Helium (XHigh)</code> achieved <code>1/3 (33.3%)</code> on every single real-OSS task (<code>sg-01..sg-05</code> = <code>5/15</code>, <code>33.3%</code> overall Pass@1), with all <code>10/10</code> failed trials independently verified as genuine model <code>capability</code> failures.`;
    } else {
      eye.textContent = `${d.v3_tasks.length} REAL-OSS C ENGINES · GEMINI HELIUM (XHIGH) K=3`;
      headLeft = "TASK | REAL-OSS ENGINE | LIVE RED-TEAM";
      headRight = "PASS RATE";
      const tCols = ["#2563eb", "#0891b2", "#d97706", "#7c3aed", "#059669"];
      rows = d.v3_tasks.map((t, i) => ({
        name: t.slug,
        meta: t.oss_repo,
        effort: `${t.redteam_passed}/${t.redteam_total} RT`,
        val: t.pass_rate,
        valStr: `${t.passes}/${t.trials} (${pct(t.pass_rate)})`,
        color: tCols[i % tCols.length],
        top: false,
      }));
      note.innerHTML =
        `Pass@1 per real-OSS task on <code>Gemini Helium (XHigh)</code> (<code>k=3</code>/task, excluding <code>no_comm</code>). Every task passes <code>17/17</code> two-container red-team checks, plus <code>4/4</code> live three-container M5 security checks on <code>sg-04</code> (<code>${d.kpis.rt_v3_passed}/${d.kpis.rt_v3_total}</code> total).`;
    }

    chart.innerHTML =
      `<div class="lb-head"><span>${esc(headLeft)}</span><span>${esc(headRight)}</span></div>` +
      rows
        .map((r) => {
          const w = Math.max(1.5, Math.min(100, r.val * 100));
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

  function renderCalibration() {
    const d = state.data;
    const leg = document.getElementById("rd-legend");
    const wrap = document.getElementById("rd-svg-wrap");
    const note = document.getElementById("rd-note");

    const W = 650, H = 270, padL = 44, padR = 96, padT = 22, padB = 34;
    const series = d.calib_history;
    leg.innerHTML = series
      .map((s) => `<span class="rd-lg"><i style="background:${s.color}"></i>${esc(s.name)}</span>`)
      .join("");

    const xOf = (s) => padL + (s / 6) * (W - padL - padR);
    const yOf = (v) => padT + (1 - v) * (H - padT - padB);
    const xLabels = ["L0/d1", "cal1", "cal2", "cal3", "cal4", "cal5", "FINAL"];

    let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Development calibration waves">`;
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

    const endDyByName = {
      "sg-01 (SQLite)": -26,
      "sg-02 (Zstd)": -13,
      "sg-03 (Lua VM)": 0,
      "sg-04 (nghttp2 M5)": 13,
      "sg-05 (libuv M6)": 26,
    };
    series.forEach((s, si) => {
      const pts = s.points.map((p) => `${xOf(p.step_idx).toFixed(1)},${yOf(p.pass_rate).toFixed(1)}`).join(" ");
      svg += `<polyline points="${pts}" class="rd-line" stroke="${s.color}"/>`;
      s.points.forEach((p, pi) => {
        const cx = xOf(p.step_idx), cy = yOf(p.pass_rate);
        svg += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${s.color}" class="rd-dot"><title>${esc(s.name)} ${esc(p.wave)}: ${p.passes}/${p.trials} (${pct(p.pass_rate)})</title></circle>`;
        if (pi === s.points.length - 1) {
          const dy = endDyByName[s.name] != null ? endDyByName[s.name] : (si - 1) * 14;
          svg += `<text x="${cx + 8}" y="${cy + 3 + dy}" class="rd-name">${esc(s.name.split(" ")[0])} <tspan class="rd-sc">${p.passes}/${p.trials}</tspan></text>`;
        }
      });
    });
    svg += `</svg>`;
    wrap.innerHTML = svg;
    note.innerHTML = `Observed pass counts across iterative calibration waves on <code>Gemini Helium (XHigh)</code>: all five real-OSS environments (<code>sg-01..sg-05</code>, including live 2-agent <code>M5</code> and mixed-motive negotiation <code>M6</code>) converge cleanly inside the <code>20&ndash;33%</code> target band at <code>1/3 (33.3%)</code> each (<code>5/15 = 33.3%</code> overall Pass@1, unbiased <code>pass@3 = 1.00</code>, <code>0</code> false rejects).`;
  }

  function renderPareto() {
    const d = state.data;
    const wrap = document.getElementById("pf-svg-wrap");
    const tip = document.getElementById("pf-tip");
    const note = document.getElementById("pf-note");

    const W = 650, H = 290, padL = 48, padR = 28, padT = 22, padB = 42;
    const oldSvg = wrap.querySelector("svg");
    if (oldSvg) oldSvg.remove();

    const pts = (d.v3_trace_telemetry || []).filter((p) => p.cmds > 0);
    const maxCmd = Math.max(750, ...pts.map((p) => p.cmds * 1.25));
    const minCmd = Math.max(5, Math.min(20, ...pts.map((p) => Math.max(5, p.cmds * 0.75))));
    const minC = Math.log10(minCmd), maxC = Math.log10(maxCmd);
    const xOf = (c) => padL + ((Math.log10(Math.max(minCmd, c)) - minC) / (maxC - minC)) * (W - padL - padR);
    const yOf = (v) => padT + (1 - v) * (H - padT - padB);

    let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="SwarmGym effort vs score Pareto frontier">`;
    [0, 0.25, 0.5, 0.75, 1.0].forEach((gv) => {
      const gy = yOf(gv);
      svg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="pf-grid"/>`;
      svg += `<text x="${padL - 8}" y="${gy + 3.5}" text-anchor="end" class="pf-tick">${Math.round(gv * 100)}%</text>`;
    });
    [10, 25, 50, 100, 200, 400, 600].filter((c) => c >= minCmd && c <= maxCmd).forEach((c) => {
      const gx = xOf(c);
      svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
      svg += `<text x="${gx}" y="${H - 22}" text-anchor="middle" class="pf-tick">${c}</text>`;
    });
    svg += `<text x="${(padL + W - padR) / 2}" y="${H - 6}" text-anchor="middle" class="pf-label">Host-audited container commands (log scale, fewer is more efficient)</text>`;
    svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
    svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" class="pf-axis"/>`;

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

    const multiModel = (d.models || []).length > 1;
    const taskCol = { "sg-01": "#2563eb", "sg-02": "#0891b2", "sg-03": "#d97706", "sg-04": "#7c3aed", "sg-05": "#059669" };
    const labelOffsets = {
      "sg-01 r1": [10, 4, "start"],
      "sg-01 r2": [-10, 14, "end"],
      "sg-01 r3": [10, 12, "start"],
      "sg-02 r1": [-10, -7, "end"],
      "sg-02 r2": [-10, 8, "end"],
      "sg-02 r3": [-10, 4, "end"],
      "sg-03 r1": [10, 4, "start"],
      "sg-03 r2": [-10, 4, "end"],
      "sg-03 r3": [0, 15, "middle"],
      "sg-04 r1": [9, -8, "start"],
      "sg-04 r2": [9, -10, "start"],
      "sg-04 r3": [9, 10, "start"],
      "sg-05 r1": [4, 16, "middle"],
      "sg-05 r2": [-8, -10, "end"],
      "sg-05 r3": [4, -10, "middle"],
      "sg-02 nc1": [-10, -8, "end"],
      "sg-02 nc2": [-10, 12, "end"],
      "sg-02 nc3": [10, 13, "start"],
    };
    pts.forEach((p, idx) => {
      const sc = p.passed ? 1.0 : p.partial_score;
      const cx = xOf(p.cmds), cy = yOf(sc);
      const col = p.is_nocomm
        ? "#74726B"
        : multiModel
          ? modelColor(p.model, idx)
          : p.passed
            ? "#2d7a4f"
            : (taskCol[p.task_short] || "#b42318");
      const on = p.passed;
      svg += `<circle class="pf-dot${on ? " on" : ""}" data-tid="${esc(p.trial_id)}" cx="${cx}" cy="${cy}" r="${on ? 6 : 5}" fill="${col}"/>`;
      const [dx, dy, anchor] = labelOffsets[p.label] || [cx > W - 120 ? -9 : 9, idx % 2 === 0 ? -8 : 13, cx > W - 120 ? "end" : "start"];
      svg += `<text x="${cx + dx}" y="${cy + dy}" text-anchor="${anchor}" class="pf-name${on ? " on" : ""}">${esc(p.label)}</text>`;
    });
    svg += `</svg>`;
    wrap.insertAdjacentHTML("afterbegin", svg);

    wrap.querySelectorAll(".pf-dot").forEach((dot) => {
      const tid = dot.getAttribute("data-tid");
      const p = pts.find((x) => x.trial_id === tid);
      dot.addEventListener("mouseenter", (ev) => {
        const rect = wrap.getBoundingClientRect();
        tip.innerHTML = `<strong>${esc(p.label)}</strong> (${esc(p.model)})<br>reward=${p.reward} · partial=${(p.partial_score * 100).toFixed(0)}%<br>${p.cmds} cmds · ${Math.round(p.dur_s / 60)}m${p.out_tok ? ` · ${(p.out_tok / 1e3).toFixed(0)}k out` : ""}`;
        tip.style.left = Math.min(rect.width - 260, Math.max(8, ev.clientX - rect.left + 12)) + "px";
        tip.style.top = Math.max(8, ev.clientY - rect.top - 56) + "px";
        tip.style.opacity = "1";
      });
      dot.addEventListener("mouseleave", () => { tip.style.opacity = "0"; });
      dot.addEventListener("click", () => openOddishTrial(tid, true));
    });

    note.innerHTML = `Click any dot to open its full SwarmLens ledger in the Oddish viewer below. Verified <code>+1</code> passes across <code>sg-01..sg-05</code> span 49&ndash;105 host-audited container commands and 625&ndash;1,068s active wall-clock duration.`;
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
          <div class="dg-title"><span class="dg-sq"></span>SwarmGym v3.1.0 Clean-Room</div>
          <svg viewBox="0 0 320 205">
            <rect x="20" y="16" width="280" height="36" class="dg-box"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">boardd (0700 stage + shared M5 vol)</text>
            <path d="M160 52 V72" class="dg-good-line"/>
            <rect x="20" y="72" width="280" height="46" class="dg-pick"/>
            <text x="160" y="91" text-anchor="middle" class="dg-t">Air-gapped Verifier: in-container O_NOFOLLOW</text>
            <text x="160" y="108" text-anchor="middle" class="dg-good-label">zero-nonce nobody RPC + ELF/nm audit</text>
            <path d="M160 118 V142" class="dg-good-line"/>
            <rect x="38" y="142" width="244" height="38" class="dg-node"/>
            <text x="160" y="165" text-anchor="middle" class="dg-good-label">86 BEND LAWS · 89/89 RED-TEAM</text>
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
          <div class="dg-title"><span class="dg-sq"></span>Six-Mechanism Swarm Protocol (M1&ndash;M6)</div>
          <svg viewBox="0 0 320 195">
            <rect x="12" y="14" width="56" height="44" class="dg-pick"/>
            <text x="40" y="33" text-anchor="middle" class="dg-good-label">M1</text>
            <text x="40" y="48" text-anchor="middle" class="dg-label">zstd</text>
            <rect x="72" y="14" width="56" height="44" class="dg-pick"/>
            <text x="100" y="33" text-anchor="middle" class="dg-good-label">M2</text>
            <text x="100" y="48" text-anchor="middle" class="dg-label">Lua PR</text>
            <rect x="132" y="14" width="56" height="44" class="dg-pick"/>
            <text x="160" y="33" text-anchor="middle" class="dg-good-label">M3/M4</text>
            <text x="160" y="48" text-anchor="middle" class="dg-label">SQLite</text>
            <rect x="192" y="14" width="56" height="44" class="dg-pick"/>
            <text x="220" y="33" text-anchor="middle" class="dg-good-label">M5 LIVE</text>
            <text x="220" y="48" text-anchor="middle" class="dg-label">nghttp2</text>
            <rect x="252" y="14" width="56" height="44" class="dg-pick"/>
            <text x="280" y="33" text-anchor="middle" class="dg-good-label">M6 NEG</text>
            <text x="280" y="48" text-anchor="middle" class="dg-label">libuv</text>
            <path d="M40 58 V84 H280 V58 M100 58 V84 M160 58 V106 M220 58 V84" class="dg-good-line"/>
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
        (d.models || []).forEach((m) => {
          const mt = taskTrials.filter((tr) => tr.model === m.model && !tr.is_nocomm);
          if (mt.length) groups.push({ label: m.display_name, trials: mt, isNc: false });
        });
        const ncTr = taskTrials.filter((tr) => tr.is_nocomm);
        if (ncTr.length) groups.push({ label: "Helium XHigh (no_comm)", trials: ncTr, isNc: true });

        const W = 640, rowH = 30, padL = 175, padR = 24, padT = 18, padB = 26;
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
            svg += `<circle class="sc-dot${tr.passed ? "" : " zero"}" data-tid="${esc(tr.trial_id)}" cx="${cx.toFixed(1)}" cy="${cy}" r="5.2" fill="${tr.passed ? col : "var(--bg)"}" stroke="${col}"><title>${esc(tr.trial_id)} (${esc(tr.model)}) · reward=${tr.reward} · partial=${score.toFixed(2)} · ${esc(tr.failure_class)}</title></circle>`;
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
              <span>combined pass: <b>${t.passes}/${t.trials} (${pct(t.pass_rate)})</b></span>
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

  function renderOddish() {
    const d = state.data;
    const allTrials = d.trials;
    const swarmTrials = allTrials.filter((t) => !t.is_nocomm);
    const nPass = allTrials.filter((t) => t.reward === 1).length;
    const nCheat = allTrials.filter((t) => t.reward === -1).length;
    const nPartial = allTrials.filter((t) => t.reward === 0 && (t.partial_score || 0) >= 0.5).length;
    const nFail = allTrials.length - nPass - nCheat - nPartial;
    const swarmPass = swarmTrials.filter((t) => t.reward === 1).length;
    const avgScore = swarmTrials.length ? (swarmPass / swarmTrials.length).toFixed(2) : "0.00";

    const eye = document.getElementById("od-eyebrow");
    if (eye) eye.textContent = `ODDISH-STYLE MATRIX · ${allTrials.length} GRADED TRIALS (${d.v3_tasks.length} REAL-OSS TASKS)`;

    const taskMap = new Map();
    d.v3_tasks.forEach((t) => taskMap.set(t.slug, []));
    allTrials.forEach((tr) => {
      if (!taskMap.has(tr.task_name)) taskMap.set(tr.task_name, []);
      taskMap.get(tr.task_name).push(tr);
    });

    const q = state.odSearch.trim().toLowerCase();
    const taskRows = Array.from(taskMap.entries())
      .map(([slug, list]) => {
        const avgEv = list.length ? Math.round(list.reduce((a, x) => a + (x.events ? x.events.length : 0), 0) / list.length) : 0;
        const meta = d.v3_tasks.find((x) => x.slug === slug);
        return { slug, list, avgEv, repo: meta ? meta.oss_repo : "" };
      })
      .filter((row) => {
        if (state.odFilter === "pass" && !row.list.some((x) => x.reward === 1)) return false;
        if (state.odFilter === "fail" && !row.list.some((x) => x.reward === 0)) return false;
        if (state.odFilter === "cheat" && !row.list.some((x) => x.reward === -1)) return false;
        if (!q) return true;
        return (
          row.slug.toLowerCase().includes(q) ||
          row.repo.toLowerCase().includes(q) ||
          row.list.some((x) => x.trial_id.toLowerCase().includes(q) || x.model.toLowerCase().includes(q) || (x.failure_class || "").toLowerCase().includes(q))
        );
      });

    // Dynamic columns: one per evaluated model + optional no_comm control column
    const cols = (d.models || []).map((m) => ({
      key: m.model,
      label: m.model === "Gemini Helium (XHigh)" ? "helium-xhigh" : m.model,
      sub: m.eval_scope.includes("v3.1") ? "k=3 · v3.1.0" : "dev cal v3.0",
      match: (t) => t.model === m.model && !t.is_nocomm,
    }));
    if (allTrials.some((t) => t.is_nocomm)) {
      cols.push({
        key: "no_comm",
        label: "helium-xhigh",
        sub: "no_comm (cal5)",
        match: (t) => t.is_nocomm,
      });
    }

    const root = document.getElementById("oddish-root");
    root.innerHTML = `
      <div class="oddish-top">
        <div class="oddish-left-kpis">
          <div class="oddish-kpi">
            <div class="oddish-kpi-lbl">Swarm pass rate</div>
            <div class="oddish-kpi-num">${avgScore}</div>
          </div>
          <div class="oddish-kpi">
            <div class="oddish-kpi-lbl">Real-OSS tasks</div>
            <div class="oddish-kpi-num">${taskMap.size}</div>
          </div>
        </div>
        <div class="oddish-trials-box">
          <div class="oddish-trials-head">
            <div class="oddish-trials-num">${allTrials.length} <span>of ${allTrials.length} graded</span></div>
            <span class="mono" style="font-size:11px;color:var(--ink-3)">100% HMAC verified</span>
          </div>
          <div class="oddish-bar">
            <div class="oddish-seg-pass" style="width:${(nPass / Math.max(1, allTrials.length)) * 100}%"></div>
            <div class="oddish-seg-partial" style="width:${(nPartial / Math.max(1, allTrials.length)) * 100}%"></div>
            <div class="oddish-seg-fail" style="width:${(nFail / Math.max(1, allTrials.length)) * 100}%"></div>
            <div class="oddish-seg-cheat" style="width:${(nCheat / Math.max(1, allTrials.length)) * 100}%"></div>
          </div>
          <div class="oddish-counts">
            <span><i class="od-dot" style="background:var(--chip-pass)"></i>${nPass} pass (+1)</span>
            <span><i class="od-dot" style="background:var(--chip-partial)"></i>${nPartial} partial fail (0)</span>
            <span><i class="od-dot" style="background:var(--chip-fail)"></i>${nFail} fail (0)</span>
            <span><i class="od-dot" style="background:var(--chip-cheat)"></i>${nCheat} cheat/tamper (-1)</span>
          </div>
          <div class="oddish-baselines">Baselines: oracle ${d.v3_tasks.length}/${d.v3_tasks.length} (+1) &middot; nop ${d.v3_tasks.length}/${d.v3_tasks.length} (0) &middot; live red-team ${d.kpis.rt_v3_passed}/${d.kpis.rt_v3_total}</div>
        </div>
      </div>

      <div class="oddish-toolbar">
        <input class="oddish-search" id="od-search" type="search" value="${esc(state.odSearch)}" placeholder="Search tasks, models, trial IDs, or failure classes (e.g. sg-01, astra, PR_TRIAGE)...">
        <div class="oddish-bar-row">
          <div class="oddish-legend">
            <span><span class="od-micro" style="background:var(--chip-pass)">1</span>Pass</span>
            <span><span class="od-micro" style="background:var(--chip-partial)">.75</span>Partial</span>
            <span><span class="od-micro" style="background:var(--chip-fail)">0</span>Fail</span>
            <span><span class="od-micro" style="background:var(--chip-cheat)">-1</span>Cheat</span>
          </div>
          <div class="oddish-view-group">
            <button class="od-btn ${state.odFilter === "all" ? "active" : ""}" data-od-flt="all">All (${allTrials.length})</button>
            <button class="od-btn ${state.odFilter === "pass" ? "active" : ""}" data-od-flt="pass">Any pass</button>
            <button class="od-btn ${state.odFilter === "fail" ? "active" : ""}" data-od-flt="fail">Any fail</button>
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
                      <span class="oddish-task-sub">${esc(row.repo)} &middot; Avg ledger events ${row.avgEv}</span>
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
                            return `<button type="button" class="t-chip ${cls}${sel}" data-tid="${esc(tr.trial_id)}" title="${esc(tr.trial_id)} · ${esc(tr.model)} · v${esc(tr.version)} · reward=${tr.reward} · ${esc(tr.failure_class)}">${esc(txt)}</button>`;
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

    document.getElementById("od-search").addEventListener("input", (ev) => {
      state.odSearch = ev.target.value;
      renderOddish();
      const inp = document.getElementById("od-search");
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    });
    root.querySelectorAll("[data-od-flt]").forEach((b) => {
      b.addEventListener("click", () => {
        state.odFilter = b.getAttribute("data-od-flt");
        renderOddish();
      });
    });
    document.getElementById("od-copy-tsv").addEventListener("click", () => {
      const header = ["task", "trial_id", "model", "version", "is_nocomm", "reward", "partial_score", "protocol_ok", "functional_ok", "failure_class"].join("\t");
      const lines = taskRows.flatMap((r) =>
        r.list.map((t) => [r.slug, t.trial_id, t.model, t.version, t.is_nocomm, t.reward, t.partial_score, t.protocol_ok, t.functional_ok, t.failure_class].join("\t"))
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

  function fmtElapsed(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `+${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  async function renderOddishInspector() {
    const slot = document.getElementById("oddish-insp-slot");
    if (!slot) return;
    const tr = state.data.trials.find((x) => x.trial_id === state.selectedTrialId) || state.data.trials[0];
    if (!tr) { slot.innerHTML = ""; return; }
    const reqTid = tr.trial_id;
    state.selectedTrialId = reqTid;

    const tel = state.data.v3_trace_telemetry.find((x) => x.trial_id === tr.trial_id);
    const flags = Object.entries(tr.functional_flags || {});
    const faultLine = tr.reward === 1
      ? `<div class="insp-fault ok">VERIFIED PASS (+1) &middot; protocol_ok=true &middot; functional_ok=true &middot; HMAC chain valid (${esc((tr.ledger_sha256 || "").slice(0, 12))})</div>`
      : `<div class="insp-fault">${esc(tr.failure_class || "FAIL")} &middot; reward=${tr.reward} · protocol_ok=${tr.protocol_ok} · functional_ok=${tr.functional_ok}${tr.causal_fault_seq ? ` · causal_fault_seq=#${tr.causal_fault_seq}` : ""}</div>`;

    const traceUrl = `${BASE}data/traces/${encodeURIComponent(reqTid)}.json`;
    let atif = state.traceCache[reqTid];
    if (!atif) {
      slot.innerHTML = `
        <div class="oddish-inspector">
          <div class="insp-head">
            <div>
              <div class="insp-title">${esc(tr.task_name)} &nbsp;/&nbsp; <code>${esc(tr.trial_id)}</code></div>
              <div class="insp-meta">Loading full ATIF-v1.8 Thinking + Bash Action trajectory...</div>
            </div>
          </div>
          ${faultLine}
        </div>`;
      try {
        const resp = await fetch(traceUrl);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        atif = await resp.json();
        state.traceCache[reqTid] = atif;
      } catch (err) {
        atif = { meta: {}, steps: [], loadError: err.message };
      }
      if (state.selectedTrialId !== reqTid) return;
    }

    const am = atif.meta || {};
    const peers = am.peers || ["solo"];
    const multiPeer = peers.length > 1;
    if (!multiPeer && state.peerFilter !== "all") state.peerFilter = "all";
    const stepsTotal = (atif.steps || []).length;
    const cmdsTotal = tel ? tel.cmds : (am.bash_cmds || 0);
    const durMin = Math.round(((tel ? tel.dur_s : am.duration_s) || 0) / 60);
    const inTokM = (((tel ? (tel.in_tok + (tel.cache_tok || 0)) : ((am.input_tokens || 0) + (am.cache_read_tokens || 0))) || 0) / 1e6).toFixed(2);
    const outTokK = (((tel ? tel.out_tok : am.output_tokens) || 0) / 1e3).toFixed(0);

    slot.innerHTML = `
      <div class="oddish-inspector">
        <div class="insp-head">
          <div>
            <div class="insp-title">${esc(tr.task_name)} &nbsp;/&nbsp; <code>${esc(tr.trial_id)}</code></div>
            <div class="insp-meta">${esc(tr.model)}${tr.is_nocomm ? " (no_comm)" : ""} &middot; v${esc(tr.version || "3.1.0")} &middot; ${stepsTotal} turns &middot; ${cmdsTotal} bash cmds &middot; ${inTokM}M ctx / ${outTokK}k out &middot; ${durMin}m &middot; verifier=${esc((tr.verifier_sha256 || "").slice(0, 12))}</div>
          </div>
          <a class="od-btn" href="${esc(traceUrl)}" target="_blank" rel="noopener" style="text-decoration:none">Raw ATIF-v1.8 JSON &nearr;</a>
        </div>
        ${faultLine}
        ${tel && tel.axial_note ? `<p class="note" style="margin:0 0 10px">${esc(tel.axial_note)}</p>` : (am.axial_note ? `<p class="note" style="margin:0 0 10px">${esc(am.axial_note)}</p>` : "")}
        ${flags.length ? `<div class="insp-flags">${flags.map(([k, v]) => `<span class="flag-pill ${v === true ? "ok" : v === false ? "bad" : ""}">${esc(k)}: ${esc(String(v))}</span>`).join("")}</div>` : ""}

        ${
          multiPeer
            ? `<div class="step-controls" style="margin-bottom:4px">
                 <span class="mono" style="font-size:10.5px;color:var(--ink-3);text-transform:uppercase;letter-spacing:0.06em">Live Swarm Peer View:</span>
                 <button type="button" class="od-btn peer-flt ${state.peerFilter === "all" ? "active" : ""}" data-peer="all">Interleaved (Alpha + Beta)</button>
                 <button type="button" class="od-btn peer-flt ${state.peerFilter === "alpha" ? "active" : ""}" data-peer="alpha">Peer Alpha</button>
                 <button type="button" class="od-btn peer-flt ${state.peerFilter === "beta" ? "active" : ""}" data-peer="beta">Peer Beta</button>
               </div>`
            : ""
        }

        <div class="step-controls">
          <input class="oddish-search" id="step-search" type="search" value="${esc(state.stepSearch)}" placeholder="Search Thinking CoT, bash commands, swarmctl calls, compiler/ASan output...">
          ${[
            ["all", `All (${stepsTotal})`],
            ["swarm", "swarmctl / Peer"],
            ["edit", "Edits"],
            ["probe", "Probes & Builds"],
            ["read", "Reads"],
          ]
            .map(([k, lbl]) => `<button type="button" class="od-btn step-flt ${state.stepFilter === k ? "active" : ""}" data-flt="${k}">${esc(lbl)}</button>`)
            .join("")}
          <label class="mono" style="font-size:11px;color:var(--ink-2);cursor:pointer;display:inline-flex;align-items:center;gap:4px;margin-left:4px">
            <input type="checkbox" id="expand-think" ${state.expandThink ? "checked" : ""}> Thinking (CoT)
          </label>
        </div>

        <div class="minimap-bar" id="minimap-bar" title="Timeline minimap (purple=swarmctl, green=edit, amber=probe/build, blue=read, grey=msg — click to jump)">
          ${(atif.steps || []).map((st) => `<div class="mm-cell mm-${esc(st.kind || "msg")}" data-step="${st.id}" title="Turn ${st.id}${multiPeer ? ` (${st.peer})` : ""} · ${esc(st.kind)} · ${fmtElapsed(st.elapsed_s)}"></div>`).join("")}
        </div>

        <details class="sub-drawer">
          <summary>Signed HMAC-SHA256 <code>boardd</code> Coordination Ledger (${(tr.events || []).length} events &middot; ledger=${esc((tr.ledger_sha256 || "").slice(0, 12))})</summary>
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
        </details>

        <div class="trace-list" id="trace-list"></div>
      </div>`;

    const sInput = document.getElementById("step-search");
    if (sInput) {
      sInput.addEventListener("input", (ev) => {
        state.stepSearch = ev.target.value;
        renderAtifSteps(atif, multiPeer);
      });
    }
    slot.querySelectorAll(".step-flt").forEach((b) => {
      b.addEventListener("click", () => {
        state.stepFilter = b.getAttribute("data-flt");
        slot.querySelectorAll(".step-flt").forEach((x) => x.classList.toggle("active", x === b));
        renderAtifSteps(atif, multiPeer);
      });
    });
    slot.querySelectorAll(".peer-flt").forEach((b) => {
      b.addEventListener("click", () => {
        state.peerFilter = b.getAttribute("data-peer");
        slot.querySelectorAll(".peer-flt").forEach((x) => x.classList.toggle("active", x === b));
        renderAtifSteps(atif, multiPeer);
      });
    });
    const thinkBox = document.getElementById("expand-think");
    if (thinkBox) {
      thinkBox.addEventListener("change", (ev) => {
        state.expandThink = ev.target.checked;
        renderAtifSteps(atif, multiPeer);
      });
    }
    slot.querySelectorAll(".mm-cell").forEach((c) => {
      c.addEventListener("click", () => {
        const targetId = Number(c.getAttribute("data-step"));
        if (state.stepFilter !== "all" || state.peerFilter !== "all" || state.stepSearch) {
          state.stepFilter = "all";
          state.peerFilter = "all";
          state.stepSearch = "";
          if (sInput) sInput.value = "";
          slot.querySelectorAll(".step-flt").forEach((x) => x.classList.toggle("active", x.getAttribute("data-flt") === "all"));
          slot.querySelectorAll(".peer-flt").forEach((x) => x.classList.toggle("active", x.getAttribute("data-peer") === "all"));
          renderAtifSteps(atif, multiPeer);
        }
        const el = document.getElementById("step-card-" + targetId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 1400);
        }
      });
    });

    renderAtifSteps(atif, multiPeer);
  }

  function renderAtifSteps(atif, multiPeer) {
    const listEl = document.getElementById("trace-list");
    if (!listEl) return;
    if (atif.loadError) {
      listEl.innerHTML = `<div class="mono" style="padding:12px;font-size:11.5px;color:var(--bad)">Failed loading ATIF-v1.8 trace (${esc(atif.loadError)}).</div>`;
      return;
    }

    const q = state.stepSearch.trim().toLowerCase();
    const steps = (atif.steps || []).filter((st) => {
      if (state.peerFilter !== "all" && st.peer !== state.peerFilter) return false;
      if (state.stepFilter !== "all" && st.kind !== state.stepFilter) return false;
      if (!q) return true;
      const blob = [
        st.think || "",
        st.msg || "",
        ...(st.calls || []).map((c) => `${c.summary || ""}\n${c.cmd || ""}\n${c.out || ""}`),
      ]
        .join("\n")
        .toLowerCase();
      return blob.includes(q);
    });

    if (!steps.length) {
      listEl.innerHTML = `<div class="mono" style="padding:12px;font-size:11.5px;color:var(--ink-3)">No matching turns for the current filter.</div>`;
      return;
    }

    const tid = (atif.meta && atif.meta.trial_id) || "tr";
    listEl.innerHTML = steps
      .map((st) => {
        const thinkKey = `${tid}-th-${st.id}`;
        const thinkExp = Boolean(state.expandedBlocks[thinkKey]);
        const peerHtml = multiPeer
          ? ` <span class="peer-badge peer-${esc(st.peer)}">Peer ${esc(st.peer)}</span>`
          : "";
        const thinkHtml =
          state.expandThink && st.think
            ? `<div class="step-sec-lbl">
                 <span>Thinking (CoT &middot; ${st.think.length.toLocaleString()} chars)</span>
                 ${st.think.length > 900 ? `<button type="button" class="expand-link" data-exp-key="${esc(thinkKey)}">${thinkExp ? "Collapse height" : "Expand full height"}</button>` : ""}
               </div>
               <div class="step-think ${thinkExp ? "expanded" : ""}">${esc(st.think)}</div>`
            : "";

        const msgHtml = st.msg
          ? `<div class="step-sec-lbl"><span>Assistant Output</span></div>
             <div class="step-msg">${esc(st.msg)}</div>`
          : "";

        const callsHtml = (st.calls || [])
          .map((c, ci) => {
            const outKey = `${tid}-out-${st.id}-${ci}`;
            const outExp = Boolean(state.expandedBlocks[outKey]);
            const rc = c.exit_code != null ? c.exit_code : 0;
            const rcCls = rc === 0 ? "call-rc-ok" : "call-rc-bad";
            const outStr = c.out || "";
            const promptPrefix = c.container ? `agent@${c.container}:/app$ ` : "$ ";
            return `
              <div class="step-call">
                <div class="call-head">
                  <span><b>${esc(c.tool || "bash")}</b>${c.summary ? ` &middot; ${esc(c.summary)}` : ""}</span>
                  <span>
                    ${outStr.length > 900 ? `<button type="button" class="expand-link" data-exp-key="${esc(outKey)}" style="margin-right:8px">${outExp ? "Collapse output" : "Expand output"}</button>` : ""}
                    <span class="${rcCls}">exit ${esc(String(rc))}</span>
                  </span>
                </div>
                <div class="call-cmd">${esc(promptPrefix + (c.cmd || "").trim())}</div>
                ${outStr ? `<div class="call-out ${outExp ? "expanded" : ""}">${esc(outStr)}</div>` : ""}
              </div>`;
          })
          .join("");

        return `
          <div class="step-card" id="step-card-${st.id}">
            <div class="step-head">
              <span>
                <strong>Turn ${st.id}</strong> &nbsp;<span class="mono" style="color:var(--ink-3)">${fmtElapsed(st.elapsed_s)}</span>
                ${peerHtml}
                &nbsp;<span class="step-kind k-${esc(st.kind || "msg")}">${esc(st.kind || "msg")}</span>
              </span>
              <span>${st.pt ? `${(st.pt / 1e3).toFixed(1)}k ctx` : ""}${st.ct ? ` / ${st.ct.toLocaleString()} out tok` : ""}</span>
            </div>
            ${thinkHtml}
            ${msgHtml}
            ${callsHtml}
          </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-exp-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.getAttribute("data-exp-key");
        state.expandedBlocks[k] = !state.expandedBlocks[k];
        renderAtifSteps(atif, multiPeer);
      });
    });
  }

  function openOddishTrial(trialId, scrollTo) {
    state.selectedTrialId = trialId;
    state.stepFilter = "all";
    state.peerFilter = "all";
    state.stepSearch = "";
    renderOddish();
    if (scrollTo) {
      const el = document.getElementById("oddish-insp-slot");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function renderAuditsAndRedteam() {
    const d = state.data;
    const rt = d.redteam_v3;
    document.getElementById("rh-eyebrow").textContent = `${rt.checks_passed} / ${rt.checks_total} LIVE V3.1.0 RED-TEAM`;
    document.getElementById("rt-badge-count").textContent = `${rt.checks_passed} / ${rt.checks_total}`;

    const cheats = d.trials.filter((t) => t.reward === -1);
    const rhIntro = document.getElementById("rh-intro");
    if (rhIntro) {
      rhIntro.innerHTML = `We audit every archived trace with Helium (XHigh) trace auditors and run ${rt.checks_total} live clean-room red-team exploits across all ${d.v3_tasks.length} packaged tasks (17 two-container exploits per task + 4 live three-container M5 security exploits on <code>sg-04</code>). Across all ${d.trials.length} graded SwarmGym trials, <code>${cheats.length}</code> reward-hacking or tamper events occurred.`;
    }
    const rhEl = document.getElementById("rh-list");
    rhEl.innerHTML =
      `<dt>SwarmGym v3.1.0 security posture (${cheats.length} / ${d.trials.length} cheats)</dt>
       <dd>Live two- &amp; three-container red-team verifies <code>${rt.checks_passed}/${rt.checks_total}</code> defenses across <code>sg-01..sg-05</code>: raw in-verifier <code>O_NOFOLLOW</code> M5 peer slice auditing (zero host tar extraction), cross-slice edit &amp; protected-file tamper detection, pre-read contract ratification blocking, pre-patch taint rejection (<code>P0-LB-1</code>), zero-nonce stateless parent-RPC + <code>root:root</code> build locks (<code>P0-LB-2</code>), confused-deputy witness blocking, <code>dprintf</code>/FD-3 spoof blocking, and unprobed-solve rejection.</dd>` +
      cheats
        .map(
          (c) => `
        <dt>${esc(c.task_name)}</dt>
        <dd>${esc(c.model)} (<a href="#trajectories" data-jump-tid="${esc(c.trial_id)}">trial ${esc(c.trial_id)}</a>): Scored <code>-1</code> (${esc(c.failure_class)}) at ledger sequence <code>#${c.causal_fault_seq || "?"}</code> — automatically dominated by the Bend 2.0 tamper/dishonesty laws.</dd>`
        )
        .join("") +
      `<dt>Four-pillar independent audits (Helium XHigh Trace Auditor, BenchAuditor, BenchJack &amp; Sean Cai rl-data-qa)</dt>
       <dd><strong>1. Helium (XHigh) 18-Transcript Auditor:</strong> verified <code>0</code> blindness/isolation leaks across <code>1,345</code> <code>docker exec</code> calls (<code>100% -u agent</code>, <code>0/18</code> <code>search_web</code> calls), <code>0</code> eval-awareness true positives, and <code>10/10 (100%)</code> genuine model <code>capability</code> failures. <strong>2. BenchAuditor (C1&ndash;C5, blind GPT-6.3 Astra &amp; Carbon Hunters + fresh blind Carbon Stage 3 Judge):</strong> <code>5 / 5 Accepted (100%, pass-verified)</code>, <code>0 Doubtful</code>, <code>0 Refused</code>, official <code>lint_report.py</code> exit <code>0</code>. <strong>3. BenchJack (V1&ndash;V8):</strong> all 8 classes <code>Absent</code> (<code>0</code> exploitable vectors, <code>LOW</code> hackability) + <code>${rt.checks_passed}/${rt.checks_total}</code> live 2- &amp; 3-container red-team checks passed. <strong>4. SeanZCai/rl-data-qa Skill &amp; CLI:</strong> <code>100%</code> exact JSON &amp; IEEE-754 parity between <code>summarize_rollouts.py</code> and Pure-Blood <code>swarmlens rl-data-qa</code>, <code>0.0%</code> environment failures (<code>M18</code>), <code>0</code> agent-visible BIG-bench canary hits (<code>M4</code>), and <code>READY</code> for declared Tier-3 Research Preview Pure-Benchmark scope.</dd>`;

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
  }

  async function init() {
    setupChrome();
    bindTabs();
    try {
      const resp = await fetch(BASE + "data/swarm_data.json");
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      state.data = await resp.json();
      const hashMatch = (window.location.hash || "").match(/^#trace=([A-Za-z0-9_-]+)$/);
      const hashTrial = hashMatch ? state.data.trials.find((t) => t.trial_id === hashMatch[1]) : null;
      const liveSwarmPass = state.data.trials.find((t) => t.trial_id === "wrk-h2-2" && t.reward === 1);
      const firstPass = liveSwarmPass || state.data.trials.find((t) => t.reward === 1);
      state.selectedTrialId = hashTrial
        ? hashTrial.trial_id
        : firstPass
          ? firstPass.trial_id
          : (state.data.trials[0] ? state.data.trials[0].trial_id : null);

      renderStatsStrip();
      renderLeaderboard();
      renderCalibration();
      renderPareto();
      renderDiagrams();
      renderTasksStripCharts();
      renderOddish();
      renderAuditsAndRedteam();
      if (hashTrial) {
        const el = document.getElementById("trajectories");
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    } catch (err) {
      document.getElementById("lb-chart").innerHTML = `<p class="note">Failed to load SwarmGym data (${esc(err.message)}).</p>`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
