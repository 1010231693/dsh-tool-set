// dsh-tool-control Client：设置面板「工具控制」页。布局 = 原型方案 A 终版。
window.__ModuleLoader__.load({
  id: '@local/dsh-tool-control',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback } = React;
    const ReactDOM = (() => { try { return require('react-dom'); } catch (e) { return null; } })();

    const CSS = `
.tc{--bg:#0e1013;--panel:#15181d;--panel2:#1a1e24;--line:#272c34;--line2:#313843;--text:#e7e9ec;--muted:#98a1ad;--dim:#6b7480;--accent:#4c8dff;--accent-soft:rgba(76,141,255,.16);--green:#3fb950;--green-soft:rgba(63,185,80,.16);--red:#e5534b;--red-soft:rgba(229,83,75,.14);color:var(--text);font-size:14px;line-height:1.5}
.tc .lede{color:var(--muted);margin:0 0 16px;font-size:13px}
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
.tcpop-full{background:var(--panel2);border:1px solid var(--line);border-radius:8px;color:var(--text);font-size:12.5px;padding:10px;max-height:220px;overflow:auto;white-space:pre-wrap;line-height:1.6}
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
      const [toast, setToast] = useState('');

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
            const found = rows.find((x) => x && String(x.ns || '').includes('tool-control')) ||
              rows.find((x) => x && String(x.ns || '').includes('dsh-tool-control'));
            if (found) {
              setRow(found);
              setErr('');
              try {
                for (let i = 0; i < 3; i++) {
                  const res = await fetch('/tool-control/world', { cache: 'no-store' });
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
                '未找到 tool-control 设置行。rows.length=' + rows.length +
                '；raw 类型=' + typeof raw + ' keys=' + Object.keys(raw || {}).join(',') +
                '；首行=' + JSON.stringify(rows[0]).slice(0, 220) +
                '；raw 头部=' + JSON.stringify(raw).slice(0, 300),
              );
              setRow(null); return;
            }
          } catch (e) { last = { thrown: String(e && e.message || e) }; }
          await new Promise((res) => setTimeout(res, 900));
        }
        setErr('未找到 tool-control 设置行。最后一次 describe 返回：' + JSON.stringify(last).slice(0, 400));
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
      const est = (it) => Math.max(120, Math.round((String(it.description || '').length || it.name.length + 40) / 2.5));
      const visibleItems = (g) => (g.items || []).filter((it) => scope === 'global'
        ? Object.values(it.visibility || {}).some(Boolean)
        : (it.visibility ? it.visibility[scope] !== false : true));
      const stats = (() => {
        let en = 0, od = 0, dis = 0, base = 0, save = 0;
        for (const g of universe.groups || []) for (const it of visibleItems(g)) {
          const m = modeOf(it.full || it.name); const c = est(it); base += c;
          if (m === 'enabled') en++; else if (m === 'ondemand') { od++; save += c - 40; } else { dis++; save += c; }
        }
        return { en, od, dis, base, save };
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

      const showToast = (m) => { setToast(m); setTimeout(() => setToast(''), 1800); };

      const setMode = (tool, m) => {
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') next.global[tool] = m;
        else { next.presets[scope] = next.presets[scope] || {}; next.presets[scope][tool] = m; }
        write({ statesJson: JSON.stringify(next) });
        showToast(`已改：${scope === 'global' ? '全局' : scope} · ${tool} → ${MODE_LABEL[m]}${scope !== 'global' ? '（覆盖）' : ''}`);
      };
      const restore = (tool) => {
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') delete next.global[tool]; else if (next.presets[scope]) delete next.presets[scope][tool];
        write({ statesJson: JSON.stringify(next) });
        showToast(`已恢复继承：${tool}`);
      };
      const clearScope = () => {
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') next.global = {}; else delete next.presets[scope];
        write({ statesJson: JSON.stringify(next) });
        showToast(`已清空 ${scope === 'global' ? '全局' : scope} 的全部覆盖`);
      };
      const bulk = (g, m) => {
        const next = JSON.parse(JSON.stringify(states));
        const names = visibleItems(g).map((it) => it.full || it.name);
        if (scope === 'global') for (const n of names) next.global[n] = m;
        else { next.presets[scope] = next.presets[scope] || {}; for (const n of names) next.presets[scope][n] = m; }
        write({ statesJson: JSON.stringify(next) });
        showToast(`整组设为${MODE_LABEL[m]}：${scope === 'global' ? '全局' : scope} · ${names.length} 项`);
      };
      const saveSummary = (tool, text) => {
        const next = Object.assign({}, summaries);
        if (text) next[tool] = text; else delete next[tool];
        write({ summariesJson: JSON.stringify(next) });
        setEditing(null);
        showToast(text ? `短说明已更新：${tool}` : `已恢复自动截取：${tool}`);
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
            it.src === 'bundled' ? '内置' : /^user/.test(it.src) ? '用户' : it.src)
          : null;
        return h('div', { className: 'row', key: tool + '-row' },
          h('span', { className: 'tname' }, it.name),
          h('span', {
            className: 'tdesc' + (m === 'ondemand' ? '' : ' dimmed'),
            title: '单击编辑短说明',
            onClick: () => setEditing({ tool, value: summaries[tool] || '', full: it.description || '' }),
          }, sum),
          srcTag,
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
        const non = items.filter((it) => modeOf(it.full || it.name) !== 'enabled').length;
        const uni = items.every((it) => modeOf(it.full || it.name) === modeOf(items[0].full || items[0].name)) ? modeOf(items[0].full || items[0].name) : null;
        return h('div', { className: 'group' + (open ? ' open' : ''), key: g.id },
          h('div', { className: 'group-head', role: 'button', tabIndex: 0, onClick: () => setExpanded((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; }) },
            h('span', { className: 'chev' }, '▶'),
            h('span', { className: 'gl' }, g.label),
            h('span', { className: 'cnt' }, `${items.length} 项${non ? ` · ${non} 项非启用` : ' · 全部启用'}`),
            h('span', { className: 'sp' }),
            h('span', { className: 'seg', title: '一键切换该类下所有工具的状态' },
              MODES.map((m) => h('button', { key: m, className: uni === m ? 'on-' + m : '', onClick: (e) => { e.stopPropagation(); bulk(g, m); } }, MODE_LABEL[m]))),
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
            ),
            h('div', { className: 'stats' },
              h('span', null, h('b', { className: 'g' }, String(stats.en)), ' 启用'),
              h('span', null, h('b', { className: 'b' }, String(stats.od)), ' 按需'),
              h('span', null, h('b', { className: 'r' }, String(stats.dis)), ' 禁用'),
              h('span', { className: 'sbar' },
                h('i', { className: 'sg', style: { width: (stats.en / Math.max(1, stats.base) * 100) + '%' } }),
                h('i', { className: 'sb', style: { width: (stats.od / Math.max(1, stats.base) * 100) + '%' } }),
                h('i', { className: 'sr', style: { width: (stats.dis / Math.max(1, stats.base) * 100) + '%' } }),
              ),
              h('span', { className: 'save' }, `预估节省 ${(stats.save / 1000).toFixed(1)}k tokens / 会话`),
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
          h('label', null, '完整详细说明（只读）'),
          h('div', { className: 'tcpop-full' }, editing.full || '（宇宙数据中无完整说明）'),
          h('label', null, '按需短说明（留空 = 自动截取完整说明首句；保存后模型在目录里看到这一句）'),
          h('textarea', {
            rows: 3, defaultValue: editing.value,
            placeholder: '留空 = 自动截取完整说明的第一句',
            onChange: (e) => { editing.value = e.target.value; },
          }),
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
        toast ? h('div', { style: { position: 'fixed', top: 14, left: '50%', transform: 'translateX(-50%)', zIndex: 70, background: '#1a1e24', border: '1px solid #313843', color: '#e7e9ec', borderRadius: 8, padding: '7px 14px', fontSize: 12.5 } }, toast) : null,
      );
    }

    let CLIENT_CTX = null;

    return {
      inject: ['slots', 'remote', 'remote.settings'],
      apply(ctx) {
        CLIENT_CTX = ctx;
        ctx.slots.inject('settings.section', () => ctx.slots.register(
          { name: 'settings.section', id: 'tool-control', order: 90, label: '工具控制' },
          ToolControlPanel,
        ));
      },
    };
  },
});