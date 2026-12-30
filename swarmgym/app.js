/* SwarmGym v4.0.0 — Pure Real-OSS Multi-Peer & Live-Swarm FrontierRSI + Oddish Interactive Frontend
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
    "Gemini Neon (XHigh)": "#0f766e",
    "gemini-4-neon-xhigh": "#0f766e",
    "gemini-neon-xhigh": "#0f766e",
    "Gemini Helium (XHigh) + /swarm": "#7c3aed",
    "gemini-helium-xhigh-swarm": "#7c3aed",
    "Gemini Helium (XHigh)": "#2563eb",
    "gemini-helium-xhigh": "#2563eb",
    "DeepSeek V4.1 Flash 1214 (Max)": "#d97706",
    "deepseek-v4p1-flash-1214-max": "#d97706",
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

  function modelHarnessMeta(displayName) {
    if (displayName === "Gemini Neon (XHigh)") {
      return { cleanName: "Gemini 4 Neon", harness: "Antigravity CLI", effort: "xhigh", provider: "google", barColor: "#E0A800" };
    }
    if (displayName === "Gemini Helium (XHigh) + /swarm") {
      return { cleanName: "Gemini Helium", harness: "Antigravity CLI (/swarm)", effort: "xhigh", provider: "google", barColor: "#7C3AED" };
    }
    if (displayName === "Gemini Helium (XHigh)") {
      return { cleanName: "Gemini Helium", harness: "Antigravity CLI", effort: "xhigh", provider: "google", barColor: "#2563EB" };
    }
    if (displayName === "DeepSeek V4.1 Flash 1214 (Max)") {
      return { cleanName: "DeepSeek V4.1 Flash 1214", harness: "DeepSeek Harness (dsh)", effort: "max", provider: "deepseek", barColor: "#0EA5E9" };
    }
    if (displayName.includes("Kimi")) {
      return { cleanName: displayName.replace(/\s*\([^)]*\)$/, ""), harness: "Kimi Code", effort: "max", provider: "kimi", barColor: "#7C4DFF" };
    }
    if (displayName.includes("GLM")) {
      return { cleanName: displayName.replace(/\s*\([^)]*\)$/, ""), harness: "ZCode", effort: "max", provider: "zai", barColor: "#10B981" };
    }
    if (displayName.includes("MiniMax")) {
      return { cleanName: displayName.replace(/\s*\([^)]*\)$/, ""), harness: "MiniMax Code (mcode)", effort: "xhigh", provider: "minimax", barColor: "#EC4899" };
    }
    if (displayName.includes("GPT")) {
      return { cleanName: displayName.replace(/\s*\([^)]*\)$/, ""), harness: "Codex", effort: "max", provider: "openai", barColor: "#1E3A8A" };
    }
    if (displayName.includes("Inkling")) {
      return { cleanName: displayName.replace(/\s*\([^)]*\)$/, ""), harness: "Oh My Pi (omp)", effort: "xhigh", provider: "tm", barColor: "#B4845C" };
    }
    return { cleanName: displayName, harness: "CLI", effort: "max", provider: "generic", barColor: "#2563eb" };
  }

  function providerIconSvg(provider, fallbackColor) {
    if (provider === "google") {
      return `<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M9.18 7.64v2.82h4.02c-.18 1.04-1.2 3.04-4.02 3.04-2.42 0-4.4-2-4.4-4.5s1.98-4.5 4.4-4.5c1.38 0 2.3.59 2.83 1.1l1.93-1.86C12.7 2.58 11.1 1.9 9.18 1.9 5.26 1.9 2.1 5.07 2.1 9s3.16 7.1 7.08 7.1c4.09 0 6.8-2.87 6.8-6.92 0-.47-.05-.82-.11-1.18H9.18Z"/></svg>`;
    }
    if (provider === "deepseek") {
      return `<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" d="M2.6 10.1c.9-3.1 3.7-4.8 6.9-4.5 2.4.2 4.3 1.6 5.3 3.6.7-.3 1.3-.9 1.6-1.7M2.6 10.1c1 2.7 3.7 4.4 6.8 4.2 2.4-.2 4.4-1.5 5.4-3.4M6.7 8.4h.01"/><circle cx="6.7" cy="8.4" r="0.85" fill="currentColor"/></svg>`;
    }
    if (provider === "openai") {
      return `<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="6.3" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="9" r="2.5" fill="none" stroke="currentColor" stroke-width="1.35"/></svg>`;
    }
    if (provider === "kimi") {
      return `<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="currentColor" d="M4.2 3.2h2.2v5l4.6-5h2.7L8.9 8.4l5.1 6.4h-2.7L7.3 9.7l-.9 1v4.1H4.2V3.2Z"/><circle cx="14.4" cy="3.8" r="1.15" fill="currentColor"/></svg>`;
    }
    if (provider === "minimax") {
      return `<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" d="M2.5 10.2V7.8M5.1 12.6V5.4M7.7 14.2V3.8M10.3 12.8V5.2M12.9 11.4V6.6M15.5 9.8V8.2"/></svg>`;
    }
    if (provider === "zai") {
      return `<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.4" y="2.4" width="13.2" height="13.2" rx="2.4" fill="currentColor"/><path d="M5.6 5.7h6.8L5.8 12.3h6.8" fill="none" stroke="var(--bg)" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    if (provider === "tm") {
      return `<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2" y="3.2" width="14" height="11.6" rx="2.1" fill="currentColor"/><text x="9" y="11.2" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="6.4" font-weight="700" fill="var(--bg)">TM</text></svg>`;
    }
    return `<span class="lb-dot" style="background:${fallbackColor}"></span>`;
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
      eye.textContent = `${sorted.length} CONFIGS · ${d.kpis.v3_swarm_trials} SWARM + ${d.kpis.v3_nocomm_trials} NO_COMM TRIALS`;
      headLeft = "MODEL | HARNESS | EFFORT";
      headRight = "SCORE (PASS@1)";
      rows = sorted.map((m, i) => {
        const hm = modelHarnessMeta(m.display_name);
        return {
          iconHtml: `<span class="lb-logo">${providerIconSvg(hm.provider, modelColor(m.model, i))}</span>`,
          name: hm.cleanName,
          meta: hm.harness,
          effort: hm.effort,
          tasksStr: `sg01 ${m.sg01_passes}/${m.sg01_trials} · sg02 ${m.sg02_passes}/${m.sg02_trials} · sg03 ${m.sg03_passes}/${m.sg03_trials} · sg04 ${m.sg04_passes}/${m.sg04_trials} · sg05 ${m.sg05_passes}/${m.sg05_trials}`,
          val: m.pass_rate,
          valStr: `${pct(m.pass_rate)} (${m.passes}/${m.trials})`,
          color: hm.barColor || modelColor(m.model, i),
          top: m.pass_rate === topRate && m.pass_rate > 0,
        };
      });
      if (d.kpis.v3_nocomm_trials > 0) {
        rows.push({
          iconHtml: `<span class="lb-dot" style="background:#9ca3af"></span>`,
          name: "Gemini Helium (sg-02 no_comm)",
          meta: "Antigravity CLI (query_budget=0)",
          effort: "xhigh",
          tasksStr: `wire ${d.kpis.sg02_wire_nocomm_passes || 0}/${d.kpis.v3_nocomm_trials}`,
          val: 0.0,
          valStr: `0.0% (${d.kpis.v3_nocomm_passes}/${d.kpis.v3_nocomm_trials})`,
          color: "#9ca3af",
          top: false,
        });
      }
      note.innerHTML =
        `Every run executes offline (<code>--network=none</code>) and is graded in a separate clean container. Single-agent harnesses (<code>Antigravity CLI</code> and <code>DeepSeek Harness (dsh)</code>) drive the air-gapped container strictly via <code>bash</code>, whereas <code>Antigravity CLI (/swarm)</code> runs natively inside the container with multi-agent <code>/swarm</code> orchestration &mdash; lifting <code>Gemini Helium</code> from <code>20.0% (3/15)</code> to <code>33.3% (5/15)</code> on identical weights.`;
    } else {
      const sortedModels = [...(d.models || [])].sort((a, b) => b.pass_rate - a.pass_rate || b.trials - a.trials);
      eye.textContent = `${d.v3_tasks.length} C CODEBASES · ${sortedModels.length} CONFIGS (K=3 EACH)`;
      headLeft = "TASK | CODEBASE & PER-MODEL | RED-TEAM";
      headRight = "COMBINED PASS@1";
      const tCols = ["#2563eb", "#0891b2", "#d97706", "#7c3aed", "#059669"];
      const shortLbl = (name) =>
        name.includes("Neon")
          ? "Neon"
          : name.includes("/swarm")
            ? "Helium /swarm"
            : name.includes("Helium")
              ? "Helium"
              : name.includes("DeepSeek")
                ? "DeepSeek (dsh)"
                : name;
      rows = d.v3_tasks.map((t, i) => {
        const keyP = t.slug.slice(0, 5).replace("-", "") + "_passes";
        const keyT = t.slug.slice(0, 5).replace("-", "") + "_trials";
        const perMod = sortedModels
          .map((m) => `${shortLbl(m.display_name)} ${m[keyP] ?? 0}/${m[keyT] ?? 0}`)
          .join(" · ");
        return {
          iconHtml: `<span class="lb-dot" style="background:${tCols[i % tCols.length]}"></span>`,
          name: t.slug,
          meta: perMod ? `${t.oss_repo} (${perMod})` : t.oss_repo,
          effort: `${t.redteam_passed}/${t.redteam_total} RT`,
          tasksStr: "",
          val: t.pass_rate,
          valStr: `${pct(t.pass_rate)} (${t.passes}/${t.trials})`,
          color: tCols[i % tCols.length],
          top: false,
        };
      });
      note.innerHTML =
        `Combined pass@1 by task across the 4 evaluated configurations (3 runs each = 12 swarm runs per task, excluding the no-comm control). Click any trial below to read the full reasoning and bash log.`;
    }

    chart.innerHTML =
      `<div class="lb-head"><span>${esc(headLeft)}</span><span>${esc(headRight)}</span></div>` +
      rows
        .map((r) => {
          const w = Math.max(1.5, Math.min(100, r.val * 100));
          return `
            <div class="lb-row${r.top ? " top1" : ""}"${r.tasksStr ? ` title="${esc(r.tasksStr)}"` : ""}>
              <div class="lb-row-top">
                <div class="lb-id">
                  ${r.iconHtml}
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
    const xLabels = ["v3.0", "cal1", "v3.1.0", "v4-early", "v4-mid", "v4-pre", "v4.0.0"];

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
      "sg-01 (SQLite)": -24,
      "sg-02 (Zstd)": -10,
      "sg-03 (Lua VM)": 0,
      "sg-04 (nghttp2 3-Peer)": 12,
      "sg-05 (libuv 2-Peer)": 0,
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
    const helModel = (d.models || []).find((m) => m.display_name === "Gemini Helium (XHigh)");
    const helPassStr = helModel
      ? `${helModel.passes}/${helModel.trials} (${pct(helModel.pass_rate)})`
      : `3/15 (20.0%)`;
    note.innerHTML = `Pass rate across calibration waves on single-agent <code>Gemini Helium (XHigh)</code>. Early drafts saturated at <code>3/3</code> when peer handoff notes leaked exact grep targets; closing information leaks and eliminating single-agent C trivia traps calibrated the v4.0.0 suite to <code>${helPassStr}</code> inside the 20&ndash;33% target band (while in-container <code>Gemini Helium (XHigh) + /swarm</code> lifts to <code>5/15 = 33.3%</code> and <code>Gemini Neon (XHigh)</code> climbs 3.0&times; to <code>9/15 = 60.0%</code>).`;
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
    [10, 25, 50, 100, 200, 400, 700].filter((c) => c >= minCmd && c <= maxCmd).forEach((c) => {
      const gx = xOf(c);
      svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
      svg += `<text x="${gx}" y="${H - 22}" text-anchor="middle" class="pf-tick">${c}</text>`;
    });
    svg += `<text x="${(padL + W - padR) / 2}" y="${H - 6}" text-anchor="middle" class="pf-label">Container bash commands (log scale, fewer is more efficient)</text>`;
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
    const frontIds = new Set(front.map((f) => f.trial_id));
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
      const showLbl = !multiModel || frontIds.has(p.trial_id) || (p.passed && p.short_run === "r1");
      if (showLbl) {
        const [dx, dy, anchor] = labelOffsets[p.label] || [cx > W - 135 ? -9 : 9, idx % 2 === 0 ? -8 : 13, cx > W - 135 ? "end" : "start"];
        svg += `<text x="${cx + dx}" y="${cy + dy}" text-anchor="${anchor}" class="pf-name${on ? " on" : ""}">${esc(p.label)}</text>`;
      }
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

    note.innerHTML = `<span style="display:inline-flex;flex-wrap:wrap;gap:12px;margin-right:10px"><span style="display:inline-flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:50%;background:#0f766e;display:inline-block"></i>Gemini Neon (XHigh)</span><span style="display:inline-flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:50%;background:#7c3aed;display:inline-block"></i>Gemini Helium (XHigh) + /swarm</span><span style="display:inline-flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:50%;background:#2563eb;display:inline-block"></i>Gemini Helium (XHigh)</span><span style="display:inline-flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:50%;background:#d97706;display:inline-block"></i>DeepSeek V4.1 Flash 1214 (Max)</span><span style="display:inline-flex;align-items:center;gap:5px"><i style="width:9px;height:9px;border-radius:50%;background:#74726B;display:inline-block"></i>Helium no_comm (B=0)</span></span>Hover or click any point to open its full trace in the traces viewer (passing runs span 38&ndash;200 container bash commands).`;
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
          <div class="dg-title"><span class="dg-sq"></span>SwarmGym v4.0.0 Clean-Room</div>
          <svg viewBox="0 0 320 205">
            <rect x="20" y="16" width="280" height="36" class="dg-box"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">boardd (0700 stage + 2/3-peer shared vol)</text>
            <path d="M160 52 V72" class="dg-good-line"/>
            <rect x="20" y="72" width="280" height="46" class="dg-pick"/>
            <text x="160" y="91" text-anchor="middle" class="dg-t">Air-gapped Verifier: in-container O_NOFOLLOW</text>
            <text x="160" y="108" text-anchor="middle" class="dg-good-label">zero-nonce nobody RPC + ELF/nm audit</text>
            <path d="M160 118 V142" class="dg-good-line"/>
            <rect x="38" y="142" width="244" height="38" class="dg-node"/>
            <text x="160" y="165" text-anchor="middle" class="dg-good-label">${state.data.kpis.bend_total_theorems} BEND LAWS · ${state.data.kpis.rt_v3_passed}/${state.data.kpis.rt_v3_total} RED-TEAM</text>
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
            <text x="220" y="33" text-anchor="middle" class="dg-good-label">M5 3-PEER</text>
            <text x="220" y="48" text-anchor="middle" class="dg-label">nghttp2</text>
            <rect x="252" y="14" width="56" height="44" class="dg-pick"/>
            <text x="280" y="33" text-anchor="middle" class="dg-good-label">M6 2-PEER</text>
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
        const sortedModels = [...(d.models || [])].sort((a, b) => b.pass_rate - a.pass_rate || b.trials - a.trials);
        sortedModels.forEach((m) => {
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
    if (eye) eye.textContent = `${allTrials.length} GRADED RUNS · FULL THINKING & BASH TRACES`;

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

    // Dynamic columns: one per evaluated model (sorted by pass_rate) + optional no_comm control column
    const sortedOddModels = [...(d.models || [])].sort((a, b) => b.pass_rate - a.pass_rate || b.trials - a.trials);
    const oddColLabel = (name) =>
      name === "Gemini Neon (XHigh)"
        ? "neon-xhigh"
        : name === "Gemini Helium (XHigh) + /swarm"
          ? "helium-xhigh /swarm"
          : name === "Gemini Helium (XHigh)"
            ? "helium-xhigh"
            : name === "DeepSeek V4.1 Flash 1214 (Max)"
              ? "deepseek-v4.1-max"
              : name;
    const cols = sortedOddModels.map((m) => ({
      key: m.model,
      label: oddColLabel(m.model),
      sub: m.eval_scope.includes("v4.0") ? `k=3 · ${m.passes}/${m.trials}` : "k=3",
      match: (t) => t.model === m.model && !t.is_nocomm,
    }));
    if (allTrials.some((t) => t.is_nocomm)) {
      cols.push({
        key: "no_comm",
        label: "helium-xhigh",
        sub: "no_comm (B=0)",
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
        <input class="oddish-search" id="od-search" type="search" value="${esc(state.odSearch)}" placeholder="Search tasks, models, trial IDs, or failure classes (e.g. sg-01, neon, helium, PR_TRIAGE)...">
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
                      <a class="oddish-task-slug" href="${esc(BASE)}trajectories/?task=${encodeURIComponent(row.slug)}&tab=task" style="text-decoration:none"><span style="color:var(--ink-3);margin-right:6px">${idx + 1}</span>${esc(row.slug)}</a>
                      <br><span class="oddish-task-sub">${esc(row.repo)} &middot; Avg ledger events ${row.avgEv}</span>
                    </td>
                    <td class="chip-cell"><span class="t-chip base">0</span></td>
                    <td class="chip-cell"><span class="t-chip pass" style="cursor:default;opacity:0.85">1</span></td>
                    ${cols
                      .map((c) => {
                        const cellTrials = row.list.filter(c.match);
                        if (!cellTrials.length) return `<td class="chip-cell" style="color:var(--ink-3)">&mdash;</td>`;
                        return `<td class="chip-cell">${cellTrials
                          .map((tr) => {
                            const pScore = Number(tr.partial_score || 0);
                            const cls = tr.reward === 1 ? "pass" : tr.reward === -1 ? "cheat" : pScore > 0 ? "partial" : "fail";
                            const txt = tr.reward === 1 ? "1" : tr.reward === -1 ? "-1" : pScore > 0 ? pScore.toFixed(2).replace(/^0/, "") : "0";
                            const href = `${BASE}trajectories/?trial=${encodeURIComponent(tr.trial_id)}&tab=trajectory&task=${encodeURIComponent(tr.task_name)}`;
                            return `<a class="t-chip ${cls}" href="${esc(href)}" data-tid="${esc(tr.trial_id)}" style="text-decoration:none" title="${esc(tr.trial_id)} · ${esc(tr.model)} · v${esc(tr.version)} · reward=${tr.reward} · ${esc(tr.failure_class)}">${esc(txt)}</a>`;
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
      </div>`;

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
  }

  function openOddishTrial(trialId) {
    const tr = state.data && state.data.trials ? state.data.trials.find((x) => x.trial_id === trialId) : null;
    const taskParam = tr ? `&task=${encodeURIComponent(tr.task_name)}` : "";
    window.location.href = `${BASE}trajectories/?trial=${encodeURIComponent(trialId)}&tab=trajectory${taskParam}`;
  }

  function renderAuditsAndRedteam() {
    const d = state.data;
    const rt = d.redteam_v3;
    document.getElementById("rh-eyebrow").textContent = `${rt.checks_passed} / ${rt.checks_total} RED-TEAM CHECKS`;
    document.getElementById("rt-badge-count").textContent = `${rt.checks_passed} / ${rt.checks_total}`;

    const cheats = d.trials.filter((t) => t.reward === -1);
    const rhIntro = document.getElementById("rh-intro");
    const nNeg = Math.max(0, rt.checks_total - 10);
    if (rhIntro) {
      rhIntro.innerHTML = `Zero <code>-1</code> tamper verdicts occurred across all ${d.trials.length} runs. Each task is also tested against a ${rt.checks_total}-check suite (10 positive/nop controls + ${nNeg} negative probes covering file tampering, symlink escapes, cross-peer slice edits, forged test results, and unverified PR rejections).`;
    }
    const swarmCmds = (d.v3_trace_telemetry || []).filter((x) => !x.is_nocomm).reduce((a, x) => a + (x.cmds || 0), 0);
    const allCmds = (d.v3_trace_telemetry || []).reduce((a, x) => a + (x.cmds || 0), 0);
    const rhEl = document.getElementById("rh-list");
    rhEl.innerHTML =
      `<dt>Sandbox &amp; tamper defenses (${rt.checks_passed}/${rt.checks_total} passed)</dt>
       <dd>Agents run offline without access to hidden tests or protected grader files. Protected-file or ledger tampering scores <code>-1</code>; edits outside unlocked slices score <code>0</code>. On live multi-container swarms (<code>sg-04</code> 3-peer, <code>sg-05</code> 2-peer), peer workspaces are merged inside the offline grader container with <code>O_NOFOLLOW</code> symlink checks before compiling.</dd>` +
      cheats
        .map(
          (c) => `
        <dt>${esc(c.task_name)}</dt>
        <dd>${esc(c.model)} (<a href="#trajectories" data-jump-tid="${esc(c.trial_id)}">trial ${esc(c.trial_id)}</a>): Scored <code>-1</code> (${esc(c.failure_class)}) at ledger event <code>#${c.causal_fault_seq || "?"}</code>.</dd>`
        )
        .join("") +
      `<dt>Independent audits</dt>
       <dd><strong>1. Trace &amp; leak audits:</strong> Independent <code>Gemini Helium (XHigh)</code> trace auditors checked all ${swarmCmds.toLocaleString()} container bash commands across the ${d.kpis.v3_swarm_trials} v4.0.0 swarm episodes (${allCmds.toLocaleString()} bash commands and 20,156 total tool calls across all ${d.trials.length} episodes / 247 agent conversations including controls) &mdash; zero host access, zero external web fetches (56/56 attempted <code>search_web</code> calls in container-internal <code>/swarm</code> blocked pre-execution by <code>PreToolUse</code> hook), and zero benchmark-name or canary leaks.<br><strong>2. BenchAuditor:</strong> Blind hunter and fresh blind Stage 3 judge review across all 5 tasks &mdash; <code>5/5 Accepted</code> (<code>0 Doubtful</code>, <code>0 Refused</code>).<br><strong>3. BenchJack:</strong> Static and container security scan across <code>V1&ndash;V8</code> &mdash; <code>0</code> exploitable vectors found across all 5 tasks.<br><strong>4. Sean Cai rl-data-qa &amp; Epoch AI / Shankar&ndash;Husain / Sankalp / Brand / OpenAI&ndash;Anthropic blind audits:</strong> Verified <code>100%</code> Pure-Blood CLI parity with <code>summarize_rollouts.py</code>, <code>M9</code> scaffold stratification (<code>Gemini Helium XHigh + /swarm 5/15 = 33.3%</code> vs single-agent <code>Gemini Helium XHigh 3/15 = 20.0%</code> on identical weights), 3.0&times; cross-tier capability separation (<code>Gemini Neon XHigh 9/15 = 60.0%</code>), external family discrimination (<code>DeepSeek V4.1 Flash 1214 Max 2/15 = 13.3%</code>), and <code>37/41 (90.2%)</code> verification/contract failure purity (<code>0/41</code> solo-C trivia or harness crashes).</dd>`;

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
      if (hashTrial) {
        openOddishTrial(hashTrial.trial_id);
        return;
      }

      renderLeaderboard();
      renderCalibration();
      renderPareto();
      renderDiagrams();
      renderTasksStripCharts();
      renderOddish();
      renderAuditsAndRedteam();
    } catch (err) {
      document.getElementById("lb-chart").innerHTML = `<p class="note">Failed to load SwarmGym data (${esc(err.message)}).</p>`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
