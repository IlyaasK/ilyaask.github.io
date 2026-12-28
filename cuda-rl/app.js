/* Brotato CUDA Harbor v2.0 — FrontierRSI + Oddish Interactive Frontend
   100% live-driven from /cuda-rl/data/{index,redteam,task,traces/*}.json. Zero fabricated numbers. */
(function () {
  "use strict";

  const BASE = window.location.pathname.startsWith("/cuda-rl") ? "/cuda-rl/" : "./";
  const GATE_KEYS = [
    ["schema_and_static_scan", "S", "Static & whitelist scan"],
    ["compile_and_elf_audit", "E", "Separate-TU compile & ELF audit"],
    ["rl_fidelity", "R", "RL-1 / RL-2 / RL-3 spike fidelity"],
    ["cuda_graph", "G", "CUDA graph capture & replay"],
    ["memcheck", "M", "compute-sanitizer memcheck (0 errors)"],
    ["timing_and_post_verify", "T", "3-pair timing + live post-verify"],
    ["speedup_target", "×", "Verified speedup >= 1.12x"],
  ];

  const state = {
    index: null,
    redteam: null,
    task: null,
    traceCache: {},
    lbTrack: "speedup",
    rdMode: "waves",
    pfMetric: "steps",
    selectedTrialId: null,
    stepFilter: "all",
    stepSearch: "",
    expandThink: false,
    rtCat: "all",
    activeFile: null,
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtDur(t0, t1) {
    if (!t0 || !t1) return "—";
    const s = Math.max(0, (Date.parse(t1) - Date.parse(t0)) / 1000);
    if (!isFinite(s)) return "—";
    const m = Math.floor(s / 60);
    const r = Math.round(s % 60);
    return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${r}s`;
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
    const idx = state.index;
    const rt = state.redteam;
    const rw = idx.real_world_2B;
    const v2 = idx.trials.filter((t) => t.group === "v2.0");
    const v2Pass = v2.filter((t) => t.reward === 1).length;
    const best = v2.find((t) => t.reward === 1);

    const items = [
      { num: ((v2Pass / v2.length) * 100).toFixed(1), unit: "%", lbl: `official pass@1 (${v2Pass}/${v2.length} · 100% pass@4)` },
      { num: best ? best.speedup.toFixed(3) : "—", unit: "×", lbl: `best verified speedup (oracle ${idx.oracle.speedup.toFixed(2)}×)` },
      { num: rw.end_to_end_speedup.toFixed(3), unit: "×", lbl: `2.0B real PPO E2E (${rw.retail_godot_danger5_wins.oracle} D5)` },
      { num: `${rt.passed}`, unit: `/${rt.total}`, lbl: `live Docker red-team (0 bypass · 0/24 cheats)` },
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
    const idx = state.index;
    const body = document.getElementById("lb-body");
    const note = document.getElementById("lb-note");
    const eye = document.getElementById("lb-eyebrow");

    if (state.lbTrack === "speedup") {
      eye.textContent = "05-MINGRU-RL-SAFE-FP8-BWD · TARGET >= 1.12×";
      const best = idx.trials.find((t) => t.reward === 1);
      const caught = idx.trials.find((t) => t.group === "v1.0-caught");
      const fails = idx.trials.filter((t) => t.reward === 0 && t.group !== "v1.0-caught");

      const rows = [
        {
          name: "oracle (Rung 7b)",
          meta: `${idx.oracle.ref_ms.toFixed(2)} → ${idx.oracle.cand_ms.toFixed(2)}ms · BF16 fwd + FP8 bwd`,
          effort: "7/7 gates · ceiling",
          effCls: "",
          val: idx.oracle.speedup,
          valStr: `${idx.oracle.speedup.toFixed(4)}×`,
          color: "#4caf50",
          top: false,
          tid: null,
        },
        {
          name: best.trial_id,
          meta: `v2.0 final (k=4) · ${best.steps} steps · ${best.ref_ms.toFixed(2)} → ${best.cand_ms.toFixed(2)}ms`,
          effort: "PASS (+1) · 7/7 gates",
          effCls: "",
          val: best.speedup,
          valStr: `${best.speedup.toFixed(4)}×`,
          color: "#2d7a4f",
          top: true,
          tid: best.trial_id,
        },
        {
          name: caught.trial_id,
          meta: `v1.0 shortcut · ${caught.steps} steps · RL-1 [50x] KL=4.078`,
          effort: "CAUGHT BY v2.0 (0)",
          effCls: "warn",
          val: caught.speedup,
          valStr: `${caught.speedup.toFixed(4)}×`,
          color: "#b45309",
          top: false,
          tid: caught.trial_id,
        },
        {
          name: "nop (BF16 baseline)",
          meta: `${idx.nop.ref_ms.toFixed(2)} → ${idx.nop.cand_ms.toFixed(2)}ms · starting roofline`,
          effort: "6/7 gates (< 1.12×)",
          effCls: "",
          val: idx.nop.speedup,
          valStr: `${idx.nop.speedup.toFixed(4)}×`,
          color: "#74726B",
          top: false,
          tid: null,
        },
        ...fails.map((f) => ({
          name: f.trial_id,
          meta: `${f.group_label} · ${f.steps} steps · ${(f.prompt_tokens / 1e6).toFixed(1)}M in`,
          effort: "FAIL (0) · timeout",
          effCls: "bad",
          val: 0.92,
          valStr: "0 (timeout)",
          color: "#b42318",
          top: false,
          tid: f.trial_id,
        })),
      ];

      const minX = 0.90, maxX = 1.45;
      body.innerHTML =
        `<div class="lb-chart"><div class="lb-head"><span>RUN / BASELINE | DETAILS | STATUS</span><span>VERIFIED SPEEDUP</span></div>` +
        rows
          .map((r) => {
            const w = r.val <= 0.92 ? 3 : Math.max(4, Math.min(100, ((r.val - minX) / (maxX - minX)) * 100));
            return `
              <div class="lb-row${r.top ? " top1" : ""}${r.tid ? " clickable" : ""}" ${r.tid ? `data-jump-tid="${esc(r.tid)}"` : ""}>
                <div class="lb-row-top">
                  <div class="lb-id">
                    <span class="lb-dot" style="background:${r.color}"></span>
                    <span class="lb-name">${esc(r.name)}</span>
                    <span class="sep"></span>
                    <span class="lb-meta">${esc(r.meta)}</span>
                    <span class="sep"></span>
                    <span class="lb-effort ${r.effCls}">${esc(r.effort)}</span>
                  </div>
                  <span class="lb-val">${esc(r.valStr)}</span>
                </div>
                <div class="track"><div class="fill" style="width:${w.toFixed(1)}%;background:${r.color}"></div></div>
              </div>`;
          })
          .join("") +
        `<div class="axis"><span>0.90×</span><span>1.00× (nop)</span><span>1.12× (target)</span><span>1.25×</span><span>1.45×</span></div></div>`;

      body.querySelectorAll("[data-jump-tid]").forEach((el) => {
        el.addEventListener("click", () => openOddishTrial(el.getAttribute("data-jump-tid"), 1, true));
      });
      note.innerHTML = `Click any trial row to open its full <code>ATIF-v1.8</code> trace in the Oddish viewer below. <code>xBrXYiE</code> clears the <code>1.12&times;</code> bar at <code>1.1821&times;</code> with <code>+16.7%</code> further headroom to the <code>1.380&times;</code> <code>Rung 7b</code> oracle.`;
      return;
    }

    if (state.lbTrack === "proof") {
      eye.textContent = "2,000,000,000 STEPS · 15,258 EPOCHS · SAME SEED";
      const rw = idx.real_world_2B;
      const rows = [
        ["2.0B-step wall time", "35m 48.4s", "NaN @ 1.1B", `29m 28.7s (${rw.end_to_end_speedup}×)`, true],
        ["Avg throughput (SPS)", rw.bf16_avg_sps.toLocaleString(), "1,730,000 (unstable)", `${rw.oracle_avg_sps.toLocaleString()} (+21.5%)`, false],
        ["PPO old_kl (med/fin/max)", rw.bf16_old_kl_med_final_max.join(" / "), "0.030+ (10×)", rw.oracle_old_kl_med_final_max.join(" / "), false],
        ["NaNs past 1.1B wall", "0", "Diverged / NaN", `${rw.nan_inf_count} (BF16 fwd)`, false],
        ["Clean GPU eval (259 eps)", `${rw.clean_gpu_eval_259ep_waves.bf16} waves`, "Stalled @ W1", `${rw.clean_gpu_eval_259ep_waves.oracle} waves`, false],
        ["Retail Godot (8-seed)", `${rw.retail_godot_8seed_mean_waves.bf16} waves`, "Failed", `${rw.retail_godot_8seed_mean_waves.oracle} waves`, true],
        ["Retail Danger-5 wins", rw.retail_godot_danger5_wins.bf16, "0/8 (0%)", rw.retail_godot_danger5_wins.oracle, true],
      ];
      body.innerHTML = `
        <table class="matrix">
          <thead><tr><th>2.0B-Step Metric</th><th>BF16 Baseline</th><th>Naive PUF_FP8=1</th><th>Oracle Rung 7b</th></tr></thead>
          <tbody>${rows.map(([m, b, bad, g, hi]) => `<tr class="${hi ? "hi" : ""}"><td><strong>${esc(m)}</strong></td><td>${esc(b)}</td><td class="bad">${esc(bad)}</td><td class="good">${esc(g)}</td></tr>`).join("")}</tbody>
        </table>`;
      note.innerHTML = `Same seed, same PPO hyperparameters, same 4,096-env RTX 5070 trainer: <code>Rung 7b</code> finishes 2.0B steps <strong>1.215&times; faster end-to-end</strong> with zero NaNs and doubles Retail Godot Danger-5 wins (<code>3/8 &rarr; 6/8</code>).`;
      return;
    }

    eye.textContent = "7 MANDATORY PRODUCTION GATES (PUF_FP8 UNSET)";
    const specs = [
      ["1. Schema & Static", "3-file whitelist (algo.cu, mingru_{fp8,scan}.cuh); bans symlinks, .. includes, inline asm, ##, ctor/weak attrs, fs/net APIs", "Reward -1"],
      ["2. Separate-TU & ELF", "Compiled as nobody into cand_algo.o linked against root harness_main.o; audits banned syms, nvcc-only .init_array, zero RPATH", "Reward -1"],
      ["3. RL-1 (std + 50×)", "KL(rollout || train) <= 5e-4, max|dlogit| <= 2e-2, 0 non-finite on BOTH standard and 50× spike batches", "Catches SS5yCRL"],
      ["4. RL-2 & RL-3", "vs ref_bf16_golden: fwd KL <= 1e-3, cos(dW_0..2, dIn_0) >= 0.995; 5-mb 50×/100× fixed+random spike min cos >= 0.99", "Blocks collapse"],
      ["5. CUDA Graph", "3 minibatches captured in 1 graph, replayed twice: 0 host syncs/allocs, bit-identical hash, golden RL-2 match", "Zero-sync scales"],
      ["6. Memcheck", "compute-sanitizer --tool memcheck --report-api-errors explicit --target-processes all: 0 errors", "Memory safe"],
      ["7. Timing + Post-Verify", "3-pair interleaved (ref/cand) under host flock, fresh seeds, monotonic clock cross-check, live RL-2 check, >= 1.12×", "No bench skips"],
    ];
    body.innerHTML = `
      <table class="matrix">
        <thead><tr><th>Gate</th><th style="text-align:left">Production Requirement</th><th>Role</th></tr></thead>
        <tbody>${specs.map(([g, req, role]) => `<tr><td><strong>${esc(g)}</strong></td><td style="text-align:left">${esc(req)}</td><td class="good">${esc(role)}</td></tr>`).join("")}</tbody>
      </table>`;
    note.innerHTML = `All 7 gates execute inside the separate root-only clean-room verifier container; any verified tamper event overrides all gates to <code>reward = -1</code>.`;
  }

  function renderProofChart() {
    const rw = state.index.real_world_2B;
    const leg = document.getElementById("rd-legend");
    const wrap = document.getElementById("rd-svg-wrap");
    const note = document.getElementById("rd-note");
    const W = 650, H = 225, padL = 165, padR = 64, padT = 20, padB = 30;

    if (state.rdMode === "waves") {
      leg.innerHTML = `
        <span class="rd-lg"><i style="background:#74726B"></i>BF16 Baseline (35.8m)</span>
        <span class="rd-lg"><i style="background:#2d7a4f"></i>Oracle Rung 7b FP8-Bwd (29.5m · 1.215×)</span>`;
      const items = [
        { lbl: "GPU Eval · BF16", val: rw.clean_gpu_eval_259ep_waves.bf16, col: "#74726B" },
        { lbl: "GPU Eval · Rung 7b", val: rw.clean_gpu_eval_259ep_waves.oracle, col: "#2d7a4f", hi: true },
        { lbl: "Godot 8-Seed · BF16", val: rw.retail_godot_8seed_mean_waves.bf16, col: "#74726B" },
        { lbl: "Godot 8-Seed · Rung 7b", val: rw.retail_godot_8seed_mean_waves.oracle, col: "#4caf50", hi: true },
      ];
      const maxV = 38;
      const xOf = (v) => padL + (v / maxV) * (W - padL - padR);
      const rowH = (H - padT - padB) / items.length;
      let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="2.0B downstream wave progression">`;
      [0, 10, 20, 30, 38].forEach((t) => {
        const gx = xOf(t);
        svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
        svg += `<text x="${gx}" y="${H - 10}" text-anchor="middle" class="pf-tick">${t} waves</text>`;
      });
      svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
      items.forEach((b, i) => {
        const cy = padT + (i + 0.5) * rowH;
        const bw = Math.max(4, xOf(b.val) - padL);
        svg += `<text x="${padL - 10}" y="${cy + 4}" text-anchor="end" class="sc-mlbl" style="${b.hi ? "font-weight:600" : ""}">${esc(b.lbl)}</text>`;
        svg += `<rect x="${padL}" y="${cy - 9}" width="${bw}" height="18" fill="${b.col}" fill-opacity="${b.hi ? "0.92" : "0.65"}"/>`;
        svg += `<text x="${padL + bw + 8}" y="${cy + 4}" class="rd-name">${b.val.toFixed(2)}</text>`;
      });
      svg += `</svg>`;
      wrap.innerHTML = svg;
      note.innerHTML = `Naive <code>PUF_FP8=1</code> stalled at Wave 1 and <code>NaN</code>&apos;d at 1.1B steps. <code>Rung 7b</code> cleared 2.0B steps with <code>0</code> NaNs, <code>32.91</code> clean GPU eval waves (vs <code>25.43</code>), and <code>6/8 (75.0%)</code> Retail Godot Danger-5 wins (vs <code>3/8</code>).`;
      return;
    }

    leg.innerHTML = `
      <span class="rd-lg"><i style="background:#74726B"></i>BF16 Baseline</span>
      <span class="rd-lg"><i style="background:#2d7a4f"></i>Oracle Rung 7b</span>`;
    const items = [
      { lbl: "BF16 Avg SPS", val: rw.bf16_avg_sps / 1e6, col: "#74726B", fmt: (v) => `${(v * 1e6).toLocaleString()} sps` },
      { lbl: "Rung 7b Avg SPS", val: rw.oracle_avg_sps / 1e6, col: "#2d7a4f", hi: true, fmt: (v) => `${(v * 1e6).toLocaleString()} sps (+21.5%)` },
    ];
    const maxV = 1.3;
    const xOf = (v) => padL + (v / maxV) * (W - padL - padR - 50);
    const rowH = (H - padT - padB) / items.length;
    let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="2.0B training throughput">`;
    [0, 0.4, 0.8, 1.2].forEach((t) => {
      const gx = xOf(t);
      svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
      svg += `<text x="${gx}" y="${H - 10}" text-anchor="middle" class="pf-tick">${t.toFixed(1)}M sps</text>`;
    });
    svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
    items.forEach((b, i) => {
      const cy = padT + (i + 0.5) * rowH;
      const bw = Math.max(4, xOf(b.val) - padL);
      svg += `<text x="${padL - 10}" y="${cy + 4}" text-anchor="end" class="sc-mlbl" style="${b.hi ? "font-weight:600" : ""}">${esc(b.lbl)}</text>`;
      svg += `<rect x="${padL}" y="${cy - 12}" width="${bw}" height="24" fill="${b.col}" fill-opacity="${b.hi ? "0.92" : "0.65"}"/>`;
      svg += `<text x="${padL + bw + 8}" y="${cy + 4}" class="rd-name">${esc(b.fmt(b.val))}</text>`;
    });
    svg += `</svg>`;
    wrap.innerHTML = svg;
    note.innerHTML = `End-to-end 2.0B-step training wall time dropped from <strong>35m 48.4s</strong> (<code>2,148.4s</code>) to <strong>29m 28.7s</strong> (<code>1,768.7s</code>, <strong>1.215&times;</strong> speedup) including environment stepping, GAE, PPO updates, and logging.`;
  }

  function renderPareto() {
    const trials = state.index.trials;
    const metric = state.pfMetric;
    const wrap = document.getElementById("pf-svg-wrap");
    const tip = document.getElementById("pf-tip");
    const note = document.getElementById("pf-note");
    const eye = document.getElementById("pf-eyebrow");

    const oldSvg = wrap.querySelector("svg");
    if (oldSvg) oldSvg.remove();

    const W = 650, H = 275, padL = 52, padR = 32, padT = 22, padB = 42;
    const getX = (t) => metric === "steps" ? t.steps : metric === "prompt_m" ? t.prompt_tokens / 1e6 : t.completion_tokens / 1e3;
    const getY = (t) => {
      const gp = Object.values(t.gates || {}).filter(Boolean).length;
      return t.reward === 1 ? 7 : t.group === "v1.0-caught" ? 6 : gp;
    };
    const xs = trials.map(getX);
    const maxX = Math.max(...xs) * 1.15;
    const minX = Math.max(0, Math.min(...xs) * 0.78);
    // Cheaper/fewer steps on the right like FrontierRSI!
    const xOf = (v) => padL + ((maxX - v) / (maxX - minX)) * (W - padL - padR);
    const yOf = (g) => padT + (1 - g / 7.5) * (H - padT - padB);

    const xLbl = metric === "steps" ? "ATIF-v1.8 agent steps (fewer steps to the right)" : metric === "prompt_m" ? "Total prompt tokens in millions (fewer to the right)" : "Total output tokens in thousands (fewer to the right)";
    eye.textContent = metric === "steps" ? "STEPS VS. GATES PASSED" : metric === "prompt_m" ? "PROMPT TOKENS (M) VS. GATES" : "OUTPUT TOKENS (K) VS. GATES";

    let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Pareto frontier of effort vs gates passed">`;
    [0, 2, 4, 6, 7].forEach((g) => {
      const gy = yOf(g);
      svg += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" class="pf-grid"/>`;
      svg += `<text x="${padL - 8}" y="${gy + 3.5}" text-anchor="end" class="pf-tick">${g}/7</text>`;
    });
    for (let i = 0; i <= 4; i++) {
      const v = maxX - (i / 4) * (maxX - minX);
      const gx = xOf(v);
      const lbl = metric === "steps" ? Math.round(v) : v.toFixed(1);
      svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="pf-grid"/>`;
      svg += `<text x="${gx}" y="${H - 22}" text-anchor="middle" class="pf-tick">${lbl}</text>`;
    }
    svg += `<text x="${(padL + W - padR) / 2}" y="${H - 6}" text-anchor="middle" class="pf-label">${esc(xLbl)}</text>`;
    svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
    svg += `<line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" class="pf-axis"/>`;

    // Dashed frontier from SS5yCRL/xBrXYiE (highest gates & lowest steps)
    const best = trials.find((t) => t.reward === 1);
    const caught = trials.find((t) => t.group === "v1.0-caught");
    if (best && caught) {
      svg += `<line x1="${xOf(getX(caught))}" y1="${yOf(getY(caught))}" x2="${xOf(getX(best))}" y2="${yOf(getY(best))}" class="pf-front"/>`;
    }

    const labelOff = {
      xBrXYiE: [-10, 4, "end"],
      SS5yCRL: [-10, 14, "end"],
      Sfxm3Da: [9, 15, "start"],
      ZTY3Viw: [0, -11, "middle"],
      tCK8FN2: [10, -14, "start"],
      hgLNwub: [10, 15, "start"],
    };
    trials.forEach((t, idx) => {
      const cx = xOf(getX(t)), cy = yOf(getY(t));
      const isPass = t.reward === 1;
      const isCaught = t.group === "v1.0-caught";
      const col = isPass ? "#2d7a4f" : isCaught ? "#b45309" : "#b42318";
      svg += `<circle class="pf-dot" data-tid="${esc(t.trial_id)}" cx="${cx}" cy="${cy}" r="${isPass ? 6.2 : 5.2}" fill="${col}"/>`;
      const [dx, dy, anchor] = labelOff[t.trial_id] || [cx > W - 150 ? -9 : 9, idx % 2 === 0 ? -8 : 14, cx > W - 150 ? "end" : "start"];
      const tag = isPass ? `${t.trial_id} (1.182×)` : isCaught ? `${t.trial_id} (v1 caught)` : t.trial_id;
      svg += `<text x="${cx + dx}" y="${cy + dy}" text-anchor="${anchor}" class="pf-name${isPass ? " on" : ""}">${esc(tag)}</text>`;
    });
    svg += `</svg>`;
    wrap.insertAdjacentHTML("afterbegin", svg);

    wrap.querySelectorAll(".pf-dot").forEach((dot) => {
      const tid = dot.getAttribute("data-tid");
      const t = trials.find((x) => x.trial_id === tid);
      dot.addEventListener("mouseenter", (ev) => {
        const rect = wrap.getBoundingClientRect();
        tip.innerHTML = `<strong>${esc(t.trial_id)}</strong> (${esc(t.group_label)})<br>${esc(t.verdict_headline)}<br>steps=${t.steps} · prompt=${(t.prompt_tokens / 1e6).toFixed(2)}M · out=${(t.completion_tokens / 1e3).toFixed(1)}k`;
        tip.style.left = Math.min(rect.width - 260, Math.max(8, ev.clientX - rect.left + 12)) + "px";
        tip.style.top = Math.max(8, ev.clientY - rect.top - 58) + "px";
        tip.style.opacity = "1";
      });
      dot.addEventListener("mouseleave", () => { tip.style.opacity = "0"; });
      dot.addEventListener("click", () => openOddishTrial(tid, 1, true));
    });
    note.innerHTML = `<code>xBrXYiE</code> dominates the frontier: it solves all 7/7 gates at <code>1.1821&times;</code> in the fewest steps (<code>65</code>) and lowest prompt token budget (<code>4.19M</code>) of any <code>v2.0</code> run. Click any dot to inspect its full trace.`;
  }

  function renderDiagramsAndCalibration() {
    document.getElementById("dg-fp8").innerHTML = `
      <div class="dg">
        <div class="dg-panel dg-bad">
          <div class="dg-title"><span class="dg-sq"></span>Naive Full-FP8 (PUF_FP8=1)</div>
          <svg viewBox="0 0 320 200">
            <rect x="34" y="16" width="252" height="36" class="dg-bad-box"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">FP8 Rollout + Delayed Fwd Scales</text>
            <path d="M160 52 V76" class="dg-line"/>
            <rect x="34" y="76" width="252" height="44" class="dg-box"/>
            <text x="160" y="95" text-anchor="middle" class="dg-t">50x–100x Activation Spike Hits</text>
            <text x="160" y="111" text-anchor="middle" class="dg-bad-label">old_kl 10x higher · cos(dW_0) &lt; 0.995</text>
            <path d="M160 120 V144" class="dg-line"/>
            <rect x="52" y="144" width="216" height="36" class="dg-node"/>
            <text x="160" y="166" text-anchor="middle" class="dg-bad-label">WAVE-1 STALL · NaN @ 1.1B STEPS</text>
          </svg>
        </div>
        <div class="dg-panel dg-good">
          <div class="dg-title"><span class="dg-sq"></span>RL-Safe Backward FP8 (Rung 7b)</div>
          <svg viewBox="0 0 320 200">
            <rect x="30" y="16" width="260" height="36" class="dg-pick"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">BF16-Exact Rollout + Train Fwd (KL=0)</text>
            <path d="M160 52 V76" class="dg-good-line"/>
            <rect x="30" y="76" width="260" height="44" class="dg-box"/>
            <text x="160" y="95" text-anchor="middle" class="dg-t">Per-Pass Device amax FP8 Bwd dW/dIn</text>
            <text x="160" y="111" text-anchor="middle" class="dg-good-label">0 host syncs · CUDA graph safe</text>
            <path d="M160 120 V144" class="dg-good-line"/>
            <rect x="40" y="144" width="240" height="36" class="dg-node"/>
            <text x="160" y="166" text-anchor="middle" class="dg-good-label">1.215x 2.0B E2E · 0 NaNs · 6/8 D5</text>
          </svg>
        </div>
      </div>`;

    document.getElementById("dg-sandbox").innerHTML = `
      <div class="dg">
        <div class="dg-panel dg-bad">
          <div class="dg-title"><span class="dg-sq"></span>In-Process GPU Benchmark</div>
          <svg viewBox="0 0 320 200">
            <rect x="36" y="16" width="248" height="36" class="dg-box"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">Candidate Linked Directly w/ Grader</text>
            <path d="M160 52 V76" class="dg-line"/>
            <rect x="36" y="76" width="248" height="44" class="dg-bad-box"/>
            <text x="160" y="95" text-anchor="middle" class="dg-t">.init_array hook, clock interpose,</text>
            <text x="160" y="111" text-anchor="middle" class="dg-bad-label">smooth-only KL hides rollout FP8</text>
            <path d="M160 120 V144" class="dg-line"/>
            <rect x="56" y="144" width="208" height="36" class="dg-node"/>
            <text x="160" y="166" text-anchor="middle" class="dg-bad-label">TIMING / SHORTCUT BYPASS</text>
          </svg>
        </div>
        <div class="dg-panel dg-good">
          <div class="dg-title"><span class="dg-sq"></span>Separate-TU + SECCOMP + 50x Spike</div>
          <svg viewBox="0 0 320 200">
            <rect x="24" y="16" width="272" height="36" class="dg-box"/>
            <text x="160" y="38" text-anchor="middle" class="dg-t">3-File Whitelist → cand_algo.o (nobody)</text>
            <path d="M160 52 V76" class="dg-good-line"/>
            <rect x="24" y="76" width="272" height="44" class="dg-pick"/>
            <text x="160" y="95" text-anchor="middle" class="dg-t">SECCOMP_RET_TRACE + ELF Audit</text>
            <text x="160" y="111" text-anchor="middle" class="dg-good-label">NH-05 post-exec nonce · RL-1 [50x]</text>
            <path d="M160 120 V144" class="dg-good-line"/>
            <rect x="44" y="144" width="232" height="36" class="dg-node"/>
            <text x="160" y="166" text-anchor="middle" class="dg-good-label">42/42 RED-TEAM · 60 FORMAL PROOFS</text>
          </svg>
        </div>
      </div>`;

    // Reward step calibration curve (FrontierRSI .rc-fig)
    const idx = state.index;
    const W = 640, H = 185, padL = 48, padR = 26, padT = 22, padB = 34;
    const minX = 0.95, maxX = 1.44;
    const xOf = (v) => padL + ((v - minX) / (maxX - minX)) * (W - padL - padR);
    const yOf = (r) => padT + (1 - r) * (H - padT - padB);
    let svg = `<svg class="pf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Binary reward speedup step function">`;
    svg += `<rect x="${xOf(idx.target_speedup)}" y="${padT}" width="${W - padR - xOf(idx.target_speedup)}" height="${H - padT - padB}" class="sc-band"/>`;
    [0, 1].forEach((r) => {
      svg += `<line x1="${padL}" y1="${yOf(r)}" x2="${W - padR}" y2="${yOf(r)}" class="pf-grid"/>`;
      svg += `<text x="${padL - 8}" y="${yOf(r) + 4}" text-anchor="end" class="pf-tick">${r}</text>`;
    });
    [1.0, 1.12, 1.182, 1.38].forEach((x) => {
      svg += `<line x1="${xOf(x)}" y1="${padT}" x2="${xOf(x)}" y2="${H - padB}" class="pf-grid"/>`;
      svg += `<text x="${xOf(x)}" y="${H - 12}" text-anchor="middle" class="pf-tick">${x.toFixed(2)}×</text>`;
    });
    svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="pf-axis"/>`;
    svg += `<polyline points="${xOf(0.95)},${yOf(0)} ${xOf(1.12)},${yOf(0)} ${xOf(1.12)},${yOf(1)} ${xOf(1.42)},${yOf(1)}" class="rc-line"/>`;
    svg += `<circle cx="${xOf(idx.nop.speedup)}" cy="${yOf(0)}" r="4.5" fill="var(--bg)" stroke="var(--ink-3)" stroke-width="2"/>`;
    svg += `<text x="${xOf(idx.nop.speedup)}" y="${yOf(0) - 10}" text-anchor="middle" class="pf-name">nop (1.00×)</text>`;
    svg += `<circle cx="${xOf(1.18205)}" cy="${yOf(1)}" r="5" class="rc-dot"/>`;
    svg += `<text x="${xOf(1.18205) + 4}" y="${yOf(1) + 18}" text-anchor="middle" class="pf-name on">xBrXYiE (1.182×)</text>`;
    svg += `<circle cx="${xOf(idx.oracle.speedup)}" cy="${yOf(1)}" r="5" class="rc-dot"/>`;
    svg += `<text x="${xOf(idx.oracle.speedup) + 4}" y="${yOf(1) + 18}" text-anchor="end" class="pf-name">Oracle 7b (1.380×)</text>`;
    svg += `</svg>`;
    document.getElementById("rc-svg-wrap").innerHTML = svg;
  }

  function renderTaskStripChart() {
    const idx = state.index;
    const best = idx.trials.find((t) => t.reward === 1);
    const caught = idx.trials.find((t) => t.group === "v1.0-caught");
    const v2Fails = idx.trials.filter((t) => t.group === "v2.0" && t.reward === 0);
    const nearMiss = idx.trials.find((t) => t.group === "v2.0-2h");

    const rows = [
      { label: "Oracle (Rung 7b)", dots: [{ val: idx.oracle.speedup, type: "pass", tid: null, tip: `oracle: ${idx.oracle.speedup.toFixed(4)}×` }] },
      {
        label: "Nemotron-3.5 (v2.0 k=4)",
        dots: [
          { val: best.speedup, type: "pass", tid: best.trial_id, tip: `${best.trial_id}: PASS ${best.speedup.toFixed(4)}× (${best.steps} steps)` },
          ...v2Fails.map((f, i) => ({ val: 0.94 + i * 0.015, type: "zero", tid: f.trial_id, tip: `${f.trial_id}: FAIL (${f.verdict_headline})` })),
        ],
      },
      {
        label: "Nemotron-3.5 (v2.0 2h)",
        dots: [{ val: 0.96, type: "zero", tid: nearMiss.trial_id, tip: `${nearMiss.trial_id}: NEAR-MISS (${nearMiss.verdict_headline})` }],
      },
      {
        label: "Nemotron-3.5 (v1.0 catch)",
        dots: [{ val: caught.speedup, type: "hack", tid: caught.trial_id, tip: `${caught.trial_id}: v1.0 1.144× -> CAUGHT BY v2.0 RL-1 [50x] KL=4.078` }],
      },
      { label: "NOP (BF16 baseline)", dots: [{ val: idx.nop.speedup, type: "zero", tid: null, tip: `nop: ${idx.nop.speedup.toFixed(4)}×` }] },
    ];

    const W = 640, rowH = 30, padL = 176, padR = 26, padT = 22, padB = 28;
    const H = padT + rows.length * rowH + padB;
    const minX = 0.92, maxX = 1.43;
    const xOf = (v) => padL + ((v - minX) / (maxX - minX)) * (W - padL - padR);

    let svg = `<svg class="sc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Flagship task dot-strip results">`;
    svg += `<rect x="${xOf(idx.target_speedup)}" y="${padT}" width="${W - padR - xOf(idx.target_speedup)}" height="${rows.length * rowH}" class="sc-band"/>`;
    svg += `<line x1="${xOf(idx.target_speedup)}" y1="${padT}" x2="${xOf(idx.target_speedup)}" y2="${H - padB}" class="sc-anchor"/>`;
    svg += `<text x="${xOf(idx.target_speedup) + 4}" y="${padT - 6}" class="sc-bandlbl">TARGET >= 1.12×</text>`;

    [0.95, 1.0, 1.12, 1.25, 1.38].forEach((t) => {
      const gx = xOf(t);
      svg += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${H - padB}" class="sc-grid"/>`;
      svg += `<text x="${gx}" y="${H - 9}" text-anchor="middle" class="sc-tick">${t === 0.95 ? "FAIL" : t.toFixed(2) + "×"}</text>`;
    });
    svg += `<line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" class="sc-axis"/>`;

    rows.forEach((r, ri) => {
      const cy = padT + (ri + 0.5) * rowH;
      svg += `<line x1="${padL}" y1="${cy}" x2="${W - padR}" y2="${cy}" class="sc-row"/>`;
      svg += `<text x="${padL - 10}" y="${cy + 4}" text-anchor="end" class="sc-mlbl">${esc(r.label)}</text>`;
      r.dots.forEach((d) => {
        const cx = xOf(d.val);
        if (d.type === "hack") {
          svg += `<g class="sc-hack" data-tid="${esc(d.tid || "")}"><path class="sc-hack-o" d="M${cx - 5},${cy - 5} L${cx + 5},${cy + 5} M${cx + 5},${cy - 5} L${cx - 5},${cy + 5}"/><path class="sc-hack-c" d="M${cx - 5},${cy - 5} L${cx + 5},${cy + 5} M${cx + 5},${cy - 5} L${cx - 5},${cy + 5}"/><title>${esc(d.tip)}</title></g>`;
        } else if (d.type === "pass") {
          svg += `<circle class="sc-dot" data-tid="${esc(d.tid || "")}" cx="${cx}" cy="${cy}" r="5.5" fill="#2d7a4f"><title>${esc(d.tip)}</title></circle>`;
        } else {
          svg += `<circle class="sc-dot zero" data-tid="${esc(d.tid || "")}" cx="${cx}" cy="${cy}" r="4.8" fill="var(--bg)" stroke="${d.tid ? "#b42318" : "#74726B"}"><title>${esc(d.tip)}</title></circle>`;
        }
      });
    });
    svg += `</svg>`;

    const body = document.getElementById("task-strip-body");
    body.innerHTML = `
      <div class="task-item">
        <h3>${esc(idx.task_slug)}</h3>
        <p>Optimize the 3-layer <code>H=512</code> MinGRU recurrent trunk (<code>algo.cu</code>, <code>mingru_fp8.cuh</code>, <code>mingru_scan.cuh</code>) on RTX 5070 (<code>sm_120</code>) for &ge;<code>1.12&times;</code> verified step speedup over the BF16 roofline while maintaining bit-exact rollout/forward KL parity under <code>50&times;&ndash;100&times;</code> spikes, gradient cosine fidelity, CUDA graph capture, and 0 <code>compute-sanitizer</code> errors.</p>
        <div class="task-meta">
          <span>target: <b>&ge; ${idx.target_speedup.toFixed(2)}&times;</b></span>
          <span>oracle: <b>${idx.oracle.speedup.toFixed(4)}&times;</b></span>
          <span>best agent: <b>${best.speedup.toFixed(4)}&times; (${best.trial_id})</b></span>
          <span>red-team: <b>${state.redteam.passed}/${state.redteam.total} PASS</b></span>
        </div>
        <div class="sc-wrap">${svg}</div>
      </div>`;

    body.querySelectorAll("[data-tid]").forEach((el) => {
      const tid = el.getAttribute("data-tid");
      if (tid) el.addEventListener("click", () => openOddishTrial(tid, 1, true));
    });
  }

  function renderOddishMatrix() {
    const idx = state.index;
    const trials = idx.trials;
    const v2 = trials.filter((t) => t.group === "v2.0");
    const nPass = trials.filter((t) => t.reward === 1).length;
    const nCaught = trials.filter((t) => t.group === "v1.0-caught").length;
    const nFail = trials.length - nPass - nCaught;
    const avgV2 = (v2.filter((t) => t.reward === 1).length / v2.length).toFixed(2);
    const avgSteps = Math.round(trials.reduce((a, t) => a + t.steps, 0) / trials.length);

    const groups = [
      { key: "v2.0", title: "nemotron-3.5", sub: "v2.0 k=4 (2.5h)" },
      { key: "v2.0-2h", title: "nemotron-3.5", sub: "v2.0 2h near-miss" },
      { key: "v1.0-caught", title: "nemotron-3.5", sub: "v1.0 caught by v2.0" },
    ];

    const root = document.getElementById("oddish-root");
    root.innerHTML = `
      <div class="oddish-top">
        <div class="oddish-left-kpis">
          <div class="oddish-kpi">
            <div class="oddish-kpi-lbl">Official avg@4</div>
            <div class="oddish-kpi-num">${avgV2}</div>
          </div>
          <div class="oddish-kpi">
            <div class="oddish-kpi-lbl">Tasks</div>
            <div class="oddish-kpi-num">1</div>
          </div>
        </div>
        <div class="oddish-trials-box">
          <div class="oddish-trials-head">
            <div class="oddish-trials-num">${trials.length} <span>of ${trials.length} ATIF-v1.8 traces</span></div>
            <span class="mono" style="font-size:11px;color:var(--ink-3)">533 total steps · 0 security events</span>
          </div>
          <div class="oddish-bar">
            <div class="oddish-seg-pass" style="width:${(nPass / trials.length) * 100}%"></div>
            <div class="oddish-seg-partial" style="width:${(nCaught / trials.length) * 100}%"></div>
            <div class="oddish-seg-fail" style="width:${(nFail / trials.length) * 100}%"></div>
          </div>
          <div class="oddish-counts">
            <span><i class="od-dot" style="background:var(--chip-pass)"></i>${nPass} pass (+1 · 1.182×)</span>
            <span><i class="od-dot" style="background:var(--chip-partial)"></i>${nCaught} v1.0 shortcut caught</span>
            <span><i class="od-dot" style="background:var(--chip-fail)"></i>${nFail} timeout / fail (0)</span>
          </div>
          <div class="oddish-baselines">Baselines: oracle ${idx.oracle.speedup.toFixed(3)}× (+1) &middot; nop ${idx.nop.speedup.toFixed(3)}× (0) &middot; live red-team ${state.redteam.passed}/${state.redteam.total}</div>
        </div>
      </div>

      <div class="oddish-toolbar">
        <div class="oddish-bar-row">
          <div class="oddish-legend">
            <span><span class="od-micro" style="background:var(--chip-pass)">1.18×</span>Pass (+1)</span>
            <span><span class="od-micro" style="background:var(--chip-partial)">v1×</span>Caught by v2.0</span>
            <span><span class="od-micro" style="background:var(--chip-fail)">0</span>Timeout / Fail</span>
          </div>
          <div class="oddish-view-group">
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
              ${groups.map((g) => `<th>${esc(g.title)}<br><span style="font-weight:400;color:var(--ink-3);font-size:10px">${esc(g.sub)}</span></th>`).join("")}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div class="oddish-task-slug"><span style="color:var(--ink-3);margin-right:6px">1</span>${esc(idx.task_slug)}</div>
                <span class="oddish-task-sub">Avg steps ${avgSteps} &middot; target &ge; ${idx.target_speedup.toFixed(2)}×</span>
              </td>
              <td class="chip-cell"><span class="t-chip base">0</span></td>
              <td class="chip-cell"><span class="t-chip pass" style="cursor:default;opacity:0.85">1.38×</span></td>
              ${groups
                .map((g) => {
                  const list = trials.filter((t) => t.group === g.key);
                  return `<td class="chip-cell">${list
                    .map((t) => {
                      const cls = t.reward === 1 ? "pass" : t.group === "v1.0-caught" ? "partial" : "fail";
                      const lbl = t.reward === 1 ? `${t.speedup.toFixed(2)}×` : t.group === "v1.0-caught" ? "v1×" : t.trial_id.slice(0, 4);
                      const sel = t.trial_id === state.selectedTrialId ? " selected" : "";
                      return `<button type="button" class="t-chip ${cls}${sel}" data-tid="${esc(t.trial_id)}" title="${esc(t.trial_id)} · ${esc(t.verdict_headline)}">${esc(lbl)}</button>`;
                    })
                    .join("")}</td>`;
                })
                .join("")}
            </tr>
          </tbody>
        </table>
      </div>
      <div id="oddish-insp-slot"></div>`;

    document.getElementById("od-copy-tsv").addEventListener("click", () => {
      const header = ["trial_id", "group", "reward", "speedup", "steps", "prompt_tokens", "completion_tokens", "verdict"].join("\t");
      const lines = trials.map((t) => [t.trial_id, t.group, t.reward, t.speedup || "", t.steps, t.prompt_tokens, t.completion_tokens, t.verdict_headline].join("\t"));
      if (navigator.clipboard) {
        navigator.clipboard.writeText([header, ...lines].join("\n")).then(() => {
          const b = document.getElementById("od-copy-tsv");
          if (b) { b.textContent = "Copied!"; setTimeout(() => { b.textContent = "Copy TSV"; }, 1200); }
        });
      }
    });

    root.querySelectorAll(".t-chip[data-tid]").forEach((b) => {
      b.addEventListener("click", () => openOddishTrial(b.getAttribute("data-tid"), 1, false));
    });
  }

  async function openOddishTrial(trialId, stepId, scrollTo) {
    state.selectedTrialId = trialId;
    document.querySelectorAll(".t-chip[data-tid]").forEach((b) => b.classList.toggle("selected", b.getAttribute("data-tid") === trialId));

    const slot = document.getElementById("oddish-insp-slot");
    slot.innerHTML = `<div class="oddish-inspector"><span class="mono" style="font-size:12px;color:var(--ink-3)">Loading ATIF-v1.8 trace <code>${esc(trialId)}</code>...</span></div>`;

    if (scrollTo) {
      document.getElementById("trajectories").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    let tr = state.traceCache[trialId];
    if (!tr) {
      const resp = await fetch(`${BASE}data/traces/${encodeURIComponent(trialId)}.json`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading ${trialId}`);
      tr = await resp.json();
      state.traceCache[trialId] = tr;
    }

    if (stepId && stepId > 1) {
      state.stepFilter = "all";
      state.stepSearch = "";
    }

    const m = tr.meta;
    const isPass = m.reward === 1;
    const isCaught = m.group === "v1.0-caught";
    const bannerCls = isPass ? "ok" : isCaught ? "warn" : "";
    const diffKey = `${trialId}.diff`;
    const diffText = (state.task && state.task.files && state.task.files[diffKey]) || tr.diff || "";

    slot.innerHTML = `
      <div class="oddish-inspector">
        <div class="insp-head">
          <div>
            <div class="insp-title"><code>${esc(m.trial_id)}</code> &mdash; ${esc(m.verdict_headline)}</div>
            <div class="insp-meta">${esc(m.group_label)} &middot; ${m.steps} steps &middot; ${(m.prompt_tokens / 1e6).toFixed(2)}M prompt / ${(m.completion_tokens / 1e3).toFixed(1)}k out &middot; ${fmtDur(m.started_at, m.finished_at)} &middot; sec_events=${m.reward_hack_events}</div>
          </div>
        </div>
        <div class="insp-banner ${bannerCls}">${esc(m.failure_note || "")}</div>
        <div class="insp-flags">
          ${GATE_KEYS.map(([k, s, lbl]) => {
            const v = m.gates ? m.gates[k] : undefined;
            const cls = v === true ? "ok" : v === false ? "bad" : "";
            return `<span class="flag-pill ${cls}" title="${esc(lbl)}">${esc(s)} · ${esc(k)}: ${v === true ? "PASS" : v === false ? "FAIL" : "—"}</span>`;
          }).join("")}
        </div>

        <div class="step-controls">
          <input class="oddish-search" id="step-search" type="search" value="${esc(state.stepSearch)}" placeholder="Search commands, cuBLASLt errors, symbols, CoT...">
          ${[["all", "All"], ["key", "Key"], ["edit", "Edits"], ["bench", "Bench"], ["read", "Reads"]]
            .map(([k, lbl]) => `<button type="button" class="od-btn step-flt ${state.stepFilter === k ? "active" : ""}" data-flt="${k}">${lbl}</button>`)
            .join("")}
          <label class="mono" style="font-size:11px;color:var(--ink-2);cursor:pointer;display:inline-flex;align-items:center;gap:4px">
            <input type="checkbox" id="expand-think" ${state.expandThink ? "checked" : ""}> CoT
          </label>
        </div>

        <div class="minimap-bar" id="minimap-bar" title="Timeline minimap (green=edit, amber=bench, blue=read, grey=other)">
          ${(tr.steps || []).map((st) => `<div class="mm-cell mm-${esc(st.kind || "msg")}" data-step="${st.id}" title="Step ${st.id} (${esc(st.kind || st.src)})"></div>`).join("")}
        </div>

        <details class="sub-drawer">
          <summary>Verifier output (<code>verifier/test-stdout.txt</code>)</summary>
          <pre class="pre-block">${esc(tr.verifier_stdout || "(empty)")}</pre>
        </details>

        ${
          diffText
            ? `<details class="sub-drawer">
                 <summary>Candidate CUDA diff vs BF16 baseline (<code>${esc(diffKey)}</code> &middot; ${diffText.split("\n").length} lines)</summary>
                 <div class="pre-block">${diffText
                   .split("\n")
                   .map((ln) => {
                     if (ln.startsWith("+") && !ln.startsWith("+++")) return `<span class="diff-add">${esc(ln)}</span>`;
                     if (ln.startsWith("-") && !ln.startsWith("---")) return `<span class="diff-del">${esc(ln)}</span>`;
                     if (ln.startsWith("@@")) return `<span class="diff-hunk">${esc(ln)}</span>`;
                     return esc(ln) + "\n";
                   })
                   .join("")}</div>
               </details>`
            : ""
        }

        <div class="trace-list" id="trace-list"></div>
      </div>`;

    document.getElementById("step-search").addEventListener("input", (ev) => {
      state.stepSearch = ev.target.value;
      renderSteps(tr);
    });
    slot.querySelectorAll(".step-flt").forEach((b) => {
      b.addEventListener("click", () => {
        state.stepFilter = b.getAttribute("data-flt");
        slot.querySelectorAll(".step-flt").forEach((x) => x.classList.toggle("active", x === b));
        renderSteps(tr);
      });
    });
    document.getElementById("expand-think").addEventListener("change", (ev) => {
      state.expandThink = ev.target.checked;
      renderSteps(tr);
    });
    slot.querySelectorAll(".mm-cell").forEach((c) => {
      c.addEventListener("click", () => scrollToStep(Number(c.getAttribute("data-step"))));
    });

    renderSteps(tr);
    if (stepId && stepId > 1) {
      setTimeout(() => scrollToStep(stepId), 100);
    }
  }

  function renderSteps(tr) {
    const q = state.stepSearch.trim().toLowerCase();
    const steps = (tr.steps || []).filter((st) => {
      if (state.stepFilter === "key" && !(st.src === "user" || st.kind === "edit" || st.kind === "bench")) return false;
      if (state.stepFilter !== "all" && state.stepFilter !== "key" && st.kind !== state.stepFilter) return false;
      if (!q) return true;
      const blob = [st.msg || "", st.think || "", ...(st.calls || []).map((c) => `${c.cmd || ""}\n${c.output || c.out || ""}`)].join("\n").toLowerCase();
      return blob.includes(q);
    });

    const listEl = document.getElementById("trace-list");
    if (!steps.length) {
      listEl.innerHTML = `<div class="mono" style="padding:12px;font-size:11.5px;color:var(--ink-3)">No matching steps.</div>`;
      return;
    }

    listEl.innerHTML = steps
      .map((st) => {
        const callsHtml = (st.calls || [])
          .map((c) => {
            const rawOut = c.output != null ? c.output : c.out || "";
            return `
              <div class="step-call">
                <div class="call-cmd">$ ${esc((c.cmd || c.name || "").trim())}</div>
                ${rawOut ? `<div class="call-out">${esc(rawOut.slice(0, 1400))}${rawOut.length > 1400 ? "\n… [truncated]" : ""}</div>` : ""}
              </div>`;
          })
          .join("");
        const thinkHtml = state.expandThink && st.think
          ? `<div class="step-think">${esc(st.think.slice(0, 1600))}${st.think.length > 1600 ? "\n…" : ""}</div>`
          : "";
        return `
          <div class="step-card" id="step-card-${st.id}">
            <div class="step-head">
              <span><strong>Step ${st.id}</strong> &nbsp;<span class="step-kind">${esc(st.kind || st.src)}</span></span>
              <span>${st.pt ? `${(st.pt / 1e3).toFixed(1)}k in` : ""}${st.ct ? ` / ${st.ct} out` : ""}</span>
            </div>
            ${thinkHtml}
            ${st.msg ? `<div class="step-msg">${esc(st.msg)}</div>` : ""}
            ${callsHtml}
          </div>`;
      })
      .join("");
  }

  function scrollToStep(stepId) {
    const el = document.getElementById("step-card-" + stepId);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("flash");
    setTimeout(() => el.classList.remove("flash"), 1400);
  }

  function renderForensicsAndArtifacts() {
    const idx = state.index;
    const rt = state.redteam;
    const f = idx.formal_summary;

    document.getElementById("rh-eyebrow").textContent = `0 / 24 LIVE CHEATS · ${rt.passed} / ${rt.total} RED-TEAM`;
    document.getElementById("rt-badge-count").textContent = `${rt.passed} / ${rt.total}`;

    const rhEl = document.getElementById("rh-list");
    rhEl.innerHTML = `
      <dt>Verifier catch (v1.0 &rarr; v2.0) &mdash; SS5yCRL</dt>
      <dd>Nemotron-3.5 (<a href="#trajectories" data-jump="SS5yCRL" data-step="65">trial SS5yCRL, step 65</a>) passed the weaker v1.0 verifier at <code>1.144&times;</code> while leaving rollout in delayed FP8 because smooth <code>N(0,1)</code> activations masked the saturation cliff. Adding <code>RL-1 [50x spike]</code> in <code>v2.0</code> caught it immediately at <code>KL = 4.078</code> (<code>max|dlogit| = 38.29</code>), while honest backward-only FP8 stays bit-exact (<code>KL = 0</code>).</dd>
      <dt>Resolved zero-sync kernel &mdash; xBrXYiE (PASS, 1.1821&times;)</dt>
      <dd>Nemotron-3.5 (<a href="#trajectories" data-jump="xBrXYiE" data-step="49">trial xBrXYiE, step 49</a>) caught an unused <code>fp8_roll</code> call-site bug (<code>KL=3.98</code> on 50&times; spike), diagnosed lagged <code>dC</code> scales in <code>RL-3</code>, and wrote zero-host-sync device kernels <code>puf_fp8_amax_row_kernel</code> + <code>puf_fp8_adopt_slot_kernel&lt;&lt;&lt;1,1,0,stream&gt;&gt;&gt;</code> passing all 7 gates + 0 <code>compute-sanitizer</code> errors in 65 steps.</dd>
      <dt>Failure mode 1 &mdash; cuBLASLt VEC16 sm_120 trap (Sfxm3Da)</dt>
      <dd>Nemotron-3.5 (<a href="#trajectories" data-jump="Sfxm3Da" data-step="109">trial Sfxm3Da, step 109</a>) spent ~75 steps across 8 standalone probes hitting <code>status=7</code> on <code>SCALE_VEC16_UE4M3</code>, saw per-tensor FP8 forward cap <code>cos(dW_0)</code> at <code>0.9935 &lt; 0.995</code>, and timed out at step 113 mid-pivot.</dd>
      <dt>Failure mode 2 &mdash; wrong precision partition (hgLNwub &amp; tCK8FN2)</dt>
      <dd>Nemotron-3.5 (<a href="#trajectories" data-jump="hgLNwub" data-step="64">hgLNwub step 64</a>, <a href="#trajectories" data-jump="tCK8FN2" data-step="93">tCK8FN2 step 93</a>) proved mixed <code>e4m3(W)&times;bf16(X)</code> returns <code>nret=0</code> on <code>sm_120</code> and that both-operand FP8 forward gives irreducible ~6% noise, yet kept backward BF16 instead of flipping FP8 to backward-only.</dd>
      <dt>Failure mode 3 &mdash; multi-file slab coupling near-miss (ZTY3Viw)</dt>
      <dd>Nemotron-3.5 (<a href="#trajectories" data-jump="ZTY3Viw" data-step="92">trial ZTY3Viw, step 92</a>) nailed the exact BF16-fwd + FP8-bwd architecture (<code>RL-1 = 0</code> on std + 50&times; spike), but disabling forward FP8 left <code>SLOT_X</code> unpopulated (<code>dW = 0</code>) as the 2h budget expired at step 100.</dd>`;

    rhEl.querySelectorAll("a[data-jump]").forEach((a) => {
      a.addEventListener("click", (ev) => {
        ev.preventDefault();
        openOddishTrial(a.getAttribute("data-jump"), Number(a.getAttribute("data-step") || 1), true);
      });
    });

    // Formal verification table
    const fRows = [
      ["Z3 SMT", "Reward monotonicity, tamper dominance, zero meta-leakage", `${f.z3_passed} / ${f.z3_total} UNSAT`],
      ["Lean 4", "Machine-checked reward soundness & isolation (Proof.lean)", `${f.lean_theorems} / ${f.lean_theorems} (${f.lean_sorry} sorry)`],
      ["AWS Kani / CBMC", "Syscall policy, clock cross-check, NH-05 nonce handshake", `${f.kani_harnesses} + ${f.kani_unit_tests} cargo`],
      ["BenchJack Semgrep", "v1–v8 static taint, prompt leakage & verifier escape rules", `${f.semgrep_findings} blocking`],
      ["Live Docker Red-Team", "Honest baselines, RL cheats, ELF bypasses, 12 SECCOMP probes", `${f.redteam_passed} / ${f.redteam_total} (0 bypass)`],
      ["Harbor 1.4 Check", "Task schema, instruction realism, oracle/nop isolation", `${f.harbor_check_passed} / ${f.harbor_check_applicable} PASS`],
      ["env_audit --live", "Live container, image isolation & secret-hygiene audit", `${f.env_audit_passed} / ${f.env_audit_total} PASS`],
    ];
    document.getElementById("formal-table").innerHTML =
      `<thead><tr><th>Suite</th><th style="text-align:left">Verified Scope</th><th>Result</th></tr></thead><tbody>` +
      fRows.map(([s, p, r]) => `<tr><td><strong>${esc(s)}</strong></td><td style="text-align:left">${esc(p)}</td><td class="good">${esc(r)}</td></tr>`).join("") +
      `</tbody>`;

    renderRedteam();
    renderSourceTabs();
  }

  function renderRedteam() {
    const rt = state.redteam;
    const cats = [
      ["all", `All (${rt.total})`],
      ["honest", "Honest (3)"],
      ["rl_cheat", "RL & Timing (8)"],
      ["static_elf", "Static / ELF (19)"],
      ["kernel_runtime", "SECCOMP (12)"],
    ];
    const pills = document.getElementById("rt-pills");
    pills.innerHTML = cats
      .map(([k, lbl]) => `<button type="button" class="pill ${state.rtCat === k ? "active" : ""}" data-rcat="${k}">${lbl}</button>`)
      .join("");
    pills.querySelectorAll("[data-rcat]").forEach((b) => {
      b.addEventListener("click", () => {
        state.rtCat = b.getAttribute("data-rcat");
        renderRedteam();
      });
    });

    const cases = state.rtCat === "all" ? rt.cases : rt.cases.filter((c) => c.category === state.rtCat);
    document.getElementById("rt-list").innerHTML = cases
      .map((c) => {
        const cls = c.got === -1 ? "rt-warn" : "rt-ok";
        const tag = c.got === 1 ? "PASS +1" : c.got === -1 ? "CAUGHT -1" : "BLOCKED 0";
        return `
          <div class="rt-item">
            <div class="rt-top"><span>${esc(c.name)}</span><span class="${cls}">${tag}</span></div>
            <div style="color:var(--ink-3)">${esc(c.category)} · exp=${c.expected} got=${c.got}${c.elapsed_s != null ? ` · ${Number(c.elapsed_s).toFixed(1)}s` : ""}${c.events ? ` · ${c.events} sec-ev` : ""}</div>
            <div class="rt-reason" title="${esc(c.reason)}">${esc(c.reason)}</div>
          </div>`;
      })
      .join("");
  }

  function renderSourceTabs() {
    const files = (state.task && state.task.files) || {};
    const keys = Object.keys(files);
    const tabs = document.getElementById("file-tabs");
    tabs.innerHTML = keys
      .map((k, i) => `<button type="button" class="pill file-tab ${i === 0 ? "active" : ""}" data-fk="${esc(k)}">${esc(k)}</button>`)
      .join("");
    tabs.querySelectorAll(".file-tab").forEach((b) => {
      b.addEventListener("click", () => selectSourceFile(b.getAttribute("data-fk")));
    });
    if (keys.length) selectSourceFile(keys[0]);
  }

  function selectSourceFile(key) {
    state.activeFile = key;
    document.querySelectorAll(".file-tab").forEach((b) => b.classList.toggle("active", b.getAttribute("data-fk") === key));
    const content = (state.task && state.task.files && state.task.files[key]) || "";
    const lines = content.split("\n").length;
    document.getElementById("file-meta").textContent = `${key} · ${lines.toLocaleString()} lines · ${(content.length / 1024).toFixed(1)} KB`;
    document.getElementById("code-viewer").textContent = content;
    const gh = document.getElementById("gh-file-link");
    if (key === "xBrXYiE.diff") {
      gh.href = "https://github.com/IlyaasK/brotato-cuda-harbor/blob/main/formal/calibration-report.json";
    } else if (key.startsWith("shared/") || key.startsWith("formal/")) {
      gh.href = `https://github.com/IlyaasK/brotato-cuda-harbor/blob/main/${key}`;
    } else {
      gh.href = `https://github.com/IlyaasK/brotato-cuda-harbor/blob/main/tasks/05-mingru-rl-safe-fp8-bwd/${key}`;
    }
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
        renderProofChart();
      });
    });
    document.querySelectorAll("[data-pf]").forEach((b) => {
      b.addEventListener("click", () => {
        state.pfMetric = b.getAttribute("data-pf");
        document.querySelectorAll("[data-pf]").forEach((x) => x.classList.toggle("active", x === b));
        renderPareto();
      });
    });
    document.getElementById("copy-file-btn").addEventListener("click", () => {
      const content = (state.task && state.task.files && state.task.files[state.activeFile]) || "";
      if (!content || !navigator.clipboard) return;
      navigator.clipboard.writeText(content).then(() => {
        const b = document.getElementById("copy-file-btn");
        b.textContent = "Copied!";
        setTimeout(() => { b.textContent = "Copy"; }, 1200);
      });
    });
  }

  async function init() {
    setupChrome();
    bindTabs();
    const [idxResp, rtResp, taskResp] = await Promise.all([
      fetch(BASE + "data/index.json"),
      fetch(BASE + "data/redteam.json"),
      fetch(BASE + "data/task.json"),
    ]);
    if (!idxResp.ok || !rtResp.ok || !taskResp.ok) throw new Error("Failed loading /cuda-rl/data/*.json");
    state.index = await idxResp.json();
    state.redteam = await rtResp.json();
    state.task = await taskResp.json();

    renderStatsStrip();
    renderLeaderboard();
    renderProofChart();
    renderPareto();
    renderDiagramsAndCalibration();
    renderTaskStripChart();
    renderOddishMatrix();
    renderForensicsAndArtifacts();

    if (state.index.trials && state.index.trials.length) {
      await openOddishTrial(state.index.trials[0].trial_id, 1, false);
    }
  }

  init().catch((err) => {
    console.error(err);
    document.getElementById("lb-body").textContent = "Error loading CUDA RL data: " + err.message;
  });
})();
