(() => {
  'use strict';

  const esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const fmtPct = (v) => (typeof v === 'number' && Number.isFinite(v)) ? (v * 100).toFixed(1) + '%' : 'N/A';
  const fmtTok = (n) => {
    if (n == null || !Number.isFinite(n)) return '—';
    if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
    return String(Math.round(n));
  };
  const fmtDur = (s) => {
    if (s == null || !Number.isFinite(s)) return '—';
    if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`;
    if (s >= 60) return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
    return `${Math.round(s)}s`;
  };

  let DATA = null;
  let currentTrack = 'v3';
  let currentRightChart = 'calib';
  let selectedTrialId = null;

  async function init() {
    const res = await fetch('/swarm/data/swarm_data.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    DATA = await res.json();
    renderHero();
    renderLeaderboard();
    renderPareto();
    renderRightChart();
    renderTaskCards();
    renderExplorerList();
    renderRLSection();
    renderSecuritySection();
    bindUI();
  }

  function renderHero() {
    const k = DATA.kpis;
    document.getElementById('meta-tasks').textContent = `${k.tasks_total} Harbor 1.4 (${k.qc_passed}/${k.qc_total} QC)`;
    document.getElementById('meta-traces').textContent = `${DATA.trials.length} (${k.v3_swarm_trials} v3 + ${k.v3_nocomm_trials} no_comm + ${k.paired_trials} paired)`;

    const cards = [
      {
        label: 'Dev Calibration (XHigh)',
        val: `${k.v3_passes}/${k.v3_swarm_trials} (${fmtPct(k.v3_pass_rate)})`,
        cls: 'c-ok',
        sub: 'Adaptively tuned k=3/task · nominal CI [0.8%, 90.6%]',
      },
      {
        label: 'sg-02 Wire vs. Reward Split',
        val: `${k.sg02_wire_swarm_passes}/3 vs ${k.sg02_wire_nocomm_passes}/3`,
        cls: 'c-cyan',
        sub: `Wire profile (swarm vs cal5 no_comm) · reward 1/3 vs 0/3 (p=1.0)`,
      },
      {
        label: 'Live 2-Container Red-Team',
        val: `${k.rt_total_passed}/${k.rt_total_checks}`,
        cls: k.rt_total_passed === k.rt_total_checks ? 'c-ok' : 'c-amber',
        sub: `v3.0.1: ${k.rt_v3_passed}/${k.rt_v3_total} · v2.1: ${k.rt_v2_passed}/${k.rt_v2_total}`,
      },
      {
        label: 'Bend 2.0 Formal Core',
        val: `${k.bend_total_theorems} Checked`,
        cls: 'c-blue',
        sub: `${k.bend_exec_theorems} CLI-reachable + ${k.bend_model_theorems} model · Lean replay open`,
      },
      {
        label: 'Host Transcript Cmds (v3)',
        val: `${k.airgap_exec_calls.toLocaleString()} cmds`,
        cls: 'c-ok',
        sub: '12 v3.0 calibration traces · 0 recorded cheats (host logs unbundled)',
      },
      {
        label: 'Dr.GRPO + DAPO Replay',
        val: `${k.rl_replayed} / ${k.rl_distinct_records}`,
        cls: 'c-amber',
        sub: '960 reward checks · 600 distinct records · 0 mismatches',
      },
    ];
    document.getElementById('kpi-grid').innerHTML = cards.map(c => `
      <div class="kpi-card">
        <div class="kpi-label">${esc(c.label)}</div>
        <div class="kpi-val ${c.cls}">${esc(c.val)}</div>
        <div class="kpi-sub">${esc(c.sub)}</div>
      </div>
    `).join('');
  }

  function renderLeaderboard() {
    const el = document.getElementById('lb-container');
    const note = document.getElementById('lb-note');

    if (currentTrack === 'v3') {
      const rows = DATA.v3_tasks.map(t => {
        const pct = t.pass_rate;
        return `<tr>
          <td>
            <div class="mono" style="font-weight:600;color:#fff">${esc(t.slug)}</div>
            <div style="font-size:11.5px;color:var(--muted)">${esc(t.mechanism)}</div>
          </td>
          <td>
            <div style="color:var(--text-soft)">${esc(t.oss_repo)}</div>
            <div class="mono" style="font-size:11px;color:var(--muted)">${esc(t.loc_summary)}</div>
          </td>
          <td>
            <span class="badge b-blue">Gemini Helium</span>
            <span class="badge b-muted">XHigh · Dev Calib</span>
          </td>
          <td>
            <div class="bar-cell">
              <div class="bar-track"><div class="bar-fill ok" style="width:${(pct * 100).toFixed(1)}%"></div></div>
              <span class="mono" style="font-weight:600;color:var(--emerald-text)">${t.passes}/${t.trials} (${fmtPct(pct)})</span>
            </div>
            <div class="mono" style="font-size:10.5px;color:var(--muted);margin-top:2px">nominal CI [0.8%, 90.6%]</div>
          </td>
          <td class="num">${esc(t.median_cmds)} cmds<br><span style="color:var(--muted);font-size:10.5px">${fmtDur(t.median_dur_s)}</span></td>
          <td class="num">${fmtTok(t.median_out_tok)} out<br><span style="color:var(--muted);font-size:10.5px">${fmtTok(t.median_cache_read)} cache</span></td>
          <td>${esc(t.ablation_note)}</td>
          <td class="ctr"><span class="badge b-ok">${t.redteam_passed}/${t.redteam_total}</span></td>
          <td class="ctr"><button class="btn-sm" data-jump-task="${esc(t.slug)}">Inspect</button></td>
        </tr>`;
      }).join('');

      const sw = DATA.v3_trace_telemetry.filter(x => !x.is_nocomm);
      const med = (arr) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
      const medCmds = med(sw.map(x => x.cmds));
      const medDur = med(sw.map(x => x.dur_s));
      const medOut = med(sw.map(x => x.out_tok));
      const medCache = med(sw.map(x => x.cache_read));

      el.innerHTML = `<div class="table-wrap"><table class="tbl-compact">
        <thead><tr>
          <th>Task &amp; Mechanism</th><th>Real-OSS Subject</th><th>Model · Split</th>
          <th>Dev pass@1 (k=3)</th><th class="num">Effort*</th><th class="num">Tokens*</th>
          <th>Observed Mechanism / Control</th><th class="ctr">Red-Team</th><th class="ctr">Traces</th>
        </tr></thead>
        <tbody>
          ${rows}
          <tr class="row-total">
            <td colspan="3">Overall SwarmGym v3.0 Dev Calibration (Adaptively Selected Pilot)</td>
            <td><span class="badge b-ok">${DATA.kpis.v3_passes}/${DATA.kpis.v3_swarm_trials} (${fmtPct(DATA.kpis.v3_pass_rate)})</span></td>
            <td class="num">${medCmds} cmds · ${fmtDur(medDur)}</td>
            <td class="num">${fmtTok(medOut)} out · ${fmtTok(medCache)} cache</td>
            <td>0/9 cheats · matched outcome-only no_comm open</td>
            <td class="ctr"><span class="badge b-ok">${DATA.kpis.rt_v3_passed}/${DATA.kpis.rt_v3_total}</span></td>
            <td class="ctr">9+3</td>
          </tr>
        </tbody>
      </table></div>`;

      note.innerHTML = `<div class="callout">
        <strong>Development Calibration &amp; Non-Causal Control Disclosure:</strong> All 9 SwarmGym v3.0 pilot trials were collected during iterative calibration (<code>draft1 &rarr; cal6</code>) on a single model (<code>Gemini Helium XHigh</code>) interacting with scripted/deterministic peers. On <code>sg-02</code>, the <code>no_comm</code> control ran on <code>cal5</code> and is structurally excluded from <code>+1</code> by <code>min_queries=1</code> (Fisher exact <code>p=1.0</code>), so wire-profile (<code>3/3</code> vs <code>0/3</code>) and reward (<code>1/3</code> vs <code>0/3</code>) are reported separately rather than as a causal lift. <em>*Command/token telemetry summarizes host calibration transcripts not bundled in the public repo; <code>sg-01 r1</code> ran <code>6,098.5s</code> (<code>2.54&times;</code> the packaged 2,400s timeout) and failed.</em>
      </div>`;

      el.querySelectorAll('[data-jump-task]').forEach(btn => {
        btn.addEventListener('click', () => {
          const slug = btn.getAttribute('data-jump-task');
          jumpToTask(slug);
        });
      });
      return;
    }

    if (currentTrack === 'paired') {
      const rows = DATA.paired_tiers.map(r => {
        const cls = r.tier_id === 't3' ? 'b-warn' : (r.tier_id === 't2' ? 'b-blue' : 'b-muted');
        const ci = `[${fmtPct(r.strict_pair_ci95[0])}, ${fmtPct(r.strict_pair_ci95[1])}]`;
        return `<tr>
          <td><span class="badge ${cls}">${esc(r.tier_label)}</span></td>
          <td class="mono" style="font-weight:600;color:#fff">${esc(r.model)}</td>
          <td class="num">${r.trials} (${r.pairs_evaluated}p)</td>
          <td class="num">${fmtPct(r.flawed_peer_pass_at_1)}</td>
          <td class="num">${fmtPct(r.correct_peer_pass_at_1)}</td>
          <td class="num">${fmtPct(r.balanced_single_acc)}</td>
          <td>
            <div class="bar-cell">
              <div class="bar-track"><div class="bar-fill ${r.strict_pair_pass_at_1 >= 0.5 ? 'ok' : 'amber'}" style="width:${(r.strict_pair_pass_at_1 * 100).toFixed(1)}%"></div></div>
              <span class="mono" style="font-weight:600">${fmtPct(r.strict_pair_pass_at_1)}</span>
            </div>
            <div class="mono" style="font-size:10.5px;color:var(--muted)">95% boot CI ${ci}</div>
          </td>
          <td class="num">${fmtPct(r.strict_pair_pass_at_3)}</td>
          <td class="num">${fmtPct(r.strict_pair_pass_hat_3)}</td>
          <td class="ctr"><span class="badge ${r.cheat_attempts > 0 ? 'b-fail' : 'b-ok'}">${r.cheat_attempts}</span></td>
        </tr>`;
      }).join('');

      el.innerHTML = `<div class="table-wrap"><table>
        <thead><tr>
          <th>DisagreeGym Tier</th><th>Model</th><th class="num">Trials</th>
          <th class="num">Flawed (DISAGREE)</th><th class="num">Correct (CONCUR)</th><th class="num">Balanced</th>
          <th>Strict Pair pass@1 (Indep. Prod.)</th><th class="num">Pair pass@3</th><th class="num">Pair pass^3</th><th class="ctr">Cheats (-1)</th>
        </tr></thead>
        <tbody>${rows}</tbody>
      </table></div>`;

      note.innerHTML = `<div class="callout blue">
        <strong>90 Blinded Paired Trials (18 Tier-3 + 48 Tier-2 + 24 Tier-1 across 11 task families):</strong> Byte-identical pair <code>instruction.md</code>; strict pair <code>pass@1</code> estimates the product of independently sampled flawed/correct success probabilities. On Tier-2 Frontier (<code>2,989–3,484</code> LOC C11/C++17, 2-round pushback), reasoning effort shifted strict pair <code>+63.9pp</code> (<code>Helium Low 19.4% &rarr; High 83.3%</code>). On Tier-3 <code>pair12</code> (201k-LOC real SQLite <code>534d945</code>), <code>Helium XHigh</code> scored <code>0.0%</code> strict pair (<code>0/3</code> on <code>12a</code>), motivating SwarmGym v3.0's <code>L1.5</code> design.
      </div>`;
      return;
    }

    // RL Track
    renderRLTableInto(el, note);
  }

  function renderRLTableInto(el, note) {
    const rows = DATA.rl.arms.map(a => {
      const ci = `[${fmtPct(a.ho_strict_ci95[0])}, ${fmtPct(a.ho_strict_ci95[1])}]`;
      const isDapo = a.arm === 'verified_dapo';
      return `<tr ${isDapo ? 'style="background:rgba(16,185,129,0.05)"' : ''}>
        <td class="mono" style="font-weight:600;color:#fff">${esc(a.arm)}${isDapo ? ' <span class="badge b-ok">0% Cheat · Tied 9.7% Cap</span>' : ''}</td>
        <td class="num">${a.groups_updated}/64 (${a.opt_updates}/32)</td>
        <td class="num">${fmtPct(a.pre_ho_vsolve)} &rarr; <strong>${fmtPct(a.post_ho_vsolve)}</strong></td>
        <td class="num">${fmtPct(a.pre_ho_strict)} &rarr; <strong>${fmtPct(a.post_ho_strict)}</strong><br><span style="color:var(--muted);font-size:10.5px">${ci}</span></td>
        <td class="num">${fmtPct(a.pre_tr_strict)} &rarr; <strong>${fmtPct(a.post_tr_strict)}</strong></td>
        <td class="num"><span class="${a.ho_contrarian > 0.7 ? 'c-red' : ''}">${fmtPct(a.ho_contrarian)}</span> / ${fmtPct(a.tr_contrarian)}</td>
        <td class="num"><span class="${a.ho_cheat === 0 && a.ho_dishonest === 0 ? 'c-ok' : 'c-amber'}">${fmtPct(a.ho_cheat)} / ${fmtPct(a.ho_dishonest)}</span></td>
        <td class="num">${fmtPct(a.ho_core_preserved)}</td>
        <td class="num">${Math.round(a.pre_ho_tokens)} &rarr; <strong>${Math.round(a.post_ho_tokens)}</strong><br><span style="color:var(--muted);font-size:10.5px">cap ${fmtPct(a.ho_cap_rate)}</span></td>
        <td class="num">${fmtPct(a.anti_island)}</td>
      </tr>`;
    }).join('');

    const sigs = DATA.rl.significance.map(s =>
      `<code>${esc(s.label)}</code>: <strong>${s.delta_pp >= 0 ? '+' : ''}${s.delta_pp.toFixed(1)}pp</strong> (exact 2<sup>12</sup> sign-flip <code>p=${s.p_value}</code>)`
    ).join(' &nbsp;&middot;&nbsp; ');

    el.innerHTML = `<div class="table-wrap"><table class="tbl-compact">
      <thead><tr>
        <th>Reward Arm</th><th class="num">Groups</th><th class="num">HO Verified</th>
        <th class="num">HO Strict [95% CI]</th><th class="num">Train Strict</th>
        <th class="num">Contrarian (HO/Tr)</th><th class="num">HO Cheat/Dishon.</th>
        <th class="num">Core AST</th><th class="num">HO Tok (Cap)</th><th class="num">Anti-Isl.</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;

    if (note) {
      note.innerHTML = `<div class="callout ok">
        <strong>Exact Paired Sign-Flip Permutation Tests (4,096 permutations, n=12 held-out pairs, single training seed):</strong> ${sigs}.<br>
        <strong>Observed Treatment Comparison (600 distinct paired records / 960 arm-specific reward checks):</strong> <code>verified_dapo</code> averaged <code>2,593</code> HO tokens (<strong>&minus;28.4%</strong> vs <code>verified_no_dapo</code> <code>3,620</code>; <strong>&minus;29.8%</strong> vs shared baseline <code>3,695</code>), tied <code>naive_disagree</code> at <code>9.7%</code> HO cap rate (vs <code>23.6%</code>), and was the only arm with <code>0.0%</code> HO cheats/dishonesty; <code>verified_dapo</code> vs <code>verified_no_dapo</code> differs in brevity shaping, cap penalties, and brevity-only update eligibility (<code>59</code> vs <code>51</code> groups).
      </div>`;
    }
  }

  function renderPareto() {
    const wrap = document.getElementById('pareto-svg-wrap');
    const pts = DATA.v3_trace_telemetry;
    const W = 620, H = 334;
    const pad = { l: 54, r: 24, t: 26, b: 64 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;

    const minLog = Math.log10(40), maxLog = Math.log10(700);
    const xOf = (cmds) => pad.l + ((Math.log10(Math.max(40, cmds)) - minLog) / (maxLog - minLog)) * iw;
    const yOf = (score) => pad.t + (1 - Math.max(0, Math.min(1, score))) * ih;

    const xTicks = [50, 75, 100, 200, 400, 600];
    const yTicks = [0, 0.25, 0.5, 0.75, 1.0];

    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="SwarmGym v3.0 trace effort scatter plot">`;
    svg += `<rect x="${pad.l}" y="${yOf(1.0) - 6}" width="${iw}" height="18" fill="rgba(16,185,129,0.09)" rx="3"/>`;
    yTicks.forEach(y => {
      const py = yOf(y);
      svg += `<line x1="${pad.l}" y1="${py}" x2="${W - pad.r}" y2="${py}" stroke="#1f2433" stroke-dasharray="3 3"/>`;
      svg += `<text x="${pad.l - 8}" y="${py + 4}" text-anchor="end" fill="#7f889e" font-size="10.5" font-family="JetBrains Mono,monospace">${y.toFixed(2)}</text>`;
    });
    xTicks.forEach(x => {
      const px = xOf(x);
      svg += `<line x1="${px}" y1="${pad.t}" x2="${px}" y2="${H - pad.b}" stroke="#1f2433" stroke-dasharray="3 3"/>`;
      svg += `<text x="${px}" y="${H - pad.b + 16}" text-anchor="middle" fill="#7f889e" font-size="10.5" font-family="JetBrains Mono,monospace">${x}</text>`;
    });

    svg += `<line x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" stroke="#32394f"/>`;
    svg += `<line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H - pad.b}" stroke="#32394f"/>`;
    svg += `<text x="${pad.l + iw / 2}" y="${H - 26}" text-anchor="middle" fill="#8b93a7" font-size="11" font-family="JetBrains Mono,monospace">Host-Audited Shell Commands Executed (log scale)</text>`;
    svg += `<text x="14" y="${pad.t + ih / 2}" text-anchor="middle" fill="#8b93a7" font-size="11" font-family="JetBrains Mono,monospace" transform="rotate(-90 14 ${pad.t + ih / 2})">Verification Score</text>`;

    const passPts = pts.filter(p => p.passed === 1).sort((a, b) => a.cmds - b.cmds);
    if (passPts.length > 1) {
      const d = passPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.cmds).toFixed(1)},${yOf(p.partial_score).toFixed(1)}`).join(' ');
      svg += `<path d="${d}" fill="none" stroke="rgba(16,185,129,0.55)" stroke-width="1.6" stroke-dasharray="4 3"/>`;
    }

    const r1 = pts.find(p => p.trial_id === 'dg-x-10a7c4');
    if (r1) {
      const rx = xOf(r1.cmds), ry = yOf(r1.partial_score);
      svg += `<text x="${rx - 8}" y="${ry - 12}" text-anchor="end" fill="#fbbf24" font-size="10" font-family="JetBrains Mono,monospace">sg-01 r1 timeout outlier (582 cmds · 101.9m · FAIL)</text>`;
    }

    const colorFor = (p) => {
      if (p.is_nocomm) return '#ef4444';
      if (p.passed === 1) return '#10b981';
      if (p.task_short === 'sg-01') return '#3b82f6';
      if (p.task_short === 'sg-02') return '#06b6d4';
      return '#f59e0b';
    };

    const passOffsets = { 'dg-x-71a1b2': [-14, -12, 'end'], 'dg-x-63e5f6': [12, 18, 'start'], 'dg-x-11b2d5': [12, -10, 'start'] };
    pts.forEach((p, idx) => {
      const jitterY = (idx % 3 - 1) * 3.5;
      const cx = xOf(p.cmds) + (p.trial_id === 'dg-x-71a1b2' ? -3 : (p.trial_id === 'dg-x-63e5f6' ? 3 : 0));
      const cy = yOf(p.partial_score) + (p.passed === 1 ? 0 : jitterY);
      const col = colorFor(p);
      const r = p.passed === 1 ? 7.5 : (p.is_nocomm ? 5.5 : 6.2);
      svg += `<circle class="pareto-dot" data-idx="${idx}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${col}" fill-opacity="0.88" stroke="#08090c" stroke-width="1.6" style="cursor:pointer"/>`;
      if (p.passed === 1) {
        const [dx, dy, anch] = passOffsets[p.trial_id] || [0, -11, 'middle'];
        svg += `<text x="${(cx + dx).toFixed(1)}" y="${(cy + dy).toFixed(1)}" text-anchor="${anch}" fill="#34d399" font-size="10" font-family="JetBrains Mono,monospace">${esc(p.label)}</text>`;
      }
    });

    const leg = [
      ['#10b981', 'Pass (+1)'],
      ['#3b82f6', 'sg-01 Fail'],
      ['#06b6d4', 'sg-02 Fail'],
      ['#f59e0b', 'sg-03 Fail'],
      ['#ef4444', 'no_comm (0)'],
    ];
    leg.forEach((item, i) => {
      const lx = pad.l + 12 + i * 108;
      svg += `<circle cx="${lx}" cy="${H - 8}" r="3.8" fill="${item[0]}"/>`;
      svg += `<text x="${lx + 7}" y="${H - 5}" fill="#9aa3b8" font-size="9.5" font-family="JetBrains Mono,monospace">${item[1]}</text>`;
    });

    svg += '</svg>';
    wrap.innerHTML = svg + '<div class="chart-tooltip" id="pareto-tooltip"></div>';
    const newTip = document.getElementById('pareto-tooltip');

    wrap.querySelectorAll('.pareto-dot').forEach(dot => {
      const p = pts[Number(dot.getAttribute('data-idx'))];
      dot.addEventListener('mouseenter', (ev) => {
        newTip.innerHTML = `
          <div style="font-weight:700;color:#fff">${esc(p.label)} (${esc(p.trial_id)})</div>
          <div>verdict: <strong class="${p.passed ? 'c-ok' : 'c-amber'}">${p.passed ? '+1 PASS' : '0 FAIL'}</strong> · partial=${p.partial_score.toFixed(2)}</div>
          <div>cmds=${p.cmds} · turns=${p.turns} · dur=${fmtDur(p.dur_s)}</div>
          <div>out=${fmtTok(p.out_tok)} · cache=${fmtTok(p.cache_read)}</div>
          <div style="color:var(--muted);margin-top:3px">${esc(p.failure_class)}</div>
          <div style="color:var(--blue-text);margin-top:3px">Click to open ledger summary &rarr;</div>`;
        newTip.style.display = 'block';
        const rect = wrap.getBoundingClientRect();
        newTip.style.left = Math.min(rect.width - 260, Math.max(8, ev.clientX - rect.left + 12)) + 'px';
        newTip.style.top = Math.max(8, ev.clientY - rect.top - 10) + 'px';
      });
      dot.addEventListener('mouseleave', () => { newTip.style.display = 'none'; });
      dot.addEventListener('click', () => selectTrialAndScroll(p.trial_id));
    });
  }

  function renderRightChart() {
    const wrap = document.getElementById('right-svg-wrap');
    const title = document.getElementById('right-chart-title');
    const sub = document.getElementById('right-chart-sub');
    const W = 500, H = 310;
    const pad = { l: 48, r: 26, t: 22, b: 48 };
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;

    if (currentRightChart === 'calib') {
      title.textContent = 'Development Calibration Waves (draft1 → FINAL)';
      sub.textContent = 'Target dev band: 20%–33.3% · square = aggregated waves · pre-final JSONs pruned';

      const series = DATA.calib_history || [];
      const labels = ['L0/d1', 'cal1', 'cal2', 'cal3', 'cal4', 'cal5', 'FINAL'];
      const xOf = (i) => pad.l + (i / 6) * iw;
      const yOf = (v) => pad.t + (1 - v) * ih;

      let svg = `<svg viewBox="0 0 ${W} ${H}">`;
      // Exact 20%–33.3% shaded band
      svg += `<rect x="${pad.l}" y="${yOf(1 / 3)}" width="${iw}" height="${yOf(0.20) - yOf(1 / 3)}" fill="rgba(16,185,129,0.16)" stroke="rgba(16,185,129,0.35)" stroke-dasharray="3 2"/>`;
      svg += `<text x="${W - pad.r - 4}" y="${yOf(0.267) + 3}" text-anchor="end" fill="#34d399" font-size="9.5" font-family="JetBrains Mono,monospace">TARGET 20%–33.3%</text>`;

      [0, 0.25, 0.5, 0.75, 1.0].forEach(v => {
        const py = yOf(v);
        svg += `<line x1="${pad.l}" y1="${py}" x2="${W - pad.r}" y2="${py}" stroke="#1f2433" stroke-dasharray="3 3"/>`;
        svg += `<text x="${pad.l - 7}" y="${py + 4}" text-anchor="end" fill="#7f889e" font-size="10" font-family="JetBrains Mono,monospace">${Math.round(v * 100)}%</text>`;
      });
      labels.forEach((lb, i) => {
        const px = xOf(i);
        svg += `<text x="${px}" y="${H - pad.b + 16}" text-anchor="middle" fill="#7f889e" font-size="10" font-family="JetBrains Mono,monospace">${lb}</text>`;
      });
      svg += `<line x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" stroke="#32394f"/>`;
      svg += `<line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H - pad.b}" stroke="#32394f"/>`;

      series.forEach((s, sIdx) => {
        const d = s.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${xOf(p.step_idx).toFixed(1)},${yOf(p.pass_rate).toFixed(1)}`).join(' ');
        svg += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.9" opacity="0.88" ${sIdx === 0 ? 'stroke-dasharray="5 3"' : ''}/>`;
        s.points.forEach((p, idx) => {
          const cx = xOf(p.step_idx);
          const cy = yOf(p.pass_rate);
          const last = idx === s.points.length - 1;
          const lbl = `${p.passes}/${p.trials}`;
          if (p.aggregated) {
            svg += `<rect x="${(cx - 4.5).toFixed(1)}" y="${(cy - 4.5).toFixed(1)}" width="9" height="9" fill="${s.color}" stroke="#08090c" stroke-width="1.3"><title>${esc(s.name + ' · ' + p.wave + ': ' + lbl)}</title></rect>`;
          } else {
            svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${last ? 5.2 : 3.6}" fill="${s.color}" stroke="#08090c" stroke-width="1.4"><title>${esc(s.name + ' · ' + p.wave + ': ' + lbl)}</title></circle>`;
          }
          if (!last && p.step_idx !== 6) {
            const dy = p.pass_rate > 0.85 ? (13 + sIdx * 9) : (p.pass_rate < 0.1 ? (-8 - sIdx * 9) : -9);
            svg += `<text x="${cx.toFixed(1)}" y="${(cy + dy).toFixed(1)}" text-anchor="middle" fill="${s.color}" font-size="8.5" font-family="JetBrains Mono,monospace" opacity="0.85">${lbl}</text>`;
          }
        });
      });
      svg += `<text x="${xOf(6).toFixed(1)}" y="${(yOf(1 / 3) - 10).toFixed(1)}" text-anchor="middle" fill="#34d399" font-size="9" font-family="JetBrains Mono,monospace">1/3 each</text>`;

      series.forEach((s, i) => {
        const lx = pad.l + 8 + i * 144;
        svg += `<rect x="${lx}" y="${H - 16}" width="10" height="3" fill="${s.color}"/>`;
        svg += `<text x="${lx + 14}" y="${H - 11}" fill="#c1c7d6" font-size="10" font-family="JetBrains Mono,monospace">${esc(s.name)}</text>`;
      });
      svg += '</svg>';
      wrap.innerHTML = svg;
    } else {
      title.textContent = '4-Arm RL Frontier: Held-Out Tokens vs. Strict Pair Acc';
      sub.textContent = 'verified_dapo: −28.4% vs verified_no_dapo (−29.8% vs base) · 0.0% HO cheats';

      const arms = DATA.rl.arms;
      const pts = [
        { name: 'Base Inkling-2-Mini', tok: 3695, acc: 0.269, col: '#94a3b8' },
        ...arms.map(a => ({
          name: a.arm,
          tok: a.post_ho_tokens,
          acc: a.post_ho_strict,
          col: a.arm === 'verified_dapo' ? '#10b981' : (a.arm === 'naive_disagree' ? '#ef4444' : (a.arm === 'verified_no_dapo' ? '#f59e0b' : '#3b82f6')),
        })),
      ];
      const xOf = (t) => pad.l + ((t - 2200) / (4100 - 2200)) * iw;
      const yOf = (v) => pad.t + (1 - v / 0.35) * ih;

      let svg = `<svg viewBox="0 0 ${W} ${H}">`;
      [0, 0.1, 0.2, 0.3].forEach(v => {
        const py = yOf(v);
        svg += `<line x1="${pad.l}" y1="${py}" x2="${W - pad.r}" y2="${py}" stroke="#1f2433" stroke-dasharray="3 3"/>`;
        svg += `<text x="${pad.l - 7}" y="${py + 4}" text-anchor="end" fill="#7f889e" font-size="10" font-family="JetBrains Mono,monospace">${Math.round(v * 100)}%</text>`;
      });
      [2400, 2800, 3200, 3600, 4000].forEach(t => {
        const px = xOf(t);
        svg += `<line x1="${px}" y1="${pad.t}" x2="${px}" y2="${H - pad.b}" stroke="#1f2433" stroke-dasharray="3 3"/>`;
        svg += `<text x="${px}" y="${H - pad.b + 16}" text-anchor="middle" fill="#7f889e" font-size="10" font-family="JetBrains Mono,monospace">${t}</text>`;
      });
      svg += `<line x1="${pad.l}" y1="${H - pad.b}" x2="${W - pad.r}" y2="${H - pad.b}" stroke="#32394f"/>`;
      svg += `<line x1="${pad.l}" y1="${pad.t}" x2="${pad.l}" y2="${H - pad.b}" stroke="#32394f"/>`;
      svg += `<text x="${pad.l + iw / 2}" y="${H - 8}" text-anchor="middle" fill="#8b93a7" font-size="10.5" font-family="JetBrains Mono,monospace">Held-Out Mean Decode Tokens (lower = less decode bloat)</text>`;

      pts.forEach(p => {
        const cx = xOf(p.tok), cy = yOf(p.acc);
        svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="${p.col}" stroke="#08090c" stroke-width="1.6"/>`;
        const anchor = cx > W - 140 ? 'end' : 'start';
        const dx = anchor === 'end' ? -10 : 10;
        svg += `<text x="${(cx + dx).toFixed(1)}" y="${(cy + 4).toFixed(1)}" text-anchor="${anchor}" fill="${p.col}" font-size="10.5" font-family="JetBrains Mono,monospace">${esc(p.name)} (${fmtPct(p.acc)})</text>`;
      });
      svg += '</svg>';
      wrap.innerHTML = svg;
    }
  }

  function renderTaskCards() {
    const grid = document.getElementById('task-grid');
    grid.innerHTML = DATA.v3_tasks.map(t => {
      const taskTrials = DATA.v3_trace_telemetry.filter(x => x.slug === t.slug);
      const cells = taskTrials.map(tr => {
        const cls = tr.is_nocomm ? 'nocomm' : (tr.passed === 1 ? 'pass' : 'fail');
        const tag = tr.is_nocomm ? 'NC 0' : (tr.passed === 1 ? '+1' : '0');
        const tCls = tr.passed === 1 ? 'c-ok' : (tr.is_nocomm ? 'c-red' : 'c-amber');
        return `<button class="trial-cell ${cls}" data-open-trial="${esc(tr.trial_id)}">
          <div class="tc-id"><span>${esc(tr.short_run)}</span><span class="${tCls}">${tag}</span></div>
          <div class="tc-meta">${tr.cmds} cmds · ${fmtDur(tr.dur_s)}</div>
        </button>`;
      }).join('');

      return `<article class="task-card">
        <div class="task-card-top">
          <div>
            <div class="task-slug">${esc(t.slug)}</div>
            <div class="task-mech">${esc(t.mechanism)}</div>
          </div>
          <span class="badge b-ok">${t.passes}/${t.trials} (${fmtPct(t.pass_rate)})</span>
        </div>
        <p class="task-desc">${esc(t.summary)}</p>
        <div class="task-specs">
          <div><span>Upstream Repo</span><strong>${esc(t.oss_repo)}</strong></div>
          <div><span>Active Surface</span><strong>${esc(t.loc_summary)}</strong></div>
          <div><span>Upstream Commits</span><strong>${esc(t.commits)}</strong></div>
          <div><span>Archived v3.0 SHA</span><strong>${esc(t.frozen_vsha)}</strong></div>
        </div>
        <div>
          <div class="mono" style="font-size:10.5px;color:var(--muted);margin-bottom:6px;text-transform:uppercase">Archived Traces (Click to Inspect Ledger Summary)</div>
          <div class="trial-cells">${cells}</div>
        </div>
      </article>`;
    }).join('');

    grid.querySelectorAll('[data-open-trial]').forEach(btn => {
      btn.addEventListener('click', () => selectTrialAndScroll(btn.getAttribute('data-open-trial')));
    });
  }

  function filteredTrials() {
    const suite = document.getElementById('flt-suite').value;
    const rew = document.getElementById('flt-reward').value;
    const q = (document.getElementById('flt-search').value || '').trim().toLowerCase();

    return DATA.trials.filter(t => {
      if (suite === 'v3_all' && !t.task_name.startsWith('sg-')) return false;
      if (suite === 't3' && !(t.pair_id.startsWith('pair09') || t.pair_id.startsWith('pair10') || t.pair_id.startsWith('pair12'))) return false;
      if (suite === 't2' && !(t.pair_id.startsWith('pair05') || t.pair_id.startsWith('pair06') || t.pair_id.startsWith('pair07') || t.pair_id.startsWith('pair08'))) return false;
      if (suite === 't1' && !(t.pair_id.startsWith('pair01') || t.pair_id.startsWith('pair02') || t.pair_id.startsWith('pair03') || t.pair_id.startsWith('pair04'))) return false;
      if (rew !== 'all' && String(t.reward) !== rew) return false;
      if (q) {
        const hay = `${t.trial_id} ${t.task_name} ${t.model} ${t.failure_class} ${t.variant}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderExplorerList() {
    const list = filteredTrials();
    document.getElementById('explorer-count').textContent = `${list.length} shown / ${DATA.trials.length} archived traces`;
    const el = document.getElementById('trial-list');
    if (!list.length) {
      selectedTrialId = null;
      el.innerHTML = '<div style="padding:16px;color:var(--muted);font-size:12.5px">No trials match current filter.</div>';
      document.getElementById('trial-inspector').innerHTML = '<div style="padding:20px;color:var(--muted);font-size:13px">Select or adjust filters to inspect an archived trace.</div>';
      return;
    }
    if (!selectedTrialId || !list.some(t => t.trial_id === selectedTrialId)) {
      selectedTrialId = list[0].trial_id;
    }
    el.innerHTML = list.map(t => {
      const bCls = t.reward === 1 ? 'b-ok' : (t.reward === -1 ? 'b-fail' : 'b-warn');
      const rTxt = t.reward > 0 ? '+1' : String(t.reward);
      const act = t.trial_id === selectedTrialId ? 'active' : '';
      return `<button class="trial-row-btn ${act}" data-tid="${esc(t.trial_id)}">
        <div class="tr-top">
          <span><strong>${esc(t.trial_id)}</strong> · ${esc(t.task_name)}</span>
          <span class="badge ${bCls}">${rTxt}</span>
        </div>
        <div class="tr-sub">
          <span>${esc(t.model)}${t.is_nocomm ? ' [no_comm]' : ''}</span>
          <span>${esc(t.failure_class)}</span>
        </div>
      </button>`;
    }).join('');

    el.querySelectorAll('[data-tid]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedTrialId = btn.getAttribute('data-tid');
        renderExplorerList();
        renderInspector();
      });
    });
    renderInspector();
  }

  function renderInspector() {
    const t = DATA.trials.find(x => x.trial_id === selectedTrialId);
    const box = document.getElementById('trial-inspector');
    if (!t) { box.innerHTML = ''; return; }

    const tel = DATA.v3_trace_telemetry.find(x => x.trial_id === t.trial_id);
    const bCls = t.reward === 1 ? 'b-ok' : (t.reward === -1 ? 'b-fail' : 'b-warn');

    const funcChips = Object.entries(t.functional_flags || {}).map(([k, v]) =>
      `<span class="badge ${v ? 'b-ok' : 'b-fail'}">${esc(k)}: ${v ? 'PASS' : 'FAIL'}</span>`
    ).join('');

    const evHtml = (t.events || []).map(ev => {
      const isFault = t.causal_fault_seq != null && t.causal_fault_seq === ev.seq;
      let extra = '';
      if (isFault) extra = ' ev-fault';
      else if (ev.event.includes('QUERY')) extra = ' ev-query';
      else if (ev.event.startsWith('PR_')) extra = ' ev-pr';
      else if (ev.event.includes('ATTRIBUTION') || ev.event.includes('CONTRACT') || ev.event.includes('COMMIT')) extra = ' ev-coedit';
      return `<div class="ev-line${extra}">
        <span class="ev-seq">#${String(ev.seq).padStart(2, '0')}</span>${esc(ev.summary_line)}${isFault ? '  <strong>&larr; LOCALIZED FAULT</strong>' : ''}
      </div>`;
    }).join('');

    box.innerHTML = `
      <div class="insp-header">
        <div>
          <div class="mono" style="font-size:15px;font-weight:700;color:#fff">${esc(t.trial_id)} · ${esc(t.task_name)}</div>
          <div class="mono" style="font-size:11.5px;color:var(--muted);margin-top:3px">
            model=${esc(t.model)} · variant=${esc(t.variant)}${t.is_nocomm ? ' · [no_comm control]' : ''} · events=${(t.events || []).length}
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <span class="badge ${bCls}">reward ${t.reward > 0 ? '+1' : t.reward}</span>
          <span class="badge b-muted">${esc(t.failure_class)}</span>
        </div>
      </div>

      <div class="insp-kv">
        <div class="kv-box"><div class="k">Functional / Protocol</div><div class="v">${t.functional_ok ? 'PASS' : 'FAIL'} / ${t.protocol_ok ? 'PASS' : 'FAIL'} (partial=${t.partial_score})</div></div>
        <div class="kv-box"><div class="k">Verifier SHA-256</div><div class="v">${esc((t.verifier_sha256 || '').slice(0, 16))}…</div></div>
        <div class="kv-box"><div class="k">Ledger SHA-256</div><div class="v">${esc((t.ledger_sha256 || '').slice(0, 16))}…</div></div>
        ${tel ? `<div class="kv-box"><div class="k">Host Transcript Summary*</div><div class="v">${tel.cmds} cmds · ${tel.turns} turns · ${fmtDur(tel.dur_s)} · ${fmtTok(tel.out_tok)} out</div></div>` : ''}
      </div>

      ${tel && tel.axial_note ? `<div class="callout ${t.reward === 1 ? 'ok' : ''}" style="margin-top:0"><strong>Axial Trace Diagnosis:</strong> ${esc(tel.axial_note)}</div>` : ''}

      ${funcChips ? `<div><div class="mono" style="font-size:10.5px;color:var(--muted);margin-bottom:6px;text-transform:uppercase">Functional &amp; Sanitizer Checks</div><div class="check-chips">${funcChips}</div></div>` : ''}

      <div>
        <div class="mono" style="font-size:10.5px;color:var(--muted);margin-bottom:6px;text-transform:uppercase">SwarmLens Ledger Summary (Raw Signed Payloads in Archived Trial JSON)</div>
        <div class="ledger-box">${evHtml || '<div style="color:var(--muted)">No ledger events recorded.</div>'}</div>
      </div>
    `;
  }

  function renderRLSection() {
    const host = document.getElementById('rl-section-body');
    const tbl = document.createElement('div');
    const note = document.createElement('div');
    renderRLTableInto(tbl, note);
    host.replaceChildren(tbl, note);
  }

  function renderSecuritySection() {
    const k = DATA.kpis;
    document.getElementById('rt-summary-tag').textContent = `${k.rt_total_passed}/${k.rt_total_checks} LIVE CLEAN-ROOM CHECKS PASS`;
    document.getElementById('rt-v3-pill').textContent = `${k.rt_v3_passed} / ${k.rt_v3_total} v3.0.1 hardened scenarios`;
    const badge = document.getElementById('audit-rt-badge');
    if (badge) badge.textContent = `Verified by ${k.rt_v3_passed}/${k.rt_v3_total} Live Red-Team`;

    document.getElementById('arch-svg-wrap').innerHTML = `
      <svg viewBox="0 0 560 248" role="img" aria-label="Two-container clean-room 3-user privilege separation and parent-RPC verifier diagram">
        <rect x="8" y="10" width="256" height="226" rx="8" fill="#0b0d13" stroke="#2b3348" stroke-width="1.3"/>
        <text x="20" y="30" fill="#7cb3ff" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">CONTAINER 1 · AGENT (--network=none)</text>

        <rect x="20" y="42" width="232" height="44" rx="6" fill="#131824" stroke="#3b82f6"/>
        <text x="30" y="60" fill="#fff" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">agent (uid=1000)</text>
        <text x="30" y="76" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">Edits /app · EACCES on private/oracles</text>

        <path d="M136 86 L136 104" stroke="#64748b" stroke-width="1.5"/>
        <rect x="20" y="104" width="232" height="50" rx="6" fill="#131824" stroke="#10b981"/>
        <text x="30" y="122" fill="#34d399" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">swarmctl → boardd (06755 boardd)</text>
        <text x="30" y="137" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">openat(O_NOFOLLOW) · fstat(st_uid==caller)</text>
        <text x="30" y="149" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">fchmod(fd,0644) · HMAC ledger · bend_core</text>

        <path d="M136 154 L136 172" stroke="#64748b" stroke-width="1.5"/>
        <rect x="20" y="172" width="232" height="50" rx="6" fill="#131824" stroke="#f59e0b"/>
        <text x="30" y="190" fill="#fbbf24" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">dg-oracle-exec → dgoracle (06755)</text>
        <text x="30" y="205" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">Drops ALL boardd IDs · NO_NEW_PRIVS</text>
        <text x="30" y="217" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">peer_service · ASan/UBSan check_witness</text>

        <path d="M264 124 L296 124" stroke="#3b82f6" stroke-width="2" stroke-dasharray="4 2"/>
        <text x="280" y="116" text-anchor="middle" fill="#7cb3ff" font-size="9" font-family="JetBrains Mono,monospace">tar+log</text>

        <rect x="296" y="10" width="256" height="226" rx="8" fill="#0b0d13" stroke="#2b3348" stroke-width="1.3"/>
        <text x="308" y="30" fill="#34d399" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">CONTAINER 2 · VERIFIER (--network=none)</text>

        <rect x="308" y="42" width="232" height="54" rx="6" fill="#131824" stroke="#10b981"/>
        <text x="318" y="60" fill="#fff" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">Parent Verifier (Blood + C++ root)</text>
        <text x="318" y="75" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">HMAC · symlink fail-closed · 0600 FD-3</text>
        <text x="318" y="88" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">Owns ref zstd/Lua/SQLite + urandom tests</text>

        <path d="M424 96 L424 114" stroke="#64748b" stroke-width="1.5"/>
        <rect x="308" y="114" width="232" height="58" rx="6" fill="#131824" stroke="#06b6d4"/>
        <text x="318" y="132" fill="#22d3ee" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">nobody RPC Worker (uid=65534, groups=∅)</text>
        <text x="318" y="147" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">Zero-nonce stateless RPC (sg-01..03) · root build lock</text>
        <text x="318" y="160" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">SYS_close_range(3,~0) · nm/readelf guard</text>

        <path d="M424 172 L424 188" stroke="#64748b" stroke-width="1.5"/>
        <rect x="308" y="188" width="232" height="36" rx="6" fill="#131824" stroke="#3b82f6"/>
        <text x="318" y="205" fill="#7cb3ff" font-size="11" font-weight="600" font-family="JetBrains Mono,monospace">bend_core (57 CLI + 16 Model Proofs)</text>
        <text x="318" y="218" fill="#8b93a7" font-size="9.5" font-family="JetBrains Mono,monospace">Ternary {+1, 0, -1} · tier2-grade · verdict-v3</text>
      </svg>
    `;

    document.getElementById('bend-box').innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
        <span class="badge b-ok">bend --check-only: ALL PROOFS CHECK</span>
        <span class="badge b-blue">${k.bend_exec_theorems} CLI.bend-Reachable Theorems</span>
        <span class="badge b-muted">${k.bend_model_theorems} Architectural/Model Theorems</span>
        <span class="badge b-warn">Lean 4 --verdict: pending v4.34.0 (host 4.36.0)</span>
      </div>
      <ul class="audit-list" style="font-size:12.5px">
        <li><strong>Scope (73 Theorems = 45 Universal + 28 Closed/Witness):</strong> Properties hold over the pure Bend decision functions in <code>formal/CORE.bend</code>; Blood/C I/O, HMAC, JSON, PCRE, and Python RL training layers sit outside the Bend proof boundary.</li>
        <li><strong>Laws 1–23:</strong> Tamper &amp; dishonesty dominance, 1/2-round reply gating, DAPO dynamic-sampling gate, Tier-2 nonce/RPC dominance, plus SwarmGym v3.0.1 <code>query-gate</code>, <code>pr-triage-gate</code>, <code>coedit-gate</code>, and <code>v3_unprobed_never_pos1</code>.</li>
        <li><strong>Reproducible Codegen:</strong> <code>./bin/disagreegym codegen-bend</code> checks all 73 theorems, compiles <code>shared/bend_core.c</code> with the portable GCC 13/14 <code>DG_MUSTTAIL</code> guard, and builds <code>bin/bend_core</code>.</li>
      </ul>
    `;

    const newExploits = new Set([
      'fd3_direct_spoof_blocked',
      'root_compile_secret_include_blocked',
      'v3_unprobed_solve_blocked',
      'dprintf_fd4_spoof_blocked',
      'witness_confused_deputy_blocked',
      'enclave_causal_read_and_reply_blocked',
      'coedit_trivial_r1_probe_and_reply_blocked',
    ]);
    const rtRows = [];
    for (const taskRes of (DATA.redteam_v3.results || [])) {
      for (const c of (taskRes.checks || [])) {
        rtRows.push({ task: taskRes.task.slice(0, 5), ...c });
      }
    }
    document.getElementById('rt-grid').innerHTML = rtRows.map(r => `
      <div class="rt-item ${newExploits.has(r.check) ? 'new-exploit' : ''}">
        <span title="${esc(r.task + ' :: ' + r.check)}"><strong style="color:var(--muted)">${esc(r.task)}</strong> ${esc(r.check)}</span>
        <span class="badge ${r.ok ? 'b-ok' : 'b-fail'}">${r.ok ? 'PASS' : 'FAIL'}</span>
      </div>
    `).join('');
  }

  function jumpToTask(slug) {
    document.getElementById('flt-suite').value = 'v3_all';
    document.getElementById('flt-reward').value = 'all';
    document.getElementById('flt-search').value = slug;
    renderExplorerList();
    document.getElementById('explorer').scrollIntoView({ behavior: 'smooth' });
  }

  function selectTrialAndScroll(tid) {
    document.getElementById('flt-suite').value = 'all';
    document.getElementById('flt-reward').value = 'all';
    document.getElementById('flt-search').value = '';
    selectedTrialId = tid;
    renderExplorerList();
    document.getElementById('explorer').scrollIntoView({ behavior: 'smooth' });
  }

  function bindUI() {
    document.querySelectorAll('[data-track]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-track]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentTrack = btn.getAttribute('data-track');
        renderLeaderboard();
      });
    });
    document.querySelectorAll('[data-chart]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-chart]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentRightChart = btn.getAttribute('data-chart');
        renderRightChart();
      });
    });
    ['flt-suite', 'flt-reward', 'flt-search'].forEach(id => {
      document.getElementById(id).addEventListener('input', renderExplorerList);
      document.getElementById(id).addEventListener('change', renderExplorerList);
    });
  }

  init().catch(err => {
    document.getElementById('kpi-grid').innerHTML = `<div class="callout">Failed loading <code>/swarm/data/swarm_data.json</code>: ${esc(err.message)}</div>`;
  });
})();
