// dsh-tool-set Client：设置面板「工具控制」页。布局 = 原型方案 A 终版。
window.__ModuleLoader__.load({
  id: 'dsh-tool-set',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback } = React;
    const ReactDOM = (() => { try { return require('react-dom'); } catch (e) { return null; } })();

    const CSS = `
.tc{--bg:#0e1013;--panel:#15181d;--panel2:#1a1e24;--line:#272c34;--line2:#313843;--text:#e7e9ec;--muted:#98a1ad;--dim:#6b7480;--accent:#4c8dff;--accent-soft:rgba(76,141,255,.16);--green:#3fb950;--green-soft:rgba(63,185,80,.16);--red:#e5534b;--red-soft:rgba(229,83,75,.14);color:var(--text);font-size:14px;line-height:1.5}
.tc .lede{color:var(--muted);margin:0 0 16px;font-size:13px}
.tc .io{margin-left:auto;display:flex;gap:8px;align-items:center}
.tc .iobtn{border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:6px;padding:3px 10px;font-size:12px;cursor:pointer;font-family:inherit;line-height:1.6}
.tc .iobtn:hover{border-color:var(--accent);color:var(--accent)}
.tc .iomsg{max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11.5px;color:var(--accent);cursor:pointer}
.tc .notice .x{opacity:.6}
.tc .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;align-items:center}
.tc .tabs button{border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:999px;padding:5px 16px;font-size:13px;cursor:pointer;font-family:ui-monospace,Consolas,"PingFang SC",monospace}
.tc .tabs button:hover{border-color:var(--line2);color:var(--text)}
.tc .tabs button.on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.tc .tabs .ov{font-size:11px;color:#e3b341;margin-left:6px}
.tc .tab-sep{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:var(--accent-soft);color:var(--accent);font-size:12px;line-height:1;margin:0 3px;flex:none}
.tc .card{border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:14px 16px;max-width:100%;box-sizing:border-box}
.tc .scope-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;font-size:12px;color:var(--muted)}
.tc .scope-head b{color:var(--accent)}
.tc .scope-head b.l2{color:#d29922}
.tc .linkbtn{background:none;border:none;color:var(--accent);font-size:12px;cursor:pointer;padding:0}
.tc .linkbtn:hover{text-decoration:underline}
.tc .stats{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px;font-size:12px;color:var(--muted)}
.tc .save{flex:none}
.tc .stats b.g{color:#4ccf5e}.tc .stats b.b{color:#6ea8ff}.tc .stats b.r{color:#f07d76}
.tc .sbar{flex:1;min-width:140px;height:6px;border-radius:3px;background:var(--panel2);overflow:hidden;display:flex}
.tc .sbar i{display:block;height:100%}
.tc .sbar .sg{background:var(--green)}.tc .sbar .sb{background:var(--accent)}.tc .sbar .sr{background:var(--red)}
.tc .save{color:#4ccf5e;font-weight:600}
.tc .group{border:1px solid var(--line);border-radius:10px;background:var(--panel);margin-bottom:8px;overflow:hidden}
.tc .group-head{display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:none;border:none;color:var(--text);padding:10px 12px;cursor:pointer;font-size:13px;box-sizing:border-box}
.tc .group-head:hover{background:var(--panel2)}
.tc .chev{color:var(--dim);font-size:11px;flex:none}
.tc .group.open .chev{display:inline-block;transform:rotate(90deg)}
.tc .gl{color:var(--accent);font-weight:600}
.tc .cnt{color:var(--dim);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.tc .sp{flex:1}
.tc .seg{display:inline-flex;gap:4px}
.tc .seg{flex:none}
.tc .seg button{border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:999px;padding:2px 10px;font-size:12px;cursor:pointer}
.tc .seg button:hover{border-color:var(--line2);color:var(--text)}
.tc .seg button.on-enabled{background:var(--green-soft);color:#4ccf5e;border-color:rgba(63,185,80,.45)}
.tc .seg button.on-ondemand{background:var(--accent-soft);color:#6ea8ff;border-color:rgba(76,141,255,.45)}
.tc .seg button.on-disabled{background:var(--red-soft);color:#f07d76;border-color:rgba(229,83,75,.4)}
.tc .seg .n{margin-left:5px;font-size:11px;opacity:.62;font-variant-numeric:tabular-nums}
.tc .row{display:flex;align-items:center;gap:12px;padding:6px 8px;border-radius:8px}
.tc .row:hover{background:var(--panel2)}
.tc .tname{font-family:ui-monospace,Consolas,monospace;font-size:12.5px;flex:none;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc .tdesc{flex:1;min-width:60px;color:var(--muted);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;border-bottom:1px dashed transparent}
.tc .tdesc:hover{border-bottom-color:var(--line2);color:var(--text)}
.tc .tdesc.dimmed{color:var(--dim)}
.tc .tag{font-size:11px;border-radius:5px;padding:1px 7px;border:1px solid var(--line);color:var(--dim);flex:none}
.tc .tag.inherit{color:var(--muted)}
.tc .tag.override{color:#e3b341;border-color:rgba(210,153,34,.5)}
.tc .group-body{padding:2px 12px 12px}
.tcpop{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:24px}
.tcpop-box{width:min(600px,94vw);max-height:86vh;overflow:auto;background:var(--panel);border:1px solid var(--line2);border-radius:12px;padding:16px 18px;box-shadow:0 12px 40px rgba(0,0,0,.5)}
.tcpop-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.tcpop-head .tt{font-family:ui-monospace,Consolas,monospace;font-size:14px;color:var(--text)}
.tcpop-head .x{background:none;border:none;color:var(--muted);cursor:pointer;font-size:14px}
.tcpop label{display:block;font-size:12px;color:var(--muted);margin:10px 0 4px}
.tcpop textarea{width:100%;background:var(--panel2);border:1px solid var(--line);border-radius:8px;color:var(--text);font-size:13px;padding:8px;font-family:inherit;resize:vertical;box-sizing:border-box}
.tcpop-full{background:var(--panel2);border:1px solid var(--line);border-radius:8px;color:var(--text);font-size:12.5px;padding:10px;max-height:260px;overflow:auto;white-space:pre-wrap;line-height:1.6}
.tc-hint-pop{font-size:11.5px;color:var(--dim);margin:6px 0 0;line-height:1.6}
.tc-hint{display:flex;gap:7px;align-items:flex-start;font-size:12px;color:var(--dim);line-height:1.65;margin:-2px 0 12px;text-wrap:pretty}
.tc-hint .hi{flex:none;color:var(--accent);opacity:.8;line-height:1.6}
.tc-hint em{font-style:normal;color:var(--muted)}
.tc-hint .k{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;color:var(--muted);background:var(--panel2);border:1px solid var(--line2);border-radius:4px;padding:0 5px;white-space:nowrap}
.tcpop-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
.tcpop-actions button{border-radius:8px;padding:5px 16px;font-size:13px;cursor:pointer;border:1px solid var(--line2)}
.tcpop-actions .save{background:var(--accent);border-color:var(--accent);color:#fff}
.tcpop-actions .cancel{background:transparent;color:var(--muted)}
.tc .err{color:#f07d76;font-size:13px}
`;

    const MODES = ['enabled', 'ondemand', 'disabled'];
    const MODE_LABEL = { enabled: '启用', ondemand: '按需', disabled: '禁用' };

    function ToolControlPanel() {
      const [row, setRow] = useState(null);
      const [err, setErr] = useState('');
      const [universeState, setUniverse] = useState({ groups: [], presets: [] });
      const [scope, setScope] = useState('global');
      const [expanded, setExpanded] = useState(() => new Set());
      const [editing, setEditing] = useState(null); // {tool, value, full} | null
      const [notice, setNotice] = useState(''); // 导入结果等一次性提示

      const load = useCallback(async () => {
        const r = CLIENT_CTX && CLIENT_CTX.remote;
        if (!r || !r.settings) { setErr('客户端缺少 ctx.remote.settings。'); setRow(null); return; }
        let last = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const raw = await r.settings.describe();
            last = raw;
            // 递归收集任何形状里带 ns 的描述符（信封 {ok,value:{writable,hasDocument,namespaces:{...}}}）。
            const collectRows = (x, depth) => {
              if (depth > 5 || x == null) return [];
              if (Array.isArray(x)) return x.flatMap((v) => collectRows(v, depth + 1));
              if (typeof x !== 'object') return [];
              if (typeof x.ns === 'string' && x.ns) return [x];
              const inner = x.value ?? x.namespaces ?? x.rows ?? x.data ?? x.items;
              if (inner && inner !== x) return collectRows(inner, depth + 1);
              return Object.values(x).flatMap((v) => collectRows(v, depth + 1));
            };
            const rows = collectRows(raw, 0).filter((x) => x && typeof x === 'object');
            const found = rows.find((x) => x && String(x.ns || '').includes('tool-set')) ||
              rows.find((x) => x && String(x.ns || '').includes('dsh-tool-set'));
            if (found) {
              setRow(found);
              setErr('');
              try {
                for (let i = 0; i < 3; i++) {
                  const res = await fetch('/tool-set/world', { cache: 'no-store' });
                  if (res.ok) {
                    const u = await res.json();
                    if (u && Array.isArray(u.presets) && u.presets.length) { setUniverse(u); break; }
                  }
                  if (i < 2) await new Promise((r) => setTimeout(r, 1200));
                }
              } catch (e) { /* 保留上一次宇宙 */ }
              return;
            }
            if (rows.length) {
              setErr(
                '未找到 tool-set 设置行。rows.length=' + rows.length +
                '；raw 类型=' + typeof raw + ' keys=' + Object.keys(raw || {}).join(',') +
                '；首行=' + JSON.stringify(rows[0]).slice(0, 220) +
                '；raw 头部=' + JSON.stringify(raw).slice(0, 300),
              );
              setRow(null); return;
            }
          } catch (e) { last = { thrown: String(e && e.message || e) }; }
          await new Promise((res) => setTimeout(res, 900));
        }
        setErr('未找到 tool-set 设置行。最后一次 describe 返回：' + JSON.stringify(last).slice(0, 400));
        setRow(null);
      }, []);

      useEffect(() => { load(); }, [load]);

      const value = (row && (row.value ?? row.config ?? row.current ?? {})) || {};
      const formField = (v) => (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v ? v.value : v);
      const parseField = (raw) => {
        const v0 = formField(raw);
        if (typeof v0 === 'string') { try { return JSON.parse(v0); } catch { return {}; } }
        return v0 && typeof v0 === 'object' ? v0 : {};
      };
      const rawStates = parseField(value.statesJson);
      const states = {
        global: rawStates.global && typeof rawStates.global === 'object' ? rawStates.global : {},
        presets: rawStates.presets && typeof rawStates.presets === 'object' ? rawStates.presets : {},
      };
      const summaries = parseField(value.summariesJson);
      const universe = universeState;
      const presets = universe.presets || [];

      const modeOf = (tool) => scope === 'global'
        ? (states.global[tool] ?? 'enabled')
        : (states.presets[scope]?.[tool] ?? states.global[tool] ?? 'enabled');
      const isOverride = (tool) => scope === 'global'
        ? states.global[tool] !== undefined
        : (states.presets[scope] || {})[tool] !== undefined;
      const overrideCount = (p) => Object.keys(p === 'global' ? states.global : (states.presets[p] || {})).length;
      const tok = (n) => Math.round(n / 2.5);
      const descChars = (it) => (it.descChars != null ? it.descChars : String(it.description || '').length);
      // 启用成本 ≈ 说明 + 参数 schema；按需成本 ≈ 说明全文（仅省掉 schema）；禁用 0。
      const costTotal = (it) => Math.max(120, tok(descChars(it) + (it.schemaChars || 0)));
      const costDesc = (it) => Math.max(40, tok(descChars(it)));
      const visibleItems = (g) => (g.items || []).filter((it) => scope === 'global'
        ? Object.values(it.visibility || {}).some(Boolean)
        : (it.visibility ? it.visibility[scope] !== false : true));
      const stats = (() => {
        let en = 0, od = 0, dis = 0, enT = 0, odT = 0, disT = 0, save = 0;
        for (const g of universe.groups || []) for (const it of visibleItems(g)) {
          const m = modeOf(it.full || it.name);
          const total = costTotal(it);
          const desc = Math.min(total, costDesc(it));
          if (m === 'enabled') { en++; enT += total; }
          else if (m === 'ondemand') { od++; odT += desc; save += Math.max(0, total - desc); }
          else { dis++; disT += total; save += total; }
        }
        return { en, od, dis, base: enT + odT + disT, enT, odT, disT, save };
      })();

      const write = useCallback(async (patch) => {
        const r = CLIENT_CTX && CLIENT_CTX.remote;
        if (!r || !row) return;
        try {
          const res = await r.settings.update(row.ns, patch, row.revision);
          if (res && res.ok === false) setErr('写入失败：' + String(res.error && res.error.message || ''));
          await load();
        } catch (e) { setErr('写入失败：' + String(e && e.message || e)); }
      }, [row]);


      const setMode = (tool, m) => {
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') next.global[tool] = m;
        else { next.presets[scope] = next.presets[scope] || {}; next.presets[scope][tool] = m; }
        write({ statesJson: JSON.stringify(next) });
      };
      const restore = (tool) => {
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') delete next.global[tool]; else if (next.presets[scope]) delete next.presets[scope][tool];
        write({ statesJson: JSON.stringify(next) });
      };
      const clearScope = () => {
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') next.global = {}; else delete next.presets[scope];
        write({ statesJson: JSON.stringify(next) });
      };
      const bulk = (g, m) => {
        const next = JSON.parse(JSON.stringify(states));
        const names = visibleItems(g).map((it) => it.full || it.name);
        if (scope === 'global') for (const n of names) next.global[n] = m;
        else { next.presets[scope] = next.presets[scope] || {}; for (const n of names) next.presets[scope][n] = m; }
        write({ statesJson: JSON.stringify(next) });
      };
      const saveSummary = (tool, text) => {
        const next = Object.assign({}, summaries);
        if (text) next[tool] = text; else delete next[tool];
        write({ summariesJson: JSON.stringify(next) });
        setEditing(null);
      };

      // 导出/导入都走 Host 的 HTTP 路由：导出由 Host 落盘（Electron 里 a[download] 不一定可用），
      // 导入由 Host 按当前宇宙过滤，缺的工具/预设/技能自动忽略。
      const exportCfg = async () => {
        try {
          const res = await fetch('/tool-set/export', { method: 'POST' });
          const j = await res.json();
          if (j && j.ok) setNotice('已导出到 ' + j.path + '（全局 ' + j.global + ' 项，预设 ' + j.presets + ' 个）');
          else setNotice('导出失败：' + String((j && j.error) || res.status));
        } catch (e) { setNotice('导出失败：' + String((e && e.message) || e)); }
      };

      // 导入：优先用剪贴板里的导出 JSON；没有就让 Host 去 Downloads 找最新一份（Electron 里 file input 不一定能弹框）。
      const importCfg = async () => {
        try {
          let text = '';
          try { text = await navigator.clipboard.readText(); } catch { text = ''; }
          const looksJson = text && text.trim().startsWith('{') && text.includes('states');
          const body = looksJson ? text : JSON.stringify({ __latest: true });
          const res = await fetch('/tool-set/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
          const j = await res.json();
          if (!j || !j.ok) { setNotice('导入失败：' + String((j && j.error) || res.status)); return; }
          await write({ statesJson: j.statesJson, summariesJson: j.summariesJson });
          const ig = (j.ignored && j.ignored.length) || 0;
          const tail = ig ? '（忽略：' + j.ignored.slice(0, 6).join('、') + (ig > 6 ? '…' : '') + '）' : '';
          setNotice('导入完成：应用 ' + j.applied + ' 项，忽略 ' + ig + ' 项' + tail);
        } catch (e) { setNotice('导入失败：' + String((e && e.message) || e)); }
      };

      const seg = (tool, mini) => h('span', { className: 'seg', key: tool },
        MODES.map((m) => h('button', {
          key: m, className: modeOf(tool) === m ? 'on-' + m : '', title: MODE_LABEL[m],
          onClick: (e) => { e.stopPropagation(); setMode(tool, m); },
        }, mini ? '' : MODE_LABEL[m])));

      const rowEl = (g, it) => {
        const tool = it.full || it.name;
        const m = modeOf(tool);
        const sum = summaries[tool] || it.summary || tool + '：按需读取完整说明后调用';
        const ov = isOverride(tool);
        const tag = scope !== 'global'
          ? h('span', { className: 'tag ' + (ov ? 'override' : 'inherit') }, ov ? '覆盖' : '继承')
          : null;
        const srcTag = it.src
          ? h('span', { className: 'tag', title: '来源：' + it.src },
            ({ bundled: '内置', custom: '预设', 'user-dsh': '用户', 'user-agents': '用户', 'project-dsh': '项目', 'project-agents': '项目' })[it.src] || it.src)
          : null;
        const nativeTag = it.modelInvocable === false
          ? h('span', { className: 'tag', title: 'SKILL.md 声明了 disable-model-invocation：原生就不进模型目录，三态对它没有实际影响' }, '原生隐藏')
          : null;
        return h('div', { className: 'row', key: tool + '-row' },
          h('span', { className: 'tname' }, it.name),
          h('span', {
            className: 'tdesc' + (m === 'ondemand' ? '' : ' dimmed'),
            title: '单击查看完整说明 / 自定义注入文本（此行仅展示）',
            onClick: () => setEditing({ tool, value: summaries[tool] || '', full: it.description || '' }),
          }, sum),
          srcTag,
          nativeTag,
          tag,
          h('span', { style: { flex: 'none', display: 'flex', gap: '10px', alignItems: 'center' } },
            ov && scope !== 'global' ? h('button', { className: 'linkbtn', onClick: () => restore(tool) }, '恢复继承') : null,
            seg(tool)),
        );
      };

      const groupEl = (g) => {
        const items = visibleItems(g);
        if (!items.length) return null;
        const open = expanded.has(g.id);
        const counts = { enabled: 0, ondemand: 0, disabled: 0 };
        for (const it of items) counts[modeOf(it.full || it.name)] += 1;
        const non = counts.ondemand + counts.disabled;
        const uni = items.every((it) => modeOf(it.full || it.name) === modeOf(items[0].full || items[0].name)) ? modeOf(items[0].full || items[0].name) : null;
        return h('div', { className: 'group' + (open ? ' open' : ''), key: g.id },
          h('div', { className: 'group-head', role: 'button', tabIndex: 0, onClick: () => setExpanded((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; }) },
            h('span', { className: 'chev' }, '▶'),
            h('span', { className: 'gl' }, g.label),
            h('span', { className: 'cnt' }, `${items.length} 项${non ? ` · ${non} 项非启用` : ' · 全部启用'}`),
            h('span', { className: 'sp' }),
            h('span', { className: 'seg', title: '一键切换该类下所有工具的状态' },
              MODES.map((m) => h('button', { key: m, className: uni === m ? 'on-' + m : '', onClick: (e) => { e.stopPropagation(); bulk(g, m); } },
                MODE_LABEL[m],
                h('span', { className: 'n', title: `当前 ${MODE_LABEL[m]} 的数量` }, String(counts[m])))),
            ),
          ),
          open ? h('div', { className: 'group-body' }, items.map((it) => rowEl(g, it))) : null,
        );
      };

      const content = () => {
        if (err) return h('div', { className: 'err' }, err);
        if (!row) return h('div', { className: 'cnt' }, '加载中…');
        const tabs = ['global'].concat(presets.map((p) => p.id));
        return h(React.Fragment, null,
          h('p', { className: 'lede' }, '全局为默认配置；每个预设继承全局，并可单独覆盖。未配置的预设保持 DSH 自带行为。'),
          h('div', { className: 'tabs' },
            tabs.map((p, i) => h(React.Fragment, { key: p },
              i === 1 ? h('span', { className: 'tab-sep', title: '一级 → 二级' }, '》') : null,
              h('button', { className: scope === p ? 'on' : '', onClick: () => setScope(p) },
                p === 'global' ? '全局' : p,
                p !== 'global' && overrideCount(p) ? h('span', { className: 'ov' }, String(overrideCount(p))) : null),
            )),
          ),
          h('div', { className: 'card' },
            h('div', { className: 'scope-head' },
              h('span', null, h('b', { className: scope === 'global' ? '' : 'l2' }, scope === 'global' ? '全局' : scope), scope === 'global' ? ' 所有预设的默认值' : ' 继承全局，可逐格覆盖'),
              scope !== 'global' && overrideCount(scope) ? h('button', { className: 'linkbtn', onClick: clearScope }, '清空本预设覆盖') : null,
              h('span', { className: 'io' },
                notice ? h('span', { className: 'iomsg', title: notice, onClick: () => setNotice('') }, notice.length > 46 ? notice.slice(0, 46) + '…' : notice) : null,
                h('button', { className: 'iobtn', onClick: exportCfg, title: '把当前三态与自定义说明导出为 JSON 文件' }, '导出配置'),
                h('button', { className: 'iobtn', onClick: importCfg, title: '导入导出的 JSON：优先读剪贴板，否则读 Downloads 里最新一份；当前不存在的工具 / 预设 / 技能会被忽略' }, '导入配置'),
              ),
            ),
            h('div', { className: 'stats' },
              h('span', null, h('b', { className: 'g' }, String(stats.en)), ' 启用'),
              h('span', null, h('b', { className: 'b' }, String(stats.od)), ' 按需'),
              h('span', null, h('b', { className: 'r' }, String(stats.dis)), ' 禁用'),
              h('span', { className: 'sbar' },
                h('i', { className: 'sg', style: { width: (stats.enT / Math.max(1, stats.base) * 100) + '%' } }),
                h('i', { className: 'sb', style: { width: (stats.odT / Math.max(1, stats.base) * 100) + '%' } }),
                h('i', { className: 'sr', style: { width: (stats.disT / Math.max(1, stats.base) * 100) + '%' } }),
              ),
              h('span', { className: 'save' }, `预估节省 ${(stats.save / 1000).toFixed(1)}k tokens / 会话`),
            ),
            h('div', { className: 'tc-hint' },
              h('span', { className: 'hi' }, 'ⓘ'),
              h('span', null,
                '按需项注入完整说明、只省掉参数 schema；模型调入口工具 ',
                h('span', { className: 'k' }, 'tool_info(name)'),
                ' 取 schema 后即可调用。该入口常驻、',
                h('em', null, '不受三态控制'),
                '，也不在下方分组中。'),
            ),
            (universe.groups || []).map(groupEl),
          ),
        );
      };

      const modalEl = editing ? h('div', { className: 'tc tcpop', onClick: (e) => { if (e.target === e.currentTarget) setEditing(null); } },
        h('div', { className: 'tcpop-box', onClick: (e) => e.stopPropagation() },
          h('div', { className: 'tcpop-head' },
            h('span', { className: 'tt' }, editing.tool + '（' + (scope === 'global' ? '全局' : scope) + '）'),
            h('button', { className: 'x', onClick: () => setEditing(null) }, '✕'),
          ),
          h('label', null, '完整详细说明（只读 · 按需时全文注入，不截断）'),
          h('div', { className: 'tcpop-full' }, editing.full || '（该条目未提供说明）'),
          h('label', null, '自定义说明（可选 · 留空 = 注入上方完整说明原文）'),
          h('textarea', {
            rows: 3, defaultValue: editing.value,
            placeholder: '留空即注入上方原文',
            onChange: (e) => { editing.value = e.target.value; },
          }),
          h('p', { className: 'tc-hint-pop' }, '仅按需状态生效：留空注入上方全文，填写则按你的文本注入。启用状态仍走 DSH 原生注入，此处不影响。'),
          h('div', { className: 'tcpop-actions' },
            h('button', { className: 'cancel', onClick: () => setEditing(null) }, '取消'),
            h('button', { className: 'save', onClick: () => saveSummary(editing.tool, String(editing.value || '').trim()) }, '保存'),
          ),
        ),
      ) : null;

      const modal = modalEl ? (ReactDOM && ReactDOM.createPortal ? ReactDOM.createPortal(modalEl, document.body) : modalEl) : null;

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('div', { className: 'tc' }, content()),
        modal,
      );
    }

    let CLIENT_CTX = null;

    return {
      inject: ['slots', 'remote', 'remote.settings'],
      apply(ctx) {
        CLIENT_CTX = ctx;
        ctx.slots.inject('settings.section', () => ctx.slots.register(
          { name: 'settings.section', id: 'tool-set', order: 90, label: '工具控制' },
          ToolControlPanel,
        ));
      },
    };
  },
});