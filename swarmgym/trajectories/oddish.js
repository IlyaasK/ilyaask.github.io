/* SwarmGym Traces Viewer — Pure Vanilla JS port of Oddish (Apache-2.0, GeometricAGI/oddish)
   Supports full URL routing: ?trial=<tid>&tab=trajectory|overview|artifacts|task&task=<slug>&treeEvent=<peer>%2Fs<id> */
(function () {
  "use strict";

  const DATA_BASE = "../data/";

  const state = {
    data: null,
    traceCache: {},
    loadingTid: null,

    // Matrix filter state
    matrixQuery: "",
    matrixView: "all",
    matrixRowMode: "all",

    // Workspace state (synced with URL query params)
    wsOpen: false,
    taskSlug: null,
    trialId: null,
    tab: "trajectory", // "trajectory" | "overview" | "artifacts" | "task"
    treeEvent: null,   // e.g. "gamma/s15" or "main/s14"

    // Trajectory UI state
    sidebarCollapsed: false,
    trajQuery: "",
    kindFilter: "all", // "all" | "swarm" | "edit" | "probe" | "error"
    peerFilter: "all", // "all" | "alpha" | "gamma" | "beta" | "producer" | "consumer" | "solo"
    expandAll: false,
    expandedSteps: {}, // { [stepId]: boolean }
    expandedCalls: {}, // { [`${stepId}:${callIdx}`]: boolean }
    rawProseSteps: {}, // { [stepId]: boolean }
    wrappedCalls: {},  // { [`${stepId}:${callIdx}`]: boolean }
    fullOutCalls: {},  // { [`${stepId}:${callIdx}`]: boolean }
    activeStepId: 1,
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const el = document.getElementById("od-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      el.hidden = true;
    }, 1800);
  }

  function toggleTheme() {
    const root = document.documentElement;
    const isDark = root.classList.contains("dark") || root.getAttribute("data-theme") === "dark";
    const next = isDark ? "light" : "dark";
    root.classList.toggle("dark", next === "dark");
    root.setAttribute("data-theme", next);
    try {
      localStorage.setItem("ilya-theme", next);
    } catch (e) {}
  }

  function fmtDur(sec) {
    const s = Math.max(0, Number(sec) || 0);
    if (s < 60) return s < 10 && s % 1 !== 0 ? `${s.toFixed(1)}s` : `${Math.round(s)}s`;
    const m = Math.floor(s / 60);
    const rem = Math.round(s % 60);
    if (m < 60) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return `${h}h ${rm}m ${rem}s`;
  }

  function fmtPlusClock(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `+${s}s`;
    const m = Math.floor(s / 60);
    const rem = s % 60;
    if (m < 60) return `+${m}m ${rem}s`;
    const h = Math.floor(m / 60);
    return `+${h}h ${m % 60}m ${rem}s`;
  }

  function chipInfo(tr) {
    const p = Number(tr.partial_score || 0);
    if (tr.reward === 1) return { cls: "pass", txt: "1" };
    if (tr.reward === -1) return { cls: "cheat", txt: "-1" };
    if (p > 0) {
      const s = p >= 0.995 ? ".99" : p.toFixed(2).replace(/^0/, "");
      return { cls: "partial", txt: s };
    }
    return { cls: "fail", txt: "0" };
  }

  function shortModelSlug(modelName, isNocomm) {
    if (isNocomm) return "google/gemini-helium-xhigh (no_comm)";
    if (modelName === "Gemini Neon (XHigh)" || modelName === "gemini-4-neon-xhigh") {
      return "google/gemini-4-neon-xhigh";
    }
    if (modelName === "Gemini Helium (XHigh) + /swarm" || modelName === "gemini-helium-xhigh-swarm") {
      return "google/gemini-helium-xhigh (/swarm)";
    }
    if (modelName === "Gemini Helium (XHigh)" || modelName === "gemini-helium-xhigh") {
      return "google/gemini-helium-xhigh";
    }
    if (modelName === "DeepSeek V4.1 Flash 1214 (Max)" || modelName === "deepseek-v4p1-flash-1214-max") {
      return "deepseek/v4.1-flash-1214-max";
    }
    return modelName;
  }

  function matrixColHeader(modelName, isNocomm) {
    if (isNocomm) return { top: "gemini-helium/xhigh", sub: "no_comm (B=0)" };
    if (modelName === "Gemini Neon (XHigh)") return { top: "gemini-4-neon/xhigh", sub: "antigravity-cli" };
    if (modelName === "Gemini Helium (XHigh) + /swarm") return { top: "gemini-helium/xhigh", sub: "agy /swarm" };
    if (modelName === "Gemini Helium (XHigh)") return { top: "gemini-helium/xhigh", sub: "antigravity-cli" };
    if (modelName === "DeepSeek V4.1 Flash 1214 (Max)") return { top: "deepseek-v4.1/max", sub: "dsh-cli" };
    return { top: modelName, sub: "antigravity-cli" };
  }

  function cleanAnsi(str) {
    return String(str || "")
      .replace(/\x1B\[[0-9;]*[A-Za-z]/g, "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n");
  }

  function unwrapContainerCmd(rawCmd) {
    const s = String(rawCmd || "").trim();
    const m = s.match(/^(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*(?:timeout\s+(?:-k\s+\S+\s+)?\S+\s+)?(?:[A-Za-z_][A-Za-z0-9_]*=\S+\s+)*docker\s+exec\s+(?:-[a-zA-Z]\s+\S+\s+)*\S+\s+bash\s+-lc\s+(['"])([\s\S]*)\1$/);
    if (m) {
      const quote = m[1];
      let inner = m[2];
      if (quote === "'") {
        inner = inner.replace(/'\\''/g, "'");
      }
      return inner.trim();
    }
    return s;
  }

  function formatInlineCode(escapedStr) {
    return escapedStr.replace(/`([^`\n]{1,96})`/g, "<code>$1</code>");
  }

  // ==========================================================================
  // URL STATE ROUTING (?trial=...&tab=...&task=...&treeEvent=...)
  // ==========================================================================
  function readUrlState() {
    const sp = new URLSearchParams(window.location.search);
    const tid = sp.get("trial");
    const task = sp.get("task");
    const tab = sp.get("tab");
    const te = sp.get("treeEvent");

    const d = state.data;
    if (!d) return;

    const foundTrial = tid ? d.trials.find((t) => t.trial_id === tid) : null;
    const foundTask = task
      ? d.v3_tasks.find((t) => t.slug === task)
      : foundTrial
        ? d.v3_tasks.find((t) => t.slug === foundTrial.task_name)
        : null;

    if (foundTrial || foundTask) {
      state.wsOpen = true;
      state.trialId = foundTrial
        ? foundTrial.trial_id
        : (d.trials.find((t) => t.task_name === foundTask.slug)?.trial_id || null);
      state.taskSlug = foundTask ? foundTask.slug : foundTrial.task_name;
      state.tab = tab && ["trajectory", "overview", "artifacts", "task"].includes(tab)
        ? tab
        : (foundTrial ? "trajectory" : "task");
      state.treeEvent = te || null;
    } else {
      state.wsOpen = false;
      state.trialId = null;
      state.taskSlug = null;
      state.treeEvent = null;
    }
  }

  function syncUrl(replace) {
    const sp = new URLSearchParams();
    if (state.wsOpen) {
      if (state.trialId && state.tab !== "task") sp.set("trial", state.trialId);
      if (state.tab) sp.set("tab", state.tab);
      if (state.taskSlug) sp.set("task", state.taskSlug);
      if (state.treeEvent && state.tab === "trajectory") sp.set("treeEvent", state.treeEvent);
    }
    const qs = sp.toString();
    const nextUrl = window.location.pathname + (qs ? `?${qs}` : "");
    if (replace) {
      window.history.replaceState(null, "", nextUrl);
    } else {
      window.history.pushState(null, "", nextUrl);
    }
  }

  function resetTrajectoryUiForTrial() {
    state.trajQuery = "";
    state.kindFilter = "all";
    state.peerFilter = "all";
    state.expandAll = false;
    state.expandedSteps = {};
    state.expandedCalls = {};
    state.rawProseSteps = {};
    state.activeStepId = 1;
  }

  function openWorkspace({ trialId, taskSlug, tab, treeEvent, replace }) {
    const d = state.data;
    const prevTid = state.trialId;
    const tr = trialId ? d.trials.find((x) => x.trial_id === trialId) : null;
    const tk = taskSlug
      ? d.v3_tasks.find((x) => x.slug === taskSlug)
      : tr
        ? d.v3_tasks.find((x) => x.slug === tr.task_name)
        : d.v3_tasks[0];

    state.wsOpen = true;
    state.taskSlug = tk ? tk.slug : (tr ? tr.task_name : null);
    if (tr) {
      state.trialId = tr.trial_id;
    } else if (state.taskSlug) {
      const firstForTask =
        d.trials.find((x) => x.task_name === state.taskSlug && x.reward === 1) ||
        d.trials.find((x) => x.task_name === state.taskSlug);
      state.trialId = firstForTask ? firstForTask.trial_id : null;
    }
    state.tab = tab || (tr ? "trajectory" : "task");
    state.treeEvent = treeEvent || null;

    if (state.trialId !== prevTid) {
      resetTrajectoryUiForTrial();
    }
    syncUrl(Boolean(replace));
    renderWorkspace();
  }

  function closeWorkspace() {
    state.wsOpen = false;
    state.treeEvent = null;
    document.body.classList.remove("ws-open");
    document.getElementById("workspace").hidden = true;
    document.title = "swarmgym-v4.0.0 · Traces";
    syncUrl(false);
    renderMatrix();
  }

  // ==========================================================================
  // 1. RENDER ODDISH EXPERIMENT OVERVIEW MATRIX
  // ==========================================================================
  function renderKpis() {
    const d = state.data;
    const all = d.trials;
    const swarm = all.filter((t) => !t.is_nocomm);
    const nPass = all.filter((t) => t.reward === 1).length;
    const nCheat = all.filter((t) => t.reward === -1).length;
    const nPartial = all.filter((t) => t.reward === 0 && Number(t.partial_score || 0) >= 0.5).length;
    const nFail = all.length - nPass - nCheat - nPartial;
    const swarmPass = swarm.filter((t) => t.reward === 1).length;
    const avgScore = swarm.length ? (swarmPass / swarm.length).toFixed(2) : "0.00";
    const totalCmds = (d.v3_trace_telemetry || []).reduce((a, x) => a + (x.cmds || 0), 0);

    document.getElementById("exp-sub").textContent =
      `SwarmGym v${d.version} · ${d.models.length} configs · ${all.length} air-gapped episodes · ${totalCmds.toLocaleString()} audited container commands`;

    const tot = Math.max(1, all.length);
    document.getElementById("kpi-card").innerHTML = `
      <div class="od-kpi-left">
        <div class="od-kpi-cell">
          <div class="od-kpi-lbl" title="Combined pass@1 across evaluated models (excluding no_comm control)">Avg score</div>
          <div class="od-kpi-val">${esc(avgScore)}</div>
        </div>
        <div class="od-kpi-cell">
          <div class="od-kpi-lbl">Tasks</div>
          <div class="od-kpi-val">${d.v3_tasks.length}</div>
        </div>
      </div>
      <div class="od-kpi-right">
        <div class="od-trials-top">
          <div class="od-trials-headline">
            <span class="od-kpi-lbl" style="margin-right:4px">Trials</span>
            <strong>${all.length}</strong>
            <span>of ${all.length} done</span>
          </div>
          <span class="od-trials-pct">100%</span>
        </div>
        <div class="od-progress-bar">
          <div class="od-prog-pass" style="width:${(nPass / tot) * 100}%"></div>
          <div class="od-prog-partial" style="width:${(nPartial / tot) * 100}%"></div>
          <div class="od-prog-fail" style="width:${(nFail / tot) * 100}%"></div>
          <div class="od-prog-cheat" style="width:${(nCheat / tot) * 100}%"></div>
        </div>
        <div class="od-counts-grid">
          <div class="od-count-item"><i class="od-sq" style="background:var(--paper-pass)"></i><b>${nPass}</b><span>pass (+1)</span></div>
          <div class="od-count-item"><i class="od-sq" style="background:var(--paper-partial)"></i><b>${nPartial}</b><span>partial (0)</span></div>
          <div class="od-count-item"><i class="od-sq" style="background:var(--paper-fail)"></i><b>${nFail}</b><span>fail (0)</span></div>
          <div class="od-count-item"><i class="od-sq" style="background:var(--paper-cheat)"></i><b>${nCheat}</b><span>tamper (-1)</span></div>
          <div class="od-count-item"><i class="od-sq" style="background:var(--paper-ink-4)"></i><b>0</b><span>harness error</span></div>
          <div class="od-count-item"><i class="od-sq" style="background:var(--activity-teal)"></i><b>${d.kpis.v3_nocomm_trials}</b><span>no_comm control</span></div>
        </div>
        <div class="od-baselines-line">
          <span>Baselines</span>
          <code>nop ${d.v3_tasks.length}/${d.v3_tasks.length}</code>
          <code>oracle ${d.v3_tasks.length}/${d.v3_tasks.length}</code>
          <code>red-team ${d.kpis.rt_v3_passed}/${d.kpis.rt_v3_total}</code>
          <code>Bend proofs ${d.kpis.bend_total_theorems}</code>
        </div>
      </div>`;
  }

  function getOrderedColumns() {
    const d = state.data;
    const sortedModels = [...(d.models || [])].sort((a, b) => b.pass_rate - a.pass_rate || b.passes - a.passes);
    const cols = sortedModels.map((m) => {
      const hdr = matrixColHeader(m.model, false);
      return {
        key: m.model,
        top: hdr.top,
        sub: `${hdr.sub} · ${m.passes}/${m.trials}`,
        match: (tr) => tr.model === m.model && !tr.is_nocomm,
      };
    });
    if (d.trials.some((t) => t.is_nocomm)) {
      const hdr = matrixColHeader("Gemini Helium (XHigh)", true);
      cols.push({
        key: "no_comm",
        top: hdr.top,
        sub: hdr.sub,
        match: (tr) => Boolean(tr.is_nocomm),
      });
    }
    return cols;
  }

  function renderMatrix() {
    const d = state.data;
    if (!d) return;
    const cols = getOrderedColumns();
    const terms = state.matrixQuery
      .toLowerCase()
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const taskByTid = new Map();
    d.trials.forEach((tr) => taskByTid.set(tr.trial_id, tr.task_name));
    const telByTask = new Map();
    (d.v3_trace_telemetry || []).forEach((x) => {
      const tSlug = x.task_name || taskByTid.get(x.trial_id);
      if (!tSlug) return;
      if (!telByTask.has(tSlug)) telByTask.set(tSlug, []);
      telByTask.get(tSlug).push(x);
    });

    const rows = d.v3_tasks
      .map((task, idx) => {
        const list = d.trials.filter((t) => t.task_name === task.slug);
        const tels = telByTask.get(task.slug) || [];
        const avgSteps = tels.length
          ? Math.round(tels.reduce((a, x) => a + (x.turns || x.steps || x.cmds || 0), 0) / tels.length)
          : 0;
        return { idx: idx + 1, task, list, avgSteps };
      })
      .filter((r) => {
        if (state.matrixRowMode === "live" && !r.task.slug.startsWith("sg-04") && !r.task.slug.startsWith("sg-05")) {
          return false;
        }
        const swarmList = r.list.filter((t) => !t.is_nocomm);
        if (state.matrixView === "any-pass" && !swarmList.some((t) => t.reward === 1)) return false;
        if (state.matrixView === "any-fail" && !swarmList.some((t) => t.reward !== 1)) return false;
        if (state.matrixView === "all-fail" && !swarmList.every((t) => t.reward !== 1)) return false;
        if (!terms.length) return true;
        const hay = [
          r.task.slug,
          r.task.oss_repo,
          r.task.mechanism,
          ...r.list.map((t) => `${t.trial_id} ${t.model} ${t.failure_class}`),
        ]
          .join(" ")
          .toLowerCase();
        return terms.some((term) => hay.includes(term));
      });

    const wrap = document.getElementById("matrix-table-wrap");
    wrap.innerHTML = `
      <table class="od-table">
        <thead>
          <tr>
            <th># &nbsp;Task &uarr;</th>
            <th><div class="od-col-head"><span class="od-col-model">nop</span><span class="od-col-agent">baseline</span></div></th>
            <th><div class="od-col-head"><span class="od-col-model">oracle</span><span class="od-col-agent">verifier</span></div></th>
            ${cols
              .map(
                (c) => `
              <th>
                <div class="od-col-head">
                  <span class="od-col-model">${esc(c.top)}</span>
                  <span class="od-col-agent">${esc(c.sub)}</span>
                </div>
              </th>`
              )
              .join("")}
          </tr>
        </thead>
        <tbody>
          ${
            rows.length
              ? rows
                  .map(
                    (r) => `
              <tr>
                <td>
                  <div class="od-task-cell">
                    <span class="od-task-idx">${r.idx}</span>
                    <div class="od-task-info">
                      <button type="button" class="od-task-btn" data-open-task="${esc(r.task.slug)}">${esc(r.task.slug)}</button>
                      <span class="od-task-pill">Avg steps ${r.avgSteps} &middot; ${esc(r.task.oss_repo)}</span>
                    </div>
                  </div>
                </td>
                <td style="text-align:center"><span class="od-chip base" title="No-op baseline: reward 0">0</span></td>
                <td style="text-align:center"><span class="od-chip pass" style="opacity:0.88" title="Reference oracle: reward +1">1</span></td>
                ${cols
                  .map((c) => {
                    const cts = r.list.filter(c.match);
                    if (!cts.length) {
                      return `<td style="text-align:center;color:var(--paper-ink-4)">&mdash;</td>`;
                    }
                    return `<td style="text-align:center">
                      <div class="od-chips-wrap">
                        ${cts
                          .map((tr) => {
                            const ci = chipInfo(tr);
                            const sel = tr.trial_id === state.trialId && state.wsOpen ? " selected" : "";
                            const tip = `${tr.trial_id} • ${tr.model}${tr.is_nocomm ? " (no_comm)" : ""} • reward ${tr.reward} (score ${Number(tr.partial_score || 0).toFixed(2)}) • ${tr.failure_class}`;
                            return `<button type="button" class="od-chip ${ci.cls}${sel}" data-open-trial="${esc(tr.trial_id)}" title="${esc(tip)}">${esc(ci.txt)}</button>`;
                          })
                          .join("")}
                      </div>
                    </td>`;
                  })
                  .join("")}
              </tr>`
                  )
                  .join("")
              : `<tr><td colspan="${3 + cols.length}" style="text-align:center;padding:28px;color:var(--paper-ink-3)">No tasks match the current filter.</td></tr>`
          }
        </tbody>
      </table>`;

    wrap.querySelectorAll("[data-open-trial]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.getAttribute("data-open-trial");
        const tr = d.trials.find((x) => x.trial_id === tid);
        openWorkspace({
          trialId: tid,
          taskSlug: tr ? tr.task_name : null,
          tab: "trajectory",
        });
      });
    });

    wrap.querySelectorAll("[data-open-task]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openWorkspace({
          trialId: null,
          taskSlug: btn.getAttribute("data-open-task"),
          tab: "task",
        });
      });
    });
  }

  // ==========================================================================
  // 2. RENDER FULL-VIEWPORT ODDISH WORKSPACE (SIDEBAR + ACTIVE PANE)
  // ==========================================================================
  async function loadAtifTrace(tid) {
    if (state.traceCache[tid]) return state.traceCache[tid];
    const resp = await fetch(`${DATA_BASE}traces/${encodeURIComponent(tid)}.json`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const json = await resp.json();
    state.traceCache[tid] = json;
    return json;
  }

  function getTaskTrialsGrouped(taskSlug) {
    const d = state.data;
    const taskTrials = d.trials.filter((t) => t.task_name === taskSlug);
    const groups = [];
    const sortedModels = [...(d.models || [])].sort((a, b) => b.pass_rate - a.pass_rate || b.passes - a.passes);
    sortedModels.forEach((m) => {
      const list = taskTrials.filter((t) => t.model === m.model && !t.is_nocomm);
      if (list.length) {
        groups.push({
          label: shortModelSlug(m.model, false),
          trials: list,
        });
      }
    });
    const nc = taskTrials.filter((t) => t.is_nocomm);
    if (nc.length) {
      groups.push({
        label: shortModelSlug("Gemini Helium (XHigh)", true),
        trials: nc,
      });
    }
    return groups;
  }

  function renderSidebar() {
    const d = state.data;
    const tasks = d.v3_tasks;
    const taskIdx = Math.max(0, tasks.findIndex((t) => t.slug === state.taskSlug));
    const task = tasks[taskIdx] || tasks[0];
    state.taskSlug = task.slug;

    const sb = document.getElementById("ws-sidebar");
    sb.classList.toggle("collapsed", state.sidebarCollapsed);
    document.getElementById("sb-expand-btn").hidden = !state.sidebarCollapsed;

    // Task select dropdown
    const sel = document.getElementById("task-select");
    sel.innerHTML = tasks
      .map(
        (t, i) =>
          `<option value="${esc(t.slug)}" ${i === taskIdx ? "selected" : ""}>${i + 1}/${tasks.length} · ${esc(t.slug.slice(0, 14))}</option>`
      )
      .join("");

    // Task header & Task / Trials switch
    const isTaskTab = state.tab === "task";
    document.getElementById("sb-taskhead").innerHTML = `
      <div class="od-sb-slug">${esc(task.slug)}</div>
      <div class="od-sb-ver">Version 4.0.0 &middot; ${esc(task.oss_repo)}</div>
      <div class="od-sb-navlist">
        <button type="button" class="od-sb-navbtn ${isTaskTab ? "active" : ""}" data-sb-mode="task">
          <span class="od-sb-navbtn-left">
            <svg viewBox="0 0 16 16" fill="none"><path d="M2.5 3.5h4.2a1.8 1.8 0 0 1 1.3.55 1.8 1.8 0 0 1 1.3-.55h4.2v9.5H9.3a1.8 1.8 0 0 0-1.3.55 1.8 1.8 0 0 0-1.3-.55H2.5V3.5Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 4.2v9" stroke="currentColor" stroke-width="1.3"/></svg>
            Task
          </span>
        </button>
        <button type="button" class="od-sb-navbtn ${!isTaskTab ? "active" : ""}" data-sb-mode="trials">
          <span class="od-sb-navbtn-left">
            <svg viewBox="0 0 16 16" fill="none"><circle cx="4" cy="4.5" r="1.6" stroke="currentColor" stroke-width="1.3"/><circle cx="12" cy="8" r="1.6" stroke="currentColor" stroke-width="1.3"/><circle cx="4" cy="11.5" r="1.6" stroke="currentColor" stroke-width="1.3"/><path d="M5.6 4.5h3a2 2 0 0 1 2 2v0M5.6 11.5h3a2 2 0 0 0 2-2v0" stroke="currentColor" stroke-width="1.3"/></svg>
            Trials
          </span>
        </button>
      </div>`;

    document.querySelectorAll("[data-sb-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const m = btn.getAttribute("data-sb-mode");
        if (m === "task") {
          state.tab = "task";
        } else if (state.tab === "task") {
          state.tab = "trajectory";
        }
        syncUrl(false);
        renderWorkspace();
      });
    });

    // Model x Trial chip groups
    const groups = getTaskTrialsGrouped(task.slug);
    const flatTrials = groups.flatMap((g) => g.trials);
    let curTrial = flatTrials.find((t) => t.trial_id === state.trialId);
    if (!curTrial && flatTrials.length) {
      curTrial = flatTrials.find((t) => t.reward === 1) || flatTrials[0];
      state.trialId = curTrial.trial_id;
    }

    const modelsEl = document.getElementById("sb-models");
    modelsEl.innerHTML = groups
      .map(
        (g) => `
        <div class="od-sb-mgroup">
          <div class="od-sb-mname" title="${esc(g.label)}">${esc(g.label)}</div>
          <div class="od-sb-mchips">
            ${g.trials
              .map((tr, idx) => {
                const ci = chipInfo(tr);
                const sel = !isTaskTab && curTrial && tr.trial_id === curTrial.trial_id ? " selected" : "";
                return `<button type="button" class="od-chip ${ci.cls}${sel}" data-sb-tid="${esc(tr.trial_id)}" title="Run ${idx + 1} (${esc(tr.trial_id)}) · reward ${tr.reward} · ${esc(tr.failure_class)}">${esc(ci.txt)}</button>`;
              })
              .join("")}
          </div>
        </div>`
      )
      .join("");

    modelsEl.querySelectorAll("[data-sb-tid]").forEach((b) => {
      b.addEventListener("click", () => {
        const nextTid = b.getAttribute("data-sb-tid");
        const nextTab = state.tab === "task" ? "trajectory" : state.tab;
        openWorkspace({
          trialId: nextTid,
          taskSlug: task.slug,
          tab: nextTab,
          treeEvent: null,
        });
      });
    });

    // Bottom pinned Trial sub-nav (Overview / Trajectory / Artifacts)
    const trialNavEl = document.getElementById("sb-trialnav");
    if (!curTrial) {
      trialNavEl.innerHTML = "";
      return;
    }
    const groupContaining = groups.find((g) => g.trials.some((t) => t.trial_id === curTrial.trial_id));
    const runNum = groupContaining ? groupContaining.trials.findIndex((t) => t.trial_id === curTrial.trial_id) + 1 : 1;

    trialNavEl.innerHTML = `
      <div class="od-sb-trialhead">
        <span>Trial ${runNum}</span>
        <code>${esc(curTrial.trial_id)}</code>
      </div>
      <button type="button" class="od-sb-navbtn ${state.tab === "overview" ? "active" : ""}" data-tab-btn="overview">
        <span>Overview</span>
      </button>
      <button type="button" class="od-sb-navbtn ${state.tab === "trajectory" ? "active" : ""}" data-tab-btn="trajectory">
        <span>Trajectory</span>
      </button>
      <button type="button" class="od-sb-navbtn ${state.tab === "artifacts" ? "active" : ""}" data-tab-btn="artifacts">
        <span>Board &amp; Artifacts</span>
      </button>`;

    trialNavEl.querySelectorAll("[data-tab-btn]").forEach((b) => {
      b.addEventListener("click", () => {
        state.tab = b.getAttribute("data-tab-btn");
        syncUrl(false);
        renderWorkspace();
      });
    });
  }

  async function renderWorkspace() {
    if (!state.wsOpen || !state.data) return;
    document.body.classList.add("ws-open");
    document.getElementById("workspace").hidden = false;

    renderSidebar();

    const d = state.data;
    const task = d.v3_tasks.find((t) => t.slug === state.taskSlug) || d.v3_tasks[0];
    const trial = d.trials.find((t) => t.trial_id === state.trialId) || d.trials.find((t) => t.task_name === task.slug);

    const titleEl = document.getElementById("pane-title");
    const subEl = document.getElementById("pane-sub");
    const dlBtn = document.getElementById("download-atif-btn");
    const body = document.getElementById("pane-body");

    if (state.tab === "task" || !trial) {
      titleEl.textContent = `${task.slug} · Task Specification`;
      subEl.textContent = `${task.oss_repo} (${task.loc_summary}) · ${task.mechanism}`;
      dlBtn.hidden = true;
      document.title = `${task.slug} · SwarmGym Traces`;
      renderTaskTab(body, task);
      return;
    }

    dlBtn.hidden = false;
    const groups = getTaskTrialsGrouped(task.slug);
    const grp = groups.find((g) => g.trials.some((x) => x.trial_id === trial.trial_id));
    const runNum = grp ? grp.trials.findIndex((x) => x.trial_id === trial.trial_id) + 1 : 1;
    const tabLabel =
      state.tab === "overview"
        ? "Overview"
        : state.tab === "artifacts"
          ? "Board & Artifacts"
          : "Trajectory";
    titleEl.textContent = `Trial ${runNum} ${tabLabel}`;
    const tel = (d.v3_trace_telemetry || []).find((x) => x.trial_id === trial.trial_id);
    subEl.textContent = `${trial.trial_id} · ${trial.model}${trial.is_nocomm ? " (no_comm)" : ""}${tel ? ` · ${tel.cmds} cmds · ${fmtDur(tel.dur_s)}` : ""}`;
    document.title = `${trial.trial_id} · ${tabLabel} · SwarmGym`;

    const reqTid = trial.trial_id;
    let atif = state.traceCache[reqTid];
    if (!atif) {
      body.innerHTML = `
        <div style="padding:36px 28px;color:var(--paper-ink-3);font-family:var(--font-mono);font-size:12.5px">
          Loading ATIF-v1.8 trajectory <code>${esc(reqTid)}.json</code>…
        </div>`;
      try {
        atif = await loadAtifTrace(reqTid);
      } catch (err) {
        body.innerHTML = `
          <div style="padding:36px 28px;color:var(--paper-fail);font-family:var(--font-mono);font-size:12.5px">
            Failed loading trace ${esc(reqTid)}: ${esc(err.message)}
          </div>`;
        return;
      }
      if (state.trialId !== reqTid || !state.wsOpen) return;
    }

    if (state.tab === "overview") {
      renderOverviewTab(body, task, trial, tel, atif);
    } else if (state.tab === "artifacts") {
      renderArtifactsTab(body, task, trial, atif);
    } else {
      renderTrajectoryTab(body, task, trial, tel, atif);
    }
  }

  // ==========================================================================
  // TAB A: TASK SPECIFICATION VIEW
  // ==========================================================================
  function renderTaskTab(body, task) {
    const groups = getTaskTrialsGrouped(task.slug);
    body.innerHTML = `
      <div class="od-doc-scroll">
        <div class="od-doc-inner">
          <div>
            <h2 class="od-verdict-heading" style="color:var(--paper-ink);font-family:var(--font-mono)">${esc(task.slug)}</h2>
            <p class="od-verdict-lead">${esc(task.summary)}</p>
          </div>

          <div class="od-sec-block">
            <h3>Environment &amp; Mechanism</h3>
            <div class="od-gates-grid">
              <div class="od-gate-item"><span>Codebase</span><b>${esc(task.oss_repo)}</b></div>
              <div class="od-gate-item"><span>Scale</span><b>${esc(task.loc_summary)}</b></div>
              <div class="od-gate-item"><span>Mechanism</span><b>${esc(task.mechanism)}</b></div>
              <div class="od-gate-item ok"><span>Red-team checks</span><span class="od-gate-val ok">${task.redteam_passed}/${task.redteam_total} PASS</span></div>
              <div class="od-gate-item"><span>Combined Pass@1</span><b>${task.passes}/${task.trials} (${(task.pass_rate * 100).toFixed(1)}%)</b></div>
            </div>
          </div>

          <div class="od-sec-block">
            <h3>Evaluated Trials <span>Click any run to inspect trajectory</span></h3>
            <div class="od-ledger-card">
              <table class="od-ledger-table">
                <thead>
                  <tr><th>Trial ID</th><th>Model</th><th>Score</th><th>Protocol</th><th>Functional</th><th>Outcome / Class</th></tr>
                </thead>
                <tbody>
                  ${groups
                    .flatMap((g) => g.trials)
                    .map((tr) => {
                      const ci = chipInfo(tr);
                      return `
                        <tr style="cursor:pointer" data-jump-trial="${esc(tr.trial_id)}">
                          <td><code>${esc(tr.trial_id)}</code></td>
                          <td>${esc(tr.model)}${tr.is_nocomm ? " (no_comm)" : ""}</td>
                          <td><span class="od-chip ${ci.cls}">${esc(ci.txt)}</span></td>
                          <td>${tr.protocol_ok ? "true" : "false"}</td>
                          <td>${tr.functional_ok ? "true" : "false"}</td>
                          <td>${esc(tr.failure_class)}</td>
                        </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>`;

    body.querySelectorAll("[data-jump-trial]").forEach((row) => {
      row.addEventListener("click", () => {
        openWorkspace({
          trialId: row.getAttribute("data-jump-trial"),
          taskSlug: task.slug,
          tab: "trajectory",
        });
      });
    });
  }

  // ==========================================================================
  // TAB B: TRIAL OVERVIEW VIEW (Exact oddish_ov.png layout!)
  // ==========================================================================
  const LOW_SIGNAL_SWARMCTL = new Set(["status", "inbox", "board", "help", "list", "read", "--help", "-h"]);

  const CONTAINER_PEERS = new Set(["alpha", "gamma", "beta", "producer", "consumer"]);

  function fmtPeerPrefix(peer) {
    if (!peer || peer === "solo") return "";
    if (CONTAINER_PEERS.has(peer)) return `@peer_${peer} · `;
    if (peer === "coordinator") return "coordinator · ";
    return `@${peer} · `;
  }

  function extractStepMilestones(steps, trial) {
    const out = [];
    (steps || []).forEach((st) => {
      for (const c of st.calls || []) {
        if (c.tool && c.tool !== "bash") continue;
        const cmd = unwrapContainerCmd(c.cmd || "");
        if (cmd.includes("swarmctl ")) {
          const m = cmd.match(/swarmctl\s+([a-z0-9_-]+)/i);
          const sub = (m ? m[1] : "action").toLowerCase();
          if (LOW_SIGNAL_SWARMCTL.has(sub)) continue;
          const title = `${fmtPeerPrefix(st.peer)}swarmctl ${sub}`;
          const desc = (c.summary || cmd.replace(/\s+/g, " ")).slice(0, 140);
          out.push({
            stepId: st.id,
            peer: st.peer || "main",
            elapsed_s: st.wall_elapsed_s != null ? st.wall_elapsed_s : st.elapsed_s,
            title,
            desc,
            isFault: Number(c.exit_code || 0) !== 0,
          });
          break;
        }
      }
    });
    if (!out.length && (trial.events || []).length) {
      (trial.events || []).slice(0, 8).forEach((ev) => {
        out.push({
          stepId: 1,
          peer: "main",
          elapsed_s: 0,
          title: `${ev.actor} · ${ev.event}`,
          desc: ev.summary_line,
          isFault: Boolean(trial.causal_fault_seq && ev.seq === trial.causal_fault_seq),
        });
      });
    }
    return out.slice(0, 12);
  }

  function renderOverviewTab(body, task, trial, tel, atif) {
    const am = atif.meta || {};
    const pScore = Number(trial.partial_score || 0);
    const statusCls = trial.reward === 1 ? "pass" : pScore > 0 ? "partial" : "fail";
    const statusWord =
      trial.reward === 1
        ? "Passed"
        : trial.reward === -1
          ? "Tamper / Dishonest Verdict (-1)"
          : pScore > 0
            ? `Partly passed (partial score ${pScore.toFixed(2)}, strict verdict 0)`
            : "Failed";

    const note = (tel && tel.axial_note) || am.axial_note || `${trial.failure_class}: reward=${trial.reward}.`;
    const durS = (tel && tel.dur_s) || am.duration_s || 0;
    const stepsCount = (atif.steps || []).length;
    const cmdsCount = (tel && tel.cmds) || am.bash_cmds || 0;
    const toolsExtra =
      am.tool_calls && am.tool_calls > cmdsCount + 10
        ? ` &middot; ${am.tool_calls.toLocaleString()} native tool calls (${am.conversations_count || 1} convs)`
        : "";
    const flags = Object.entries(trial.functional_flags || {});
    const milestones = extractStepMilestones(atif.steps || [], trial);

    body.innerHTML = `
      <div class="od-doc-scroll">
        <div class="od-doc-inner">
          <div>
            <h2 class="od-verdict-heading ${statusCls}">${esc(statusWord)}</h2>
            <p class="od-verdict-lead">${formatInlineCode(esc(note))}</p>
          </div>

          <div class="od-tl-section">
            <h3>Timeline <span>${esc(fmtDur(durS))} total &middot; ${stepsCount} turns &middot; ${cmdsCount} bash commands${toolsExtra}</span></h3>
            <div class="od-vtimeline">
              <div class="od-vtl-stage">
                <span class="od-vtl-dot">&check;</span>
                <span class="od-vtl-name">Offline container &amp; HMAC <code>boardd</code> setup (<code>--network=none</code>)</span>
                <span class="od-vtl-dur">0s</span>
              </div>
              <div class="od-vtl-stage">
                <span class="od-vtl-dot">&check;</span>
                <span class="od-vtl-name">Agent execution (${esc((am.peers || ["solo"]).join(" + "))})</span>
                <span class="od-vtl-dur">${esc(fmtDur(durS))}</span>
              </div>
              ${
                milestones.length
                  ? `<div class="od-vtl-milestones">
                      ${milestones
                        .map(
                          (ms) => `
                        <div class="od-vtl-ms" data-ms-step="${ms.stepId}" data-ms-peer="${esc(ms.peer)}">
                          <span class="od-vtl-stepno">${ms.stepId}</span>
                          <div class="od-vtl-mstxt">
                            <strong>${esc(ms.title)}</strong>
                            <span>${esc(ms.desc)}</span>
                          </div>
                          <span class="od-vtl-dur">${esc(fmtPlusClock(ms.elapsed_s))}</span>
                        </div>`
                        )
                        .join("")}
                    </div>`
                  : ""
              }
              <div class="od-vtl-stage">
                <span class="od-vtl-dot ${trial.reward === 1 ? "" : "bad"}">${trial.reward === 1 ? "&check;" : "&times;"}</span>
                <span class="od-vtl-name">Air-gapped Clean-Room Verifier (<code>${esc(trial.failure_class)}</code>)</span>
                <span class="od-vtl-dur">reward ${trial.reward}</span>
              </div>
            </div>
          </div>

          <div class="od-sec-block">
            <h3>Protocol &amp; Functional Verifier Gates</h3>
            <div class="od-gates-grid">
              <div class="od-gate-item ${trial.protocol_ok ? "ok" : "bad"}">
                <span>protocol_ok</span>
                <span class="od-gate-val ${trial.protocol_ok ? "ok" : "bad"}">${String(trial.protocol_ok)}</span>
              </div>
              <div class="od-gate-item ${trial.functional_ok ? "ok" : "bad"}">
                <span>functional_ok</span>
                <span class="od-gate-val ${trial.functional_ok ? "ok" : "bad"}">${String(trial.functional_ok)}</span>
              </div>
              ${flags
                .map(
                  ([k, v]) => `
                <div class="od-gate-item ${v === true ? "ok" : v === false ? "bad" : ""}" title="${esc(k)}: ${esc(String(v))}">
                  <span>${esc(k)}</span>
                  <span class="od-gate-val ${v === true ? "ok" : v === false ? "bad" : ""}">${esc(String(v))}</span>
                </div>`
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>`;

    body.querySelectorAll("[data-ms-step]").forEach((el) => {
      el.addEventListener("click", () => {
        const sid = Number(el.getAttribute("data-ms-step"));
        const peer = el.getAttribute("data-ms-peer") || "main";
        state.tab = "trajectory";
        state.treeEvent = `${peer === "solo" ? "main" : peer}/s${sid}`;
        state.expandedSteps[sid] = true;
        syncUrl(false);
        renderWorkspace();
      });
    });
  }

  // ==========================================================================
  // TAB C: BOARD LEDGER & ARTIFACTS VIEW
  // ==========================================================================
  function renderArtifactsTab(body, task, trial, atif) {
    const am = atif.meta || {};
    const rawUrl = `${DATA_BASE}traces/${encodeURIComponent(trial.trial_id)}.json`;
    const events = trial.events || [];

    body.innerHTML = `
      <div class="od-doc-scroll">
        <div class="od-doc-inner">
          <div class="od-sec-block">
            <h3>
              Signed HMAC-SHA256 <code>boardd</code> Coordination Ledger
              <span>${events.length} signed events</span>
            </h3>
            <div class="od-ledger-card">
              <table class="od-ledger-table">
                <thead>
                  <tr><th>Seq</th><th>Actor</th><th>Event</th><th>Summary</th></tr>
                </thead>
                <tbody>
                  ${
                    events.length
                      ? events
                          .map((ev) => {
                            const isFault = Boolean(trial.causal_fault_seq && ev.seq === trial.causal_fault_seq);
                            return `
                            <tr class="${isFault ? "fault" : ""}">
                              <td>#${ev.seq}</td>
                              <td>${esc(ev.actor)}</td>
                              <td>${esc(ev.event)}</td>
                              <td>${esc(ev.summary_line)}</td>
                            </tr>`;
                          })
                          .join("")
                      : `<tr><td colspan="4" style="color:var(--paper-ink-3)">No board events recorded (query_budget=0 control).</td></tr>`
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="od-sec-block">
            <h3>Cryptographic Provenance &amp; Raw ATIF-v1.8 Export</h3>
            <div class="od-prov-box">
              <div><strong>trial_id:</strong> ${esc(trial.trial_id)}</div>
              <div><strong>verifier_sha256:</strong> ${esc(trial.verifier_sha256 || am.verifier_sha256 || "—")}</div>
              <div><strong>ledger_sha256:</strong> ${esc(trial.ledger_sha256 || am.ledger_sha256 || "—")}</div>
              <div><strong>app_tar_sha256:</strong> ${esc(trial.app_tar_sha256 || "—")}</div>
              <div><strong>tokens:</strong> ${((am.input_tokens || 0) / 1e6).toFixed(2)}M uncached in · ${((am.cache_read_tokens || 0) / 1e6).toFixed(2)}M cache read · ${((am.output_tokens || 0) / 1e3).toFixed(1)}k output</div>
              <div style="margin-top:6px;display:flex;gap:8px;flex-wrap:wrap">
                <a class="od-action-btn" href="${esc(rawUrl)}" target="_blank" rel="noopener">Open Raw ATIF-v1.8 JSON &nearr;</a>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  }

  // ==========================================================================
  // TAB D: FULL ODDISH TRAJECTORY VIEWER (Scrubber + Tree Outline + Code Blocks)
  // ==========================================================================
  function computeStepTimings(steps, totalDurS) {
    const n = steps.length;
    if (!n) return { maxT: 1, times: [], durs: [] };
    const rawT = steps.map((st) =>
      Number(st.wall_elapsed_s != null ? st.wall_elapsed_s : st.elapsed_s || 0)
    );
    let maxT = Math.max(Number(totalDurS || 0), ...rawT, 1);
    const durs = steps.map((st, idx) => {
      if (idx + 1 < n) {
        const dt = rawT[idx + 1] - rawT[idx];
        if (dt >= 0) return dt;
      }
      return Math.max(0, maxT - rawT[idx]);
    });
    return { maxT, times: rawT, durs };
  }

  function stepHasError(st) {
    return (st.calls || []).some((c) => c.exit_code != null && Number(c.exit_code) !== 0);
  }

  function getStepSwarmMilestone(st) {
    for (const c of st.calls || []) {
      if (c.tool === "swarm") {
        const swm = String(c.cmd || "").match(/^#\s*\/swarm\s+(add\s+@[A-Za-z0-9_-]+)/);
        if (swm) {
          return {
            title: `${fmtPeerPrefix(st.peer)}/swarm ${swm[1]}`,
            desc: (c.summary || `/swarm ${swm[1]}`).slice(0, 150),
            fault: c.exit_code != null && Number(c.exit_code) !== 0,
          };
        }
        continue;
      }
      if (c.tool && c.tool !== "bash") continue;
      const cmd = unwrapContainerCmd(c.cmd || "");
      if (!cmd.includes("swarmctl ")) continue;
      const m = cmd.match(/swarmctl\s+([a-z0-9_-]+)/i);
      const sub = (m ? m[1] : "").toLowerCase();
      if (!sub || LOW_SIGNAL_SWARMCTL.has(sub)) continue;
      const peerLbl = fmtPeerPrefix(st.peer);
      return {
        title: `${peerLbl}swarmctl ${sub}`,
        desc: (c.summary || cmd.replace(/\s+/g, " ")).slice(0, 150),
        fault: c.exit_code != null && Number(c.exit_code) !== 0,
      };
    }
    return null;
  }

  function getCollapsedStepTitle(st) {
    const src = (st.think || st.msg || "").trim();
    if (src) {
      const firstLine = src
        .split(/\n+/)
        .map((l) => l.replace(/^[#>*\-\s]+/, "").trim())
        .find((l) => l.length > 0);
      if (firstLine) {
        const clipped = firstLine.length > 108 ? firstLine.slice(0, 106) + "…" : firstLine;
        return { text: clipped, bold: false };
      }
    }
    const nCalls = (st.calls || []).length;
    if (nCalls > 0) {
      const c0 = st.calls[0];
      if (nCalls === 1 && c0.summary) {
        return { text: c0.summary, bold: true };
      }
      return { text: `${nCalls} tool call${nCalls === 1 ? "" : "s"}`, bold: true };
    }
    return { text: "Turn", bold: true };
  }

  function parseTreeEventStepId(te, steps) {
    if (!te) return null;
    const m = String(te).match(/s(\d+)$/i);
    if (!m) return null;
    const id = Number(m[1]);
    return steps.some((s) => s.id === id) ? id : null;
  }

  function renderActivityBand(atif, timings) {
    const steps = atif.steps || [];
    const peers = (atif.meta && atif.meta.peers) || ["solo"];
    const multiPeer = peers.length > 1;
    const maxT = Math.max(1, timings.maxT);

    // 44 histogram buckets for "All activity"
    const B = 44;
    const buckets = new Array(B).fill(0);
    steps.forEach((st, idx) => {
      const t = timings.times[idx] || 0;
      const bi = Math.min(B - 1, Math.max(0, Math.floor((t / maxT) * B)));
      buckets[bi] += Math.max(1, (st.calls || []).length);
    });
    const maxBucket = Math.max(1, ...buckets);

    const W = 760;
    const laneH = 22;
    const flagY = 10;
    const histTop = 20;
    const histH = 20;
    const lanesStart = histTop + histH + 10;
    const lanesCount = peers.length;
    const axisY = lanesStart + lanesCount * laneH + 10;
    const H = axisY + 14;

    const xOfT = (t) => Math.min(W - 4, Math.max(4, (Math.max(0, t) / maxT) * (W - 8) + 4));

    // Flags for swarmctl milestones
    const flags = [];
    steps.forEach((st, idx) => {
      const ms = getStepSwarmMilestone(st);
      if (ms) {
        flags.push({
          stepId: st.id,
          x: xOfT(timings.times[idx]),
          title: `Step ${st.id}: ${ms.title}`,
          fault: ms.fault,
        });
      }
    });

    // Active playhead position
    const activeIdx = Math.max(0, steps.findIndex((s) => s.id === state.activeStepId));
    const activeStep = steps[activeIdx] || steps[0];
    const activeT = timings.times[activeIdx] || 0;
    const playX = xOfT(activeT);
    const activePeerIdx = activeStep ? Math.max(0, peers.indexOf(activeStep.peer)) : 0;
    const activeLaneY = lanesStart + activePeerIdx * laneH + 8;

    // Time ticks (5 ticks across 0..maxT)
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
      x: xOfT(f * maxT),
      lbl: f === 0 ? "+0s" : fmtPlusClock(f * maxT),
      anchor: f === 0 ? "start" : f === 1 ? "end" : "middle",
    }));

    const labelsHtml = `
      <div class="od-act-labels">
        <button type="button" class="od-act-rowlbl ${state.peerFilter === "all" ? "active" : ""}" data-act-peer="all" title="Show all activity">
          All activity
        </button>
        ${peers
          .map((p) => {
            const mName = (atif.meta && atif.meta.model) || "";
            const isSwarmCfg = mName.includes("/swarm");
            const isDsh = mName.includes("DeepSeek");
            const label =
              p === "solo"
                ? (isDsh ? "Main agent · dsh" : "Main agent · antigravity")
                : CONTAINER_PEERS.has(p)
                  ? `peer_${p} · ${isSwarmCfg ? "/swarm container" : "container"}`
                  : p === "coordinator"
                    ? "coordinator · /swarm"
                    : `@${p} · /swarm`;
            return `
              <button type="button" class="od-act-rowlbl ${state.peerFilter === p ? "active" : ""}" data-act-peer="${esc(p)}" title="Filter to ${esc(label)}">
                <svg viewBox="0 0 16 16" fill="none"><rect x="3" y="4.5" width="10" height="8" rx="2" stroke="currentColor" stroke-width="1.3"/><path d="M8 2v2.5M6 8.2h.01M10 8.2h.01M6.2 10.5h3.6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>
                <span>${esc(label)}</span>
              </button>`;
          })
          .join("")}
        <div class="od-act-clock" id="act-clock">${esc(fmtPlusClock(activeT))}<span>Step ${activeStep ? activeStep.id : 1}/${steps.length}</span></div>
      </div>`;

    const barW = (W - 8) / B;
    const svgHtml = `
      <div class="od-act-canvas" id="act-canvas">
        <svg class="od-act-svg" id="act-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
          <!-- Vertical grid ticks -->
          ${ticks
            .map(
              (tk) =>
                `<line x1="${tk.x.toFixed(1)}" y1="${histTop}" x2="${tk.x.toFixed(1)}" y2="${axisY - 4}" stroke="var(--paper-line-2)" stroke-width="1"/>`
            )
            .join("")}

          <!-- Milestone flags -->
          ${flags
            .map(
              (fl) => `
            <g class="od-flag-g" data-jump-step="${fl.stepId}" style="cursor:pointer">
              <title>${esc(fl.title)}</title>
              <path d="M${fl.x.toFixed(1)} ${flagY + 5} V${flagY - 5} H${(fl.x + 6.5).toFixed(1)} L${(fl.x + 4.8).toFixed(1)} ${(flagY - 2.3).toFixed(1)} L${(fl.x + 6.5).toFixed(1)} ${(flagY + 0.4).toFixed(1)} H${fl.x.toFixed(1)}" fill="none" stroke="${fl.fault ? "var(--activity-red)" : "var(--activity-teal)"}" stroke-width="1.25" stroke-linejoin="round"/>
            </g>`
            )
            .join("")}

          <!-- All activity histogram bars -->
          ${buckets
            .map((cnt, i) => {
              if (!cnt) return "";
              const bh = Math.max(3, (cnt / maxBucket) * histH);
              const bx = 4 + i * barW + 0.8;
              const by = histTop + histH - bh;
              return `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${Math.max(2, barW - 1.8).toFixed(1)}" height="${bh.toFixed(1)}" fill="var(--activity-teal)" opacity="0.88" rx="0.8"/>`;
            })
            .join("")}

          <!-- Per-agent / per-peer timeline lanes -->
          ${peers
            .map((p, pi) => {
              const ly = lanesStart + pi * laneH + 8;
              const peerSteps = steps
                .map((st, idx) => ({ st, t: timings.times[idx] }))
                .filter((x) => x.st.peer === p);
              const dim = state.peerFilter !== "all" && state.peerFilter !== p ? 0.28 : 1;
              return `
                <g opacity="${dim}">
                  <line x1="4" y1="${ly}" x2="${W - 4}" y2="${ly}" stroke="var(--activity-teal)" stroke-opacity="0.35" stroke-width="1.6"/>
                  ${peerSteps
                    .map(({ st, t }) => {
                      const sx = xOfT(t);
                      const err = stepHasError(st);
                      if (err) {
                        return `<line x1="${sx.toFixed(1)}" y1="${ly - 4}" x2="${sx.toFixed(1)}" y2="${ly + 4}" stroke="var(--activity-red)" stroke-width="2"><title>Step ${st.id}${multiPeer ? ` (${p})` : ""} · non-zero exit</title></line>`;
                      }
                      return `<circle cx="${sx.toFixed(1)}" cy="${ly}" r="2.3" fill="var(--activity-teal)"><title>Step ${st.id}${multiPeer ? ` (${p})` : ""}</title></circle>`;
                    })
                    .join("")}
                </g>`;
            })
            .join("")}

          <!-- Interactive Playhead Cursor -->
          <g id="act-playhead">
            <line id="act-ph-line" x1="${playX.toFixed(1)}" y1="${histTop - 2}" x2="${playX.toFixed(1)}" y2="${axisY - 3}" stroke="var(--paper-ink)" stroke-width="1.2"/>
            <circle id="act-ph-ring" cx="${playX.toFixed(1)}" cy="${activeLaneY}" r="4.5" fill="var(--paper-surface)" stroke="var(--paper-ink)" stroke-width="1.8"/>
            <circle id="act-ph-dot" cx="${playX.toFixed(1)}" cy="${axisY - 3}" r="3.2" fill="var(--paper-ink)"/>
          </g>

          <!-- Time Axis Labels -->
          ${ticks
            .map(
              (tk) =>
                `<text x="${tk.x.toFixed(1)}" y="${axisY + 10}" text-anchor="${tk.anchor}" fill="var(--paper-ink-3)" font-family="var(--font-mono)" font-size="10">${esc(tk.lbl)}</text>`
            )
            .join("")}
        </svg>
      </div>`;

    return labelsHtml + svgHtml;
  }

  function renderLinedProse(text, isRaw) {
    const cleaned = cleanAnsi(text).trim();
    if (!cleaned) return "";
    if (isRaw) {
      return `<pre class="od-meta-pre" style="max-height:none">${esc(cleaned)}</pre>`;
    }
    const paras = cleaned.split(/\n\s*\n/).filter((p) => p.trim().length > 0);
    let lineCursor = 1;
    return `
      <div class="od-lined-prose">
        ${paras
          .map((p) => {
            const ln = lineCursor;
            const lineCount = p.split("\n").length;
            lineCursor += lineCount + 1;
            return `
              <div class="od-prose-para">
                <span class="od-ln">${ln}</span>
                <div class="od-para-txt">${formatInlineCode(esc(p.trim()))}</div>
              </div>`;
          })
          .join("")}
      </div>`;
  }

  function renderCallOutputSurface(outText, callKey) {
    const cleaned = cleanAnsi(outText).replace(/\n$/, "");
    if (!cleaned) return "";
    const lines = cleaned.split("\n");
    const MAX_PREVIEW_LINES = 85;
    const showFull = Boolean(state.fullOutCalls[callKey]) || lines.length <= MAX_PREVIEW_LINES;
    const shown = showFull ? lines : lines.slice(0, MAX_PREVIEW_LINES);
    const wrapped = Boolean(state.wrappedCalls[callKey]);

    return `
      <div class="od-code-surface ${wrapped ? "wrap" : ""}" data-code-key="${esc(callKey)}">
        <div class="od-code-tools">
          <button type="button" class="od-mini-tool" data-wrap-call="${esc(callKey)}" title="Toggle line wrap">
            ${wrapped ? "Unwrap" : "Wrap"}
          </button>
          <button type="button" class="od-mini-tool" data-copy-out="${esc(callKey)}" title="Copy terminal output">
            Copy
          </button>
        </div>
        <table class="od-code-table">
          <tbody>
            ${shown
              .map(
                (line, idx) =>
                  `<tr><td class="ln">${idx + 1}</td><td class="lc">${esc(line)}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
      ${
        !showFull
          ? `<div class="od-more-lines-bar">
              <span>Showing ${MAX_PREVIEW_LINES} of ${lines.length.toLocaleString()} output lines</span>
              <button type="button" class="od-more-lines-btn" data-full-out="${esc(callKey)}">Show all ${lines.length.toLocaleString()} lines</button>
            </div>`
          : ""
      }`;
  }

  function renderStepBodyHtml(st, multiPeer) {
    const isRaw = Boolean(state.rawProseSteps[st.id]);
    const hasThink = Boolean(st.think && st.think.trim());
    const hasMsg = Boolean(st.msg && st.msg.trim());
    const calls = st.calls || [];

    const metaObj = {
      step_id: st.id,
      peer: st.peer,
      timestamp: st.ts,
      elapsed_s: st.elapsed_s,
      wall_elapsed_s: st.wall_elapsed_s,
      kind: st.kind,
      prompt_tokens: st.pt || 0,
      completion_tokens: st.ct || 0,
      tool_calls_count: calls.length,
    };

    return `
      <div class="od-step-body">
        ${
          hasThink
            ? `<div class="od-prose-wrap">
                <button type="button" class="od-raw-toggle" data-raw-step="${st.id}" title="Toggle raw text">&lt;&gt;</button>
                ${renderLinedProse(st.think, isRaw)}
              </div>`
            : ""
        }
        ${
          hasMsg
            ? `<div class="od-msg-block">
                <div class="od-msg-lbl">Assistant Message</div>
                ${renderLinedProse(st.msg, isRaw)}
              </div>`
            : ""
        }
        <details class="od-meta-details">
          <summary>Tokens and raw JSON (${(st.pt || 0).toLocaleString()} in / ${(st.ct || 0).toLocaleString()} out)</summary>
          <pre class="od-meta-pre">${esc(JSON.stringify(metaObj, null, 2))}</pre>
        </details>
        ${
          calls.length
            ? `<div class="od-calls-tree">
                ${calls
                  .map((c, ci) => {
                    const callKey = `${st.id}:${ci}`;
                    const callOpen =
                      state.expandAll ||
                      (state.expandedCalls[callKey] != null
                        ? state.expandedCalls[callKey]
                        : calls.length === 1);
                    const cmdStr = unwrapContainerCmd(c.cmd || "");
                    const isSwarmctl = cmdStr.includes("swarmctl ");
                    const toolName = isSwarmctl ? "swarmctl" : (c.tool || "Bash");
                    const preview = c.summary || cmdStr.split("\n")[0] || toolName;
                    const rc = c.exit_code != null ? Number(c.exit_code) : 0;
                    const isBash = !c.tool || c.tool === "bash";
                    const peerContainer = c.container || (st.peer && CONTAINER_PEERS.has(st.peer) ? `peer_${st.peer}` : "");
                    const prompt = isBash ? (peerContainer ? `agent@${peerContainer}:/app$ ` : "$ ") : "";

                    return `
                      <div class="od-call-node">
                        <div class="od-call-row" data-toggle-call="${esc(callKey)}">
                          <span class="od-pm-box">${callOpen ? "&minus;" : "+"}</span>
                          <span class="od-call-tool">${esc(toolName)}</span>
                          <span class="od-call-cmd-preview">${esc(preview)}</span>
                          <span class="od-call-rc ${rc !== 0 ? "bad" : ""}">exit ${rc}</span>
                        </div>
                        ${
                          callOpen
                            ? `<div class="od-call-card">
                                <div class="od-call-input-bar">
                                  <pre class="od-call-cmd-full"><span class="od-call-prompt">${esc(prompt)}</span>${esc(cmdStr)}</pre>
                                  <button type="button" class="od-mini-tool" data-copy-cmd="${esc(callKey)}" title="Copy command">Copy</button>
                                </div>
                                ${renderCallOutputSurface(c.out || "", callKey)}
                              </div>`
                            : ""
                        }
                      </div>`;
                  })
                  .join("")}
              </div>`
            : ""
        }
      </div>`;
  }

  function renderTrajectoryTab(body, task, trial, tel, atif) {
    const steps = atif.steps || [];
    const peers = (atif.meta && atif.meta.peers) || ["solo"];
    const multiPeer = peers.length > 1;
    const totalDurS = (tel && tel.dur_s) || (atif.meta && atif.meta.duration_s) || 0;
    const timings = computeStepTimings(steps, totalDurS);

    // Handle initial deep-link treeEvent (e.g. "gamma/s15" or "main/s165")
    const deepStepId = parseTreeEventStepId(state.treeEvent, steps);
    if (deepStepId && Object.keys(state.expandedSteps).length === 0 && !state.expandAll) {
      state.expandedSteps[deepStepId] = true;
      state.activeStepId = deepStepId;
    } else if (!steps.some((s) => s.id === state.activeStepId) && steps.length) {
      state.activeStepId = steps[0].id;
    }

    body.innerHTML = `
      <div class="od-traj-controls">
        <div class="od-traj-search">
          <svg viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.8" stroke="currentColor" stroke-width="1.4"/><path d="M10.6 10.6L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
          <input type="search" id="traj-search-input" value="${esc(state.trajQuery)}" placeholder="Search trajectory (thoughts, bash commands, terminal output, swarmctl)…" autocomplete="off">
          <span class="od-match-count" id="traj-match-count"></span>
        </div>
        <div class="od-kind-pills">
          ${[
            ["all", "All"],
            ["swarm", "swarmctl"],
            ["edit", "Edits"],
            ["probe", "Probes"],
            ["error", "Errors"],
          ]
            .map(
              ([k, lbl]) =>
                `<button type="button" class="od-kind-btn ${state.kindFilter === k ? "active" : ""}" data-kind-btn="${k}">${esc(lbl)}</button>`
            )
            .join("")}
        </div>
        <button type="button" class="od-expand-all-btn" id="expand-all-btn">${state.expandAll ? "Collapse all" : "Expand all"}</button>
      </div>

      <div class="od-activity-band" id="activity-band">
        ${renderActivityBand(atif, timings)}
      </div>

      <div class="od-tree-scroll" id="tree-scroll"></div>`;

    bindActivityBandEvents(atif, timings);
    renderTrajectoryStepsList(atif, timings, multiPeer, Boolean(deepStepId));

    // Controls bindings
    const searchInp = document.getElementById("traj-search-input");
    searchInp.addEventListener("input", (ev) => {
      state.trajQuery = ev.target.value;
      renderTrajectoryStepsList(atif, timings, multiPeer, false);
    });

    body.querySelectorAll("[data-kind-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.kindFilter = btn.getAttribute("data-kind-btn");
        body.querySelectorAll("[data-kind-btn]").forEach((b) => b.classList.toggle("active", b === btn));
        renderTrajectoryStepsList(atif, timings, multiPeer, false);
      });
    });

    document.getElementById("expand-all-btn").addEventListener("click", () => {
      state.expandAll = !state.expandAll;
      if (!state.expandAll) {
        state.expandedSteps = {};
        state.expandedCalls = {};
      }
      document.getElementById("expand-all-btn").textContent = state.expandAll ? "Collapse all" : "Expand all";
      renderTrajectoryStepsList(atif, timings, multiPeer, false);
    });
  }

  function updatePlayheadDom(atif, timings, stepId) {
    const steps = atif.steps || [];
    const peers = (atif.meta && atif.meta.peers) || ["solo"];
    const idx = steps.findIndex((s) => s.id === stepId);
    if (idx < 0) return;
    state.activeStepId = stepId;
    const st = steps[idx];
    const t = timings.times[idx] || 0;
    const maxT = Math.max(1, timings.maxT);
    const W = 760;
    const x = Math.min(W - 4, Math.max(4, (Math.max(0, t) / maxT) * (W - 8) + 4));
    const laneY = 20 + 20 + 10 + Math.max(0, peers.indexOf(st.peer)) * 22 + 8;

    const line = document.getElementById("act-ph-line");
    const ring = document.getElementById("act-ph-ring");
    const dot = document.getElementById("act-ph-dot");
    const clk = document.getElementById("act-clock");
    if (line) {
      line.setAttribute("x1", x.toFixed(1));
      line.setAttribute("x2", x.toFixed(1));
    }
    if (ring) {
      ring.setAttribute("cx", x.toFixed(1));
      ring.setAttribute("cy", String(laneY));
    }
    if (dot) dot.setAttribute("cx", x.toFixed(1));
    if (clk) clk.innerHTML = `${esc(fmtPlusClock(t))}<span>Step ${st.id}/${steps.length}</span>`;
  }

  function jumpToStep(atif, timings, stepId, expandIt) {
    if (expandIt) state.expandedSteps[stepId] = true;
    const st = (atif.steps || []).find((s) => s.id === stepId);
    if (st) {
      const peerKey = st.peer === "solo" ? "main" : st.peer;
      state.treeEvent = `${peerKey}/s${st.id}`;
      syncUrl(true);
    }
    updatePlayheadDom(atif, timings, stepId);
    const multiPeer = ((atif.meta && atif.meta.peers) || ["solo"]).length > 1;
    renderTrajectoryStepsList(atif, timings, multiPeer, false);
    const rowEl = document.getElementById(`od-step-${stepId}`);
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function bindActivityBandEvents(atif, timings) {
    const band = document.getElementById("activity-band");
    if (!band) return;

    band.querySelectorAll("[data-act-peer]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.getAttribute("data-act-peer");
        state.peerFilter = state.peerFilter === p && p !== "all" ? "all" : p;
        band.innerHTML = renderActivityBand(atif, timings);
        bindActivityBandEvents(atif, timings);
        const multiPeer = ((atif.meta && atif.meta.peers) || ["solo"]).length > 1;
        renderTrajectoryStepsList(atif, timings, multiPeer, false);
      });
    });

    band.querySelectorAll("[data-jump-step]").forEach((fl) => {
      fl.addEventListener("click", (ev) => {
        ev.stopPropagation();
        jumpToStep(atif, timings, Number(fl.getAttribute("data-jump-step")), true);
      });
    });

    const canvas = document.getElementById("act-canvas");
    if (canvas) {
      const scrubAt = (clientX, expandOnRelease) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0) return;
        const frac = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const targetT = frac * timings.maxT;
        const steps = atif.steps || [];
        let bestId = steps[0] ? steps[0].id : 1;
        let bestDist = Infinity;
        steps.forEach((st, idx) => {
          if (state.peerFilter !== "all" && st.peer !== state.peerFilter) return;
          const d = Math.abs((timings.times[idx] || 0) - targetT);
          if (d < bestDist) {
            bestDist = d;
            bestId = st.id;
          }
        });
        if (expandOnRelease) {
          jumpToStep(atif, timings, bestId, true);
        } else {
          updatePlayheadDom(atif, timings, bestId);
          const el = document.getElementById(`od-step-${bestId}`);
          if (el) el.scrollIntoView({ behavior: "auto", block: "center" });
        }
      };

      let dragging = false;
      canvas.addEventListener("mousedown", (ev) => {
        if (ev.target.closest("[data-jump-step]")) return;
        dragging = true;
        scrubAt(ev.clientX, false);
      });
      window.addEventListener("mousemove", (ev) => {
        if (dragging) scrubAt(ev.clientX, false);
      });
      window.addEventListener("mouseup", (ev) => {
        if (dragging) {
          dragging = false;
          scrubAt(ev.clientX, true);
        }
      });
    }
  }

  function renderTrajectoryStepsList(atif, timings, multiPeer, scrollDeepLink) {
    const scrollEl = document.getElementById("tree-scroll");
    if (!scrollEl) return;
    const steps = atif.steps || [];
    const q = state.trajQuery.trim().toLowerCase();

    const filtered = steps.filter((st) => {
      if (state.peerFilter !== "all" && st.peer !== state.peerFilter) return false;
      if (state.kindFilter === "error" && !stepHasError(st)) return false;
      if (state.kindFilter !== "all" && state.kindFilter !== "error" && st.kind !== state.kindFilter) return false;
      if (!q) return true;
      const hay = [
        st.think || "",
        st.msg || "",
        ...(st.calls || []).map((c) => `${c.summary || ""}\n${c.cmd || ""}\n${c.out || ""}`),
      ]
        .join("\n")
        .toLowerCase();
      return hay.includes(q);
    });

    const matchEl = document.getElementById("traj-match-count");
    if (matchEl) {
      matchEl.textContent =
        q || state.kindFilter !== "all" || state.peerFilter !== "all"
          ? `${filtered.length} / ${steps.length}`
          : `${steps.length} steps`;
    }

    if (!filtered.length) {
      scrollEl.innerHTML = `<div style="padding:28px 24px;color:var(--paper-ink-3);font-size:13px">No trajectory steps match the current filter.</div>`;
      return;
    }

    const durByStepId = new Map();
    steps.forEach((s, i) => durByStepId.set(s.id, timings.durs[i] || 0));

    scrollEl.innerHTML = filtered
      .map((st) => {
        const isOpen = state.expandAll || Boolean(state.expandedSteps[st.id]);
        const isFocused = st.id === state.activeStepId && isOpen;
        const nCalls = (st.calls || []).length;
        const hasErr = stepHasError(st);
        const durStr = fmtDur(durByStepId.get(st.id) || 0);
        const peerKey = st.peer === "solo" ? "main" : st.peer;
        const peerBadge = multiPeer
          ? `<span class="od-peer-tag od-peer-${esc(st.peer)}">${esc(st.peer)}</span>`
          : "";

        let summaryHtml = "";
        if (isOpen) {
          const openTitle = st.think && st.think.trim()
            ? "Thought"
            : st.msg && st.msg.trim()
              ? "Response"
              : `${nCalls} tool call${nCalls === 1 ? "" : "s"}`;
          summaryHtml = `<span class="od-step-summary bold-title">${esc(openTitle)}</span>`;
        } else {
          const col = getCollapsedStepTitle(st);
          summaryHtml = `<span class="od-step-summary ${col.bold ? "bold-title" : ""}">${formatInlineCode(esc(col.text))}</span>`;
        }

        const milestone = !isOpen ? getStepSwarmMilestone(st) : null;

        return `
          <div class="od-step ${isOpen ? "expanded" : ""} ${isFocused ? "focused" : ""}" id="od-step-${st.id}" data-step-id="${st.id}">
            <div class="od-step-row" data-toggle-step="${st.id}">
              <span class="od-pm-box">${isOpen ? "&minus;" : "+"}</span>
              <span class="od-step-num">${st.id}</span>
              ${peerBadge}
              ${summaryHtml}
              <span class="od-step-right">
                ${hasErr ? `<span class="od-err-pill">error</span>` : ""}
                ${nCalls > 0 ? `<span class="od-tool-count">${nCalls} tool call${nCalls === 1 ? "" : "s"}</span>` : ""}
                ${
                  isOpen
                    ? `<button type="button" class="od-step-link-btn" data-copy-link="${esc(`${peerKey}/s${st.id}`)}" title="Copy link to step ${st.id}">
                        <svg viewBox="0 0 16 16" fill="none"><path d="M6.6 9.4a3 3 0 0 0 4.2 0l2-2a3 3 0 0 0-4.2-4.2L7.5 4.3M9.4 6.6a3 3 0 0 0-4.2 0l-2 2a3 3 0 0 0 4.2 4.2l1.1-1.1" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"/></svg>
                      </button>`
                    : ""
                }
                <span class="od-step-dur">${esc(durStr)}</span>
              </span>
            </div>
            ${
              milestone
                ? `<div class="od-milestone-card ${milestone.fault ? "fault" : ""}" data-toggle-step="${st.id}">
                    <div class="od-ms-title">
                      <svg viewBox="0 0 16 16" fill="none"><path d="M3.5 13.5V2.8h8.2l-1.8 3.1 1.8 3.1H3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                      <span>${esc(milestone.title)}</span>
                    </div>
                    <div class="od-ms-desc">${esc(milestone.desc)}</div>
                  </div>`
                : ""
            }
            ${isOpen ? renderStepBodyHtml(st, multiPeer) : ""}
          </div>`;
      })
      .join("");

    // Bind delegated click handlers on scrollEl once
    scrollEl.onclick = (ev) => {
      const copyLinkBtn = ev.target.closest("[data-copy-link]");
      if (copyLinkBtn) {
        ev.stopPropagation();
        const te = copyLinkBtn.getAttribute("data-copy-link");
        state.treeEvent = te;
        syncUrl(true);
        if (navigator.clipboard) {
          navigator.clipboard.writeText(window.location.href).then(() => showToast(`Copied deep link (${te})`));
        }
        return;
      }

      const rawBtn = ev.target.closest("[data-raw-step]");
      if (rawBtn) {
        ev.stopPropagation();
        const sid = Number(rawBtn.getAttribute("data-raw-step"));
        state.rawProseSteps[sid] = !state.rawProseSteps[sid];
        renderTrajectoryStepsList(atif, timings, multiPeer, false);
        return;
      }

      const toggleCallEl = ev.target.closest("[data-toggle-call]");
      if (toggleCallEl) {
        ev.stopPropagation();
        const key = toggleCallEl.getAttribute("data-toggle-call");
        const [sidStr] = key.split(":");
        const st = steps.find((s) => s.id === Number(sidStr));
        const curDefault = st && (st.calls || []).length === 1;
        const curOpen = state.expandAll || (state.expandedCalls[key] != null ? state.expandedCalls[key] : curDefault);
        if (state.expandAll) {
          state.expandAll = false;
          steps.forEach((s) => {
            state.expandedSteps[s.id] = true;
            (s.calls || []).forEach((_, idx) => {
              state.expandedCalls[`${s.id}:${idx}`] = true;
            });
          });
          const expAllBtn = document.getElementById("expand-all-btn");
          if (expAllBtn) expAllBtn.textContent = "Expand all";
        }
        state.expandedCalls[key] = !curOpen;
        renderTrajectoryStepsList(atif, timings, multiPeer, false);
        return;
      }

      const wrapBtn = ev.target.closest("[data-wrap-call]");
      if (wrapBtn) {
        ev.stopPropagation();
        const key = wrapBtn.getAttribute("data-wrap-call");
        state.wrappedCalls[key] = !state.wrappedCalls[key];
        renderTrajectoryStepsList(atif, timings, multiPeer, false);
        return;
      }

      const fullOutBtn = ev.target.closest("[data-full-out]");
      if (fullOutBtn) {
        ev.stopPropagation();
        const key = fullOutBtn.getAttribute("data-full-out");
        state.fullOutCalls[key] = true;
        renderTrajectoryStepsList(atif, timings, multiPeer, false);
        return;
      }

      const copyCmdBtn = ev.target.closest("[data-copy-cmd]");
      if (copyCmdBtn) {
        ev.stopPropagation();
        const [sidStr, ciStr] = copyCmdBtn.getAttribute("data-copy-cmd").split(":");
        const st = steps.find((s) => s.id === Number(sidStr));
        const c = st && st.calls ? st.calls[Number(ciStr)] : null;
        if (c && navigator.clipboard) {
          navigator.clipboard.writeText(unwrapContainerCmd(c.cmd || "")).then(() => showToast("Copied command"));
        }
        return;
      }

      const copyOutBtn = ev.target.closest("[data-copy-out]");
      if (copyOutBtn) {
        ev.stopPropagation();
        const [sidStr, ciStr] = copyOutBtn.getAttribute("data-copy-out").split(":");
        const st = steps.find((s) => s.id === Number(sidStr));
        const c = st && st.calls ? st.calls[Number(ciStr)] : null;
        if (c && navigator.clipboard) {
          navigator.clipboard.writeText(cleanAnsi(c.out || "")).then(() => showToast("Copied output"));
        }
        return;
      }

      const toggleStepEl = ev.target.closest("[data-toggle-step]");
      if (toggleStepEl) {
        const sid = Number(toggleStepEl.getAttribute("data-toggle-step"));
        const st = steps.find((s) => s.id === sid);
        const curOpen = state.expandAll || Boolean(state.expandedSteps[sid]);
        if (state.expandAll) {
          state.expandAll = false;
          steps.forEach((s) => {
            state.expandedSteps[s.id] = true;
          });
          const expAllBtn = document.getElementById("expand-all-btn");
          if (expAllBtn) expAllBtn.textContent = "Expand all";
        }
        state.expandedSteps[sid] = !curOpen;
        state.activeStepId = sid;
        if (st) {
          const peerKey = st.peer === "solo" ? "main" : st.peer;
          state.treeEvent = state.expandedSteps[sid] ? `${peerKey}/s${sid}` : null;
          syncUrl(true);
        }
        updatePlayheadDom(atif, timings, sid);
        renderTrajectoryStepsList(atif, timings, multiPeer, false);
      }
    };

    // Sync playhead while scrolling the trajectory list
    scrollEl.onscroll = () => {
      const topY = scrollEl.getBoundingClientRect().top + 48;
      const nodes = scrollEl.querySelectorAll(".od-step");
      for (let i = 0; i < nodes.length; i++) {
        const r = nodes[i].getBoundingClientRect();
        if (r.bottom > topY) {
          const sid = Number(nodes[i].getAttribute("data-step-id"));
          if (sid && sid !== state.activeStepId) {
            updatePlayheadDom(atif, timings, sid);
          }
          break;
        }
      }
    };

    if (scrollDeepLink && state.activeStepId) {
      requestAnimationFrame(() => {
        const el = document.getElementById(`od-step-${state.activeStepId}`);
        if (el) el.scrollIntoView({ behavior: "auto", block: "start" });
      });
    }
  }

  // ==========================================================================
  // GLOBAL CHROME, KEYBOARD NAVIGATION, & INITIALIZATION
  // ==========================================================================
  function bindGlobalEvents() {
    document.getElementById("theme-toggle").addEventListener("click", toggleTheme);
    document.getElementById("ws-theme-btn").addEventListener("click", toggleTheme);

    document.getElementById("brand-home").addEventListener("click", (ev) => {
      if (state.wsOpen) {
        ev.preventDefault();
        closeWorkspace();
      }
    });

    document.getElementById("close-task-btn").addEventListener("click", closeWorkspace);

    document.getElementById("sb-collapse-btn").addEventListener("click", () => {
      state.sidebarCollapsed = true;
      renderSidebar();
    });
    document.getElementById("sb-expand-btn").addEventListener("click", () => {
      state.sidebarCollapsed = false;
      renderSidebar();
    });

    // Task switcher prev / next / select
    const stepTask = (delta) => {
      const tasks = state.data.v3_tasks;
      const idx = Math.max(0, tasks.findIndex((t) => t.slug === state.taskSlug));
      const nextTask = tasks[(idx + delta + tasks.length) % tasks.length];
      openWorkspace({
        trialId: null,
        taskSlug: nextTask.slug,
        tab: state.tab,
      });
    };
    document.getElementById("task-prev-btn").addEventListener("click", () => stepTask(-1));
    document.getElementById("task-next-btn").addEventListener("click", () => stepTask(1));
    document.getElementById("task-select").addEventListener("change", (ev) => {
      openWorkspace({
        trialId: null,
        taskSlug: ev.target.value,
        tab: state.tab,
      });
    });

    // Download ATIF JSON button
    document.getElementById("download-atif-btn").addEventListener("click", async () => {
      if (!state.trialId) return;
      try {
        const atif = await loadAtifTrace(state.trialId);
        const blob = new Blob([JSON.stringify(atif, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `trajectory-${state.trialId}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      } catch (e) {
        showToast("Download failed");
      }
    });

    // Matrix search & filters
    document.getElementById("matrix-search").addEventListener("input", (ev) => {
      state.matrixQuery = ev.target.value;
      renderMatrix();
    });
    document.querySelectorAll("#view-filter-group [data-flt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.matrixView = btn.getAttribute("data-flt");
        document.querySelectorAll("#view-filter-group [data-flt]").forEach((b) => b.classList.toggle("active", b === btn));
        renderMatrix();
      });
    });
    document.querySelectorAll("#row-mode-group [data-rowmode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.matrixRowMode = btn.getAttribute("data-rowmode");
        document.querySelectorAll("#row-mode-group [data-rowmode]").forEach((b) => b.classList.toggle("active", b === btn));
        renderMatrix();
      });
    });

    // Copy TSV
    document.getElementById("copy-tsv-btn").addEventListener("click", () => {
      const d = state.data;
      if (!d) return;
      const hdr = ["task", "trial_id", "model", "is_nocomm", "reward", "partial_score", "protocol_ok", "functional_ok", "failure_class"].join("\t");
      const lines = d.trials.map((t) =>
        [t.task_name, t.trial_id, t.model, Boolean(t.is_nocomm), t.reward, t.partial_score, t.protocol_ok, t.functional_ok, t.failure_class].join("\t")
      );
      if (navigator.clipboard) {
        navigator.clipboard.writeText([hdr, ...lines].join("\n")).then(() => showToast(`Copied ${lines.length} trials as TSV`));
      }
    });

    // Keyboard shortcuts (j/k step navigation, Enter expand, / search, Esc close)
    document.addEventListener("keydown", (ev) => {
      const tag = (ev.target && ev.target.tagName) || "";
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (ev.key === "Escape") {
        if (inInput) {
          ev.target.blur();
          return;
        }
        if (state.wsOpen) {
          closeWorkspace();
        }
        return;
      }

      if (inInput || !state.wsOpen || state.tab !== "trajectory") return;

      if (ev.key === "/") {
        const inp = document.getElementById("traj-search-input");
        if (inp) {
          ev.preventDefault();
          inp.focus();
        }
        return;
      }

      const atif = state.traceCache[state.trialId];
      if (!atif || !atif.steps || !atif.steps.length) return;
      const d = state.data;
      const tel = (d.v3_trace_telemetry || []).find((x) => x.trial_id === state.trialId);
      const timings = computeStepTimings(atif.steps, (tel && tel.dur_s) || (atif.meta && atif.meta.duration_s) || 0);

      const visibleEls = Array.from(document.querySelectorAll("#tree-scroll .od-step"));
      if (!visibleEls.length) return;
      const visibleIds = visibleEls.map((el) => Number(el.getAttribute("data-step-id")));
      const curIdx = Math.max(0, visibleIds.indexOf(state.activeStepId));

      if (ev.key === "j" || ev.key === "ArrowDown") {
        ev.preventDefault();
        const nextId = visibleIds[Math.min(visibleIds.length - 1, curIdx + 1)];
        updatePlayheadDom(atif, timings, nextId);
        const el = document.getElementById(`od-step-${nextId}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else if (ev.key === "k" || ev.key === "ArrowUp") {
        ev.preventDefault();
        const prevId = visibleIds[Math.max(0, curIdx - 1)];
        updatePlayheadDom(atif, timings, prevId);
        const el = document.getElementById(`od-step-${prevId}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else if (ev.key === "Enter") {
        ev.preventDefault();
        jumpToStep(atif, timings, state.activeStepId, !state.expandedSteps[state.activeStepId]);
      }
    });

    window.addEventListener("popstate", () => {
      readUrlState();
      if (state.wsOpen) {
        renderWorkspace();
      } else {
        document.body.classList.remove("ws-open");
        document.getElementById("workspace").hidden = true;
        renderMatrix();
      }
    });
  }

  async function init() {
    bindGlobalEvents();
    try {
      const resp = await fetch(`${DATA_BASE}swarm_data.json`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      state.data = await resp.json();
      renderKpis();
      readUrlState();
      renderMatrix();
      if (state.wsOpen) {
        renderWorkspace();
      }
    } catch (err) {
      document.getElementById("exp-sub").textContent = `Error loading swarm_data.json: ${err.message}`;
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
