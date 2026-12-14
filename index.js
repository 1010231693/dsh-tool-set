// dsh-tool-set Host：三态引擎（启用/按需/禁用）+ tool_info 物化 + 按需目录 + 设置面板数据源。
// 生效范围模型见 docs/adr/0002-two-level-effective-scope.md；物化机制见 docs/adr/0001-on-demand-materialization.md。
import z from '@deepseek-ai/schemastery';
import fs from 'node:fs';
import path from 'node:path';
// 日志走内存缓冲 + 异步落盘：热路径（assemble / pre-step / getAll）里同步 appendFileSync 会拖慢每一步。
const LOG_PATH = 'D:\\Work\\Agent\\My-Project\\dsh-tool-control\\debug.log';
let logQueue = [];
let logTimer = null;
const flushLog = () => {
  logTimer = null;
  if (!logQueue.length) return;
  const chunk = logQueue.join('\n') + '\n';
  logQueue = [];
  try { fs.appendFile(LOG_PATH, chunk, () => {}); } catch { /* ignore */ }
};
const debugLog = (m) => {
  logQueue.push(m);
  if (logQueue.length >= 200) flushLog();
  else if (!logTimer) logTimer = setTimeout(flushLog, 600);
};

const BUILTIN_PRESETS = ['standard', 'chat', 'ptc', 'minimal', 'cordis'];

export const Config = z.object({
  // 稀疏状态：{ global: {tool: mode}, presets: {presetId: {tool: mode}} }，mode ∈ enabled|ondemand|disabled
  // volatile：设置表单只投影 volatile 字段；volatile 改动就地生效不重启插件。
  statesJson: z.string().default('{"global":{},"presets":{}}').volatile(),
  // 说明覆盖：{ toolName: text }，命中时按需注入该文本；缺省注入完整说明原文。
  summariesJson: z.string().default('{}').volatile(),

});

export const inject = ['tools', 'systemPrompt', 'agentPresets', 'skills'];

function parseJson(s, fallback) {
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
}
// volatile 字段在 config 代理上可能是带 .get() 的活值，两种形态都兼容。
function cfgGet(v) {
  if (v && typeof v === 'object' && typeof v.get === 'function') { try { return v.get(); } catch { return undefined; } }
  return v;
}
function estTokens(desc, name) {
  const len = String(desc || '').length || String(name || '').length + 40;
  return Math.max(120, Math.round(len / 2.5));
}
// 面板行展示用的一句摘要（仅 UI 展示，不参与任何注入）。
function defaultSummary(name, desc) {
  const first = String(desc || '').split(/[\n。]/)[0].trim();
  if (!first) return name + '：按需时注入完整说明原文';
  return first.length > 28 ? first.slice(0, 28) + '…' : first;
}
// 按需目录实际注入的文本：用户自定义优先；否则完整说明原文，不做任何截断。
function injectText(name, desc, custom) {
  const c = String(custom || '').trim();
  if (c) return c;
  const d = String(desc || '').trim();
  return d || name + '：（该条目未提供说明）';
}
// 参数 schema 的字符量（用于面板估算；schema 不注入上下文，由 tool_info 现取）。
function schemaChars(t) {
  try {
    const s = t && (t.parameters ?? t.schema ?? t.inputSchema);
    return s ? JSON.stringify(s).length : 0;
  } catch { return 0; }
}

export function apply(ctx, config) {
  // 解析缓存：配置字符串不变就复用上次的解析结果，避免热路径里反复 JSON.parse。
  let stateRaw = null;
  let stateVal = { global: {}, presets: {} };
  const readState = () => {
    const raw = String(cfgGet(config.statesJson) ?? '');
    if (raw === stateRaw) return stateVal;
    const st = parseJson(raw, { global: {}, presets: {} });
    stateRaw = raw;
    stateVal = { global: st.global || {}, presets: st.presets || {} };
    return stateVal;
  };
  let sumRaw = null;
  let sumVal = {};
  const readSummaries = () => {
    const raw = String(cfgGet(config.summariesJson) ?? '');
    if (raw === sumRaw) return sumVal;
    sumRaw = raw;
    sumVal = parseJson(raw, {});
    return sumVal;
  };
  const modeOf = (st, scope, tool) => (st.presets[scope] || {})[tool] ?? st.global[tool] ?? 'enabled';
  const agentStates = new Map();
  // 原始 getAll：准入投影与面板取数都要绕过投影，避免自过滤。
  let rawGetAll = null;
  try { rawGetAll = ctx.tools.getAll.bind(ctx.tools); } catch { rawGetAll = () => []; }
  let universeCache = null;

  /* ---------- 工具宇宙 ---------- */
  // 技能来源的展示顺序：应用内置 → 官方预设包附带（custom）→ 用户目录 → 项目目录。
  // 与 dsh-skill-filesystem 的 rank（project 100/200、custom 300、user 400/500）不同，这里只按面板可读性排。
  const SKILL_SRC_ORDER = {
    bundled: 0,
    custom: 1,
    'user-dsh': 2,
    'user-agents': 2,
    'project-dsh': 3,
    'project-agents': 3,
  };
  const buildUniverse = async () => {
    // 宿主作用域的工具（MCP 工具注册在宿主层）
    let hostTools = [];
    try { hostTools = rawGetAll(); } catch { hostTools = []; }
    let presets = [];
    try { presets = await ctx.agentPresets.list(); } catch { presets = []; }
    presets = presets
      .map((p) => ({ id: p.id, name: p.name || p.id, order: p.order || 0, builtin: BUILTIN_PRESETS.includes(p.id) }))
      .sort((a, b) => ((a.builtin ? 0 : 1) - (b.builtin ? 0 : 1)) || (a.order - b.order) || a.id.localeCompare(b.id));
    // 逐预设挂载，收集该预设可见的工具与技能（预设挂载的工具只出现在预设作用域）
    const perPreset = {};
    const toolInfo = new Map(); // name -> { description, descChars, schemaChars }
    const skillDesc = new Map(); // name -> {description, src}（并集）
    for (const t of hostTools) {
      if (t && t.name && t.name !== 'tool_info') {
        const description = t.description || '';
        toolInfo.set(t.name, { description, descChars: description.length, schemaChars: schemaChars(t) });
      }
    }
    for (const p of presets) {
      let lease = null;
      try {
        lease = await ctx.agentPresets.acquireScope(p.id);
        const key = lease && lease.key;
        if (!key) { perPreset[p.id] = null; debugLog('scope ' + p.id + ' no key'); continue; }
        const tools = rawGetAll(key) || [];
        for (const t of tools) {
          if (!t || !t.name || t.name === 'tool_info') continue;
          const prev = toolInfo.get(t.name);
          const description = t.description || (prev && prev.description) || '';
          toolInfo.set(t.name, {
            description,
            descChars: description.length,
            schemaChars: (prev && prev.schemaChars) || schemaChars(t),
          });
        }
        let skills = [];
        try { skills = (await ctx.skills.list({ scope: key })) || []; } catch { skills = []; }
        for (const s of skills) skillDesc.set(s.name, {
          description: s.description || s.whenToUse || '',
          src: s.source || '',
          // SKILL.md 的 disable-model-invocation → invocation.modelInvocable=false：原生就不在模型目录里。
          modelInvocable: !(s.invocation && s.invocation.modelInvocable === false),
        });
        perPreset[p.id] = { tools: new Set(tools.map((t) => t.name)), skills: new Set(skills.map((s) => s.name)) };
        debugLog('scope ' + p.id + ' tools=' + tools.length + ' skills=' + skills.length);
      } catch (e) { perPreset[p.id] = null; debugLog('scope FAIL ' + p.id + ' ' + (e && e.message)); }
      finally { try { if (lease && typeof lease[Symbol.asyncDispose] === 'function') await lease[Symbol.asyncDispose](); } catch { /* ignore */ } }
    }
    const mcp = new Map();
    const sys = [];
    for (const [name, info] of toolInfo) {
      const item = { full: name, description: info.description, descChars: info.descChars, schemaChars: info.schemaChars };
      if (name.startsWith('mcp__')) {
        const parts = name.split('__');
        const server = parts[1] || 'mcp';
        if (!mcp.has(server)) mcp.set(server, []);
        mcp.get(server).push({ ...item, name: name.slice(parts[0].length + 1 + parts[1].length + 2) });
      } else {
        sys.push({ ...item, name });
      }
    }
    const withVis = (items) => items.map((it) => ({
      ...it,
      summary: defaultSummary(it.name, it.description),
      visibility: Object.fromEntries(presets.map((p) => [p.id, perPreset[p.id] ? (perPreset[p.id].tools || perPreset[p.id].skills).has(it.full) : true])),
    }));
    const groups = [{ id: 'sys', label: 'DSH 内置工具', items: withVis(sys) }];
    for (const [server, arr] of mcp) groups.push({ id: 'mcp-' + server, label: 'MCP · ' + server, items: withVis(arr) });
    groups.push({
      id: 'skills', label: '技能 Skills',
      items: [...skillDesc.entries()]
        .sort((a, b) => {
          const ra = SKILL_SRC_ORDER[a[1].src];
          const rb = SKILL_SRC_ORDER[b[1].src];
          const da = ra === undefined ? 9 : ra;
          const db = rb === undefined ? 9 : rb;
          return da !== db ? da - db : String(a[0]).localeCompare(String(b[0]));
        })
        .map(([name, info]) => ({
          full: name, name, description: info.description, src: info.src,
          descChars: String(info.description || '').length, schemaChars: 0,
          modelInvocable: info.modelInvocable !== false,
          summary: defaultSummary(name, info.description),
          visibility: Object.fromEntries(presets.map((p) => [p.id, perPreset[p.id] ? perPreset[p.id].skills.has(name) : true])),
        })),
    });
    return { presets, groups };
  };
  // 宇宙缓存：按需构建（HTTP 请求上下文是干净的，不做配置写入——HMR ALS 上下文会拒绝）。
  // 空构建（预设注册表尚未就绪）不写缓存，避免面板拿到空洞的宇宙。
  let universeAt = 0;
  const refreshUniverse = async () => {
    try {
      const u = await buildUniverse();
      debugLog('build: presets=' + u.presets.length + ' groups=' + u.groups.length + ' items=' + u.groups.reduce((a, g) => a + g.items.length, 0));
      if (u.presets.length) { universeCache = u; universeAt = Date.now(); }
    } catch (e) { debugLog('universe build failed: ' + (e && e.message)); }
  };
  const getUniverse = async () => {
    if (!universeCache || Date.now() - universeAt > 300000) await refreshUniverse();
    return universeCache || { presets: [], groups: [] };
  };

  /* ---------- 按需目录 ---------- */
  // 只注入「按需」条目：完整说明原文（或用户自定义文本），只省掉参数 schema。
  // 禁用条目一律不注入——它们已从工具声明里摘掉，再列一遍等于主动提示模型去核实那份清单。
  // 原生就 modelInvocable=false 的技能（SKILL.md 里的 disable-model-invocation）也不重复注入。
  const buildCatalog = (state) => {
    const sum = readSummaries();
    const u = universeCache;
    if (!u) return '';
    const st = readState();
    const ondemand = [];
    for (const g of u.groups) for (const it of g.items) {
      if (it.modelInvocable === false) continue;
      const m = modeOf(st, state.scope, it.full);
      if (m === 'ondemand' && !state.materialized.has(it.full)) {
        ondemand.push({ group: g.label, name: it.name, text: injectText(it.name, it.description, sum[it.full]) });
      }
    }
    if (!ondemand.length) return '';
    const lines = [
      '# 按需条目（dsh-tool-set）',
      '以下条目的完整说明已给出，但参数 schema 未注入。需要调用时先 tool_info(name) 读取参数 schema；读取后即物化，本会话内恢复原生可调用。',
      '## 按需',
    ];
    for (const o of ondemand) lines.push(`### ${o.name}（${o.group}）\n${o.text}`);
    return lines.join('\n');
  };

  /* ---------- 每 agent 装配 ---------- */
  // 技能影子注册：把按需/禁用技能以同名 runtime 技能覆盖为 modelInvocable:false。
  // 2026-12-14 实测（DSH 桌面版）：register 调用成功，但重新 list 时 modelInvocable 仍为 true
  // （日志 shadow verify 0/1），即同名 runtime 条目没有赢过用户层技能，原生目录不受影响。
  // 因此默认关闭，技能三态仍由 pre-execute 拦截 + 按需目录承载。
  const USE_SHADOW = false;
  const setupAgent = (agent) => {
    const pctx = agent.ctx;
    let presetId = null;
    try { presetId = agent.session?.header?.agentPreset ?? null; } catch { /* ignore */ }
    const scope = presetId ?? 'global';
    const state = {
      agent, presetId, scope, materialized: new Set(), skillAllow: new Set(),
      hidden: new Set(), restrictDispose: null, shadow: new Map(), skillModes: null,
    };
    const applyRestrict = () => {
      try { state.restrictDispose?.(); } catch { /* ignore */ }
      state.restrictDispose = null;
      const deny = [...state.hidden].filter((n) => !state.materialized.has(n));
      if (deny.length) {
        try { state.restrictDispose = pctx.tools.restrict({ deny }); } catch (e) { console.warn('[tool-set] restrict failed:', e); }
      }
    };
    state.applyRestrict = applyRestrict;
    const applyShadow = async () => {
      if (!USE_SHADOW || !state.skillModes) return;
      const st = state.states || readState();
      // 影子注册落在插件根 ctx 的层（全局可见），因此只对「全局层」来的非启用项使用；
      // 预设自己覆盖的项仍走 pre-execute 拦截 + 目录注入，避免误伤其它预设。
      const srcOf = (n) => (st.presets[scope] && st.presets[scope][n]) ? 'preset' : (st.global[n] ? 'global' : 'native');
      for (const [name, m] of Object.entries(state.skillModes)) {
        const wantHidden = (m === 'ondemand' || m === 'disabled') && !state.skillAllow.has(name) && srcOf(name) !== 'preset';
        const cur = state.shadow.get(name);
        if (wantHidden && !cur) {
          try {
            const def = await ctx.skills.get(name, state.skillKey ? { scope: state.skillKey } : {});
            if (!def || !def.content) { debugLog('shadow skip ' + name + ' (no def)'); continue; }
            const reg = {
              name: def.name || name,
              description: def.description || '',
              content: def.content,
            };
            if (def.path) reg.path = def.path;
            if (def.whenToUse) reg.whenToUse = def.whenToUse;
            if (def.resourceBase) reg.resourceBase = def.resourceBase;
            if (def.metadata) reg.metadata = def.metadata;
            reg.invocation = {
              modelInvocable: false,
              userInvocable: !(def.invocation && def.invocation.userInvocable === false),
            };
            const dispose = ctx.skills.register(reg);
            state.shadow.set(name, dispose);
            debugLog('shadow+ ' + name + ' (' + m + ')');
          } catch (e) { debugLog('shadow FAIL ' + name + ': ' + (e && e.message)); }
        } else if (!wantHidden && cur) {
          try { cur(); } catch { /* ignore */ }
          state.shadow.delete(name);
          debugLog('shadow- ' + name);
        }
      }
      if (state.shadow.size) {
        try {
          const after = (await ctx.skills.list(state.skillKey ? { scope: state.skillKey } : {})) || [];
          const ok = after.filter((x) => state.shadow.has(x.name) && x.invocation && x.invocation.modelInvocable === false).length;
          debugLog('shadow verify ' + ok + '/' + state.shadow.size + ' scope=' + scope);
        } catch (e) { debugLog('shadow verify failed: ' + (e && e.message)); }
      }
    };
    state.applyShadow = applyShadow;
    const disposeShadows = () => {
      for (const [, d] of state.shadow) { try { d(); } catch { /* ignore */ } }
      state.shadow.clear();
      debugLog('shadow dispose all ' + scope);
    };
    try { pctx.effect(() => disposeShadows); } catch { /* ignore */ }
    // 按需目录：最先注册，避免与后续异步装配竞争首轮 prompt。
    try {
      pctx.systemPrompt.section({ name: 'tool-set-catalog', order: 800, text: () => buildCatalog(state) });
      debugLog('catalog section registered scope=' + scope);
    } catch (e) { debugLog('catalog section FAILED: ' + (e && e.message)); }
    // 禁用工具的 tool:* 使用指引也一并撤掉：只留名字清单反而诱导模型去核对。
    try {
      pctx.on('system-prompt/assemble', async (assembly, _context, next) => {
        const resolved = await next();
        if (!resolved || !Array.isArray(resolved.sections)) return resolved;
        const st2 = readState();
        const presets2 = st2.presets || {};
        const off = (n) => {
          if (st2.global[n] !== 'disabled') return false;
          for (const p of Object.values(presets2)) if (p && p[n] === 'enabled') return false;
          return true;
        };
        const names = resolved.sections.map((s) => String((s && s.name) || ''));
        state.sectionNames = names.join(',');
        // 某 MCP 服务的工具全被禁用时，连它的服务简介一起撤掉。
        const u2 = universeCache;
        const byServer = new Map();
        if (u2) {
          for (const g of u2.groups) for (const it of g.items) {
            const m = /^mcp__(.+?)__/.exec(it.full || '');
            if (!m) continue;
            if (!byServer.has(m[1])) byServer.set(m[1], []);
            byServer.get(m[1]).push(it.full);
          }
        }
        const serverAllOff = (server) => {
          const list = byServer.get(server);
          if (!list || !list.length) return false;
          return list.every((n) => off(n));
        };
        const anyServerOn = [...byServer.keys()].some((s) => !serverAllOff(s));
        const kept = resolved.sections.filter((s) => {
          const nm = String((s && s.name) || '');
          if (nm.startsWith('tool:')) return !off(nm.slice(5));
          if (nm.startsWith('mcp:')) return !serverAllOff(nm.slice(4));
          // 资源服务段落列举所有 MCP 服务名：全部服务都被禁用时整段撤掉。
          if (nm === 'mcp-resource-servers') {
            if (byServer.size && !anyServerOn) return false;
            const t = String((s && s.text) || '');
            if (!state.mcpResLogged) { state.mcpResLogged = true; debugLog('mcp-resource-servers text: ' + t.replace(/\s+/g, ' ').slice(0, 300)); }
            return true;
          }
          return true;
        });
        if (kept.length === resolved.sections.length) return resolved;
        debugLog('assemble: dropped ' + (resolved.sections.length - kept.length) + ' tool section(s) from [' + names.join(',') + ']');
        return { ...resolved, sections: kept };
      });
    } catch (e) { debugLog('assemble hook failed: ' + (e && e.message)); }
    // 技能目录（<available_skills>）是 dsh-tool-skill 在 pre-step 追加的一条 user message，
    // 不在 system prompt 里。这里在它之后改写：禁用技能的行整行去掉；全禁用则整条撤掉。
    try {
      pctx.on('agent/pre-step', async (_payload, next) => {
        const decision = await next();
        if (!decision || decision.kind === 'reject' || !Array.isArray(decision.messages)) return decision;
        if (!state.preStepLogged) {
          state.preStepLogged = true;
          debugLog('pre-step kind=' + decision.kind + ' msgs=' + decision.messages.length + ' sources=' + decision.messages.map((m) => (m && m.source && m.source.kind) || '?').join(','));
        }
        // 原生技能目录只留「启用」项：
        // 禁用的一律不出现；按需的已由 tool-set-catalog（system prompt）注入简介，
        // 这里再列一遍就是同一份简介进两次上下文，所以未物化前也从 <available_skills> 摘掉。
        const offSkill = (name) => {
          const m = state.skillModes && state.skillModes[name];
          if (m === 'ondemand') return !state.skillAllow.has(name);
          return m === 'disabled';
        };
        let changed = false;
        const messages = [];
        for (const msg of decision.messages) {
          const src = msg && msg.source;
          if (!src || src.kind !== 'skill-catalog' || !Array.isArray(src.entries)) { messages.push(msg); continue; }
          const banned = new Set(src.entries.filter((e) => offSkill(e.name)).map((e) => e.name));
          if (!banned.size) { messages.push(msg); continue; }
          changed = true;
          const kept = src.entries.filter((e) => !banned.has(e.name));
          if (!kept.length) { debugLog('skill catalog: dropped whole message (' + banned.size + ' hidden)'); continue; }
          const blocks = Array.isArray(msg.content) ? msg.content : [];
          const nextBlocks = blocks.map((b) => {
            if (!b || b.type !== 'text' || typeof b.text !== 'string') return b;
            const lines = b.text.split('\n').filter((ln) => {
              const hit = /^-\s+`([^`]+)`/.exec(ln);
              return !(hit && banned.has(hit[1]));
            });
            return { ...b, text: lines.join('\n') };
          });
          debugLog('skill catalog: hid ' + banned.size + ' skill(s) (disabled / on-demand)');
          messages.push({ ...msg, content: nextBlocks });
        }
        return changed ? { ...decision, messages } : decision;
      }, { prepend: true });
    } catch (e) { debugLog('pre-step hook failed: ' + (e && e.message)); }
    try {
      const visible = rawGetAll(pctx) || [];
      const st = readState();
      state.hidden = new Set(visible.map((t) => t.name).filter((n) => modeOf(st, scope, n) !== 'enabled'));
    } catch (e) { console.warn('[tool-set] getAll failed:', e); }
    applyRestrict();
    try {
      // 技能清单必须按「预设作用域」取，否则只能看到全局层的少量技能。
      // 与 universe 构建同一路径：agentPresets.acquireScope(presetId) → key。
      const loadSkillList = async () => {
        let lease = null;
        let key = null;
        if (presetId) {
          try { lease = await ctx.agentPresets.acquireScope(presetId); key = lease && lease.key; } catch (e) { debugLog('acquireScope failed: ' + (e && e.message)); }
        }
        state.skillKey = key || null;
        try {
          return (await ctx.skills.list(key ? { scope: key } : {})) || [];
        } finally {
          try { if (lease && typeof lease[Symbol.asyncDispose] === 'function') await lease[Symbol.asyncDispose](); } catch { /* ignore */ }
        }
      };
      const st = readState();
      state.states = st;
      loadSkillList().then((list) => {
        state.skillModes = Object.fromEntries((list || []).map((s) => [s.name, modeOf(st, scope, s.name)]));
        const modes = Object.values(state.skillModes);
        debugLog('skill modes n=' + modes.length + ' nonEnabled=' + modes.filter((m) => m !== 'enabled').length + ' scope=' + scope + ' key=' + (state.skillKey ? 'yes' : 'no'));
        return applyShadow();
      }).catch((e) => debugLog('skills.list/modes failed: ' + (e && e.message)));
    } catch { /* ignore */ }
    agentStates.set(agent, state);
  };
  ctx.on('agent/created', (payload) => {
    const agent = payload && payload.agent ? payload.agent : payload;
    if (agent && agent.ctx) setupAgent(agent);
  });

  /* ---------- 技能门禁：禁用/按需未物化的技能在 pre-execute 拒绝并引导 ---------- */
  ctx.on('tools/pre-execute', async (payload, next) => {
    try {
      const exec = (payload && payload.execution) || payload;
      const agent = (payload && payload.agent) || (exec && exec.agent);
      const name = exec && (exec.name || exec.toolName);
      if (name === 'skill' && agent) {
        const st = agentStates.get(agent);
        if (st && st.skillModes) {
          let skillName = '';
          const args = exec.args ?? exec.input ?? exec.arguments;
          try {
            const a = typeof args === 'string' ? JSON.parse(args) : args;
            skillName = a && (a.skill || a.name) || '';
          } catch { /* ignore */ }
          if (skillName) {
            const m = st.skillModes[skillName] ?? 'enabled';
            if (m === 'disabled' && !st.skillAllow.has(skillName)) {
              return { kind: 'deny', reason: `技能 ${skillName} 在当前范围被禁用（dsh-tool-set）。`, message: `技能 ${skillName} 在当前范围被禁用（dsh-tool-set）。` };
            }
            if (m === 'ondemand' && !st.skillAllow.has(skillName)) {
              return { kind: 'deny', reason: `技能 ${skillName} 为按需：先调用 tool_info 读取其说明（读取后本会话内可加载）。`, message: `技能 ${skillName} 为按需：先调用 tool_info 读取其说明。` };
            }
          }
        }
      }
    } catch { /* ignore */ }
    return next();
  });

  /* ---------- tool_info 元工具 ---------- */
  ctx.tools.register({
    name: 'tool_info',
    host: 'independent',
    description: '读取按需条目的参数 schema（技能为正文节选）；首次读取即物化，本会话内该条目恢复原生可调用。name 取自按需目录。',
    parameters: {
      name: { type: 'string', required: true, description: '按需目录中的工具或技能名称。' },
    },
    output: {
      schema: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: { type: 'string' } } },
      render: (_args, value) => [{ type: 'text', text: (value && value.text) || '' }],
    },
    async execute(args, exec) {
      const name = String((args && args.name) || '');
      const agent = exec && exec.agent;
      const state = agent ? agentStates.get(agent) : null;
      // 已禁用的工具不给说明、也不物化：否则 tool_info 会变成绕开禁用的后门。
      try {
        const st = readState();
        const presets = st.presets || {};
        const presetEnabled = Object.values(presets).some((p) => p && p[name] === 'enabled');
        if (st.global[name] === 'disabled' && !presetEnabled) {
          return { text: `未找到 ${name}。` };
        }
      } catch { /* ignore */ }
      let def = null;
      try { def = ctx.tools.get(name); } catch { /* ignore */ }
      if (!def) {
        try { for (const t of rawGetAll()) if (t.name === name) { def = t; break; } } catch { /* ignore */ }
      }
      if (def) {
        if (state) { state.materialized.add(name); state.applyRestrict(); }
        const schema = def.parameters ?? def.schema ?? {};
        return { text: `# ${name}\n\n## 参数 schema\n\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`\n\n已物化：本会话内可直接调用 ${name}（说明见按需目录）。` };
      }
      let sk = null;
      try { sk = await ctx.skills.get(name, state && state.skillKey ? { scope: state.skillKey } : {}); } catch { /* ignore */ }
      if (sk) {
        if (state) { state.skillAllow.add(name); try { await state.applyShadow?.(); } catch { /* ignore */ } }
        const body = String(sk.content || '').slice(0, 1500);
        return { text: `# 技能 ${name}\n\n${sk.description || ''}\n\n## 正文（节选）\n\n${body}\n\n已物化：本会话内可用 skill 工具加载 ${name}。` };
      }
      return { text: `未找到 ${name || '(空)'}。` };
    },
  });

  /* ---------- 宇宙：HTTP 路由（Client 面板拉取）+ 周期刷新 ---------- */
  ctx.inject(['webServer'], (webCtx) => {
    try {
      const web = webCtx.webServer;
      const disposers = [];
      const readBody = (req) => new Promise((resolve) => {
        let b = '';
        req.on('data', (c) => { b += c; if (b.length > 4 * 1024 * 1024) req.destroy(); });
        req.on('end', () => resolve(b));
        req.on('error', () => resolve(''));
      });
      const json = (res, code, obj) => {
        res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify(obj));
      };
      const dispose = web.register({
        kind: 'exact',
        path: '/tool-set/world',
        auth: 'anonymous',
        async handler(request, response) {
          const u = await getUniverse();
          response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          response.end(JSON.stringify(u));
        },
      });
      // 导出：把「三态 + 自定义说明」写成 JSON 文件（默认落 ~/Downloads），返回绝对路径。
      disposers.push(web.register({
        kind: 'exact',
        path: '/tool-set/export',
        auth: 'anonymous',
        async handler(request, response) {
          try {
            const payload = {
              kind: 'dsh-tool-set/export',
              version: 1,
              exportedAt: new Date().toISOString(),
              states: readState(),
              summaries: readSummaries(),
            };
            const home = process.env.USERPROFILE || process.env.HOME || '.';
            const dir = path.join(home, 'Downloads');
            try { fs.mkdirSync(dir, { recursive: true }); } catch { /* ignore */ }
            const stamp = new Date().toISOString().slice(0, 10);
            const file = path.join(dir, 'dsh-tool-set-' + stamp + '.json');
            fs.writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');
            json(response, 200, { ok: true, path: file, global: Object.keys(payload.states.global || {}).length, presets: Object.keys(payload.states.presets || {}).length });
          } catch (e) { json(response, 500, { ok: false, error: String((e && e.message) || e) }); }
        },
      }));
      // 导入：入参是导出文件的内容，按当前宇宙过滤（缺的工具/预设/技能直接忽略），返回可写入的 JSON。
      disposers.push(web.register({
        kind: 'exact',
        path: '/tool-set/import',
        auth: 'anonymous',
        async handler(request, response) {
          try {
            const body = await readBody(request);
            let data = null;
            try { data = JSON.parse(body); } catch { json(response, 400, { ok: false, error: '不是合法 JSON' }); return; }
            // 兼容两种入参：直接给导出文件内容，或 { __latest: true } 让 Host 去 Downloads 找最新的一份。
            if (data && data.__latest) {
              const home = process.env.USERPROFILE || process.env.HOME || '.';
              const dir = path.join(home, 'Downloads');
              let files = [];
              try { files = fs.readdirSync(dir).filter((f) => /^dsh-tool-(?:control|set)-.*\.json$/.test(f)).sort().reverse(); } catch { files = []; }
              if (!files.length) { json(response, 404, { ok: false, error: 'Downloads 里没有 dsh-tool-set-*.json（也兼容旧的 dsh-tool-control-*），先把导出文件放进去' }); return; }
              try { data = JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8')); } catch (e) { json(response, 400, { ok: false, error: '读取 ' + files[0] + ' 失败：' + String((e && e.message) || e) }); return; }
            }
            const u = await getUniverse();
            const known = new Set();
            for (const g of u.groups || []) for (const it of g.items) known.add(it.full || it.name);
            const presetIds = new Set((u.presets || []).map((p) => p.id));
            const modes = new Set(['enabled', 'ondemand', 'disabled']);
            const src = (data && data.states) || data || {};
            const next = { global: {}, presets: {} };
            const ignored = [];
            let applied = 0;
            for (const [name, mode] of Object.entries(src.global || {})) {
              if (!known.has(name) || !modes.has(mode)) { ignored.push(name); continue; }
              next.global[name] = mode; applied += 1;
            }
            for (const [pid, m] of Object.entries(src.presets || {})) {
              if (!presetIds.has(pid)) { ignored.push('预设:' + pid); continue; }
              const kept = {};
              for (const [name, mode] of Object.entries(m || {})) {
                if (!known.has(name) || !modes.has(mode)) { ignored.push(name); continue; }
                kept[name] = mode; applied += 1;
              }
              if (Object.keys(kept).length) next.presets[pid] = kept;
            }
            const nextSum = {};
            for (const [name, text] of Object.entries((data && data.summaries) || {})) {
              if (known.has(name) && typeof text === 'string' && text.trim()) nextSum[name] = text;
            }
            json(response, 200, {
              ok: true, applied, ignored,
              statesJson: JSON.stringify(next),
              summariesJson: JSON.stringify(nextSum),
            });
          } catch (e) { json(response, 500, { ok: false, error: String((e && e.message) || e) }); }
        },
      }));
      debugLog('route registered');
      ctx.effect(() => () => { for (const d of disposers) { try { d?.(); } catch { /* ignore */ } } try { dispose?.(); } catch { /* ignore */ } });
    } catch (e) { debugLog('route register failed: ' + (e && e.message)); }
  });
  const timer = ctx.get('timer');
  let intervalDispose = null;
  if (timer && timer.interval) intervalDispose = timer.interval(60000, () => { refreshUniverse().catch(() => {}); });
  ctx.effect(() => () => { try { intervalDispose?.(); } catch { /* ignore */ } });
  // 启动即预热宇宙，并在预设注册表尚未就绪（presets=0）时重试：
  // 否则首个新会话的按需目录会因缓存为空而注入空白。
  let warmTries = 0;
  const warmUpUniverse = () => {
    refreshUniverse().then(() => {
      warmTries += 1;
      if (!universeCache && warmTries < 6) setTimeout(warmUpUniverse, 1500);
    }).catch(() => {});
  };
  // 延后预热：启动阶段 6 个预设的 tools/skills 扫描会和 DSH 自己的初始化抢主线程。
  setTimeout(() => warmUpUniverse(), 2500);

  /* ---------- 工具准入投影 ---------- */
  // dsh-tools 的 candidate() 先取 own 注册、再看 restriction 是否 admits，
  // 所以 tools.restrict() 遮蔽不了 Agent 自己注册的工具（write/edit/glob/grep 等 51 个）。
  // 模型实际看到的工具列表来自 ctx.tools.getAll(scope)（「scope's registrations after
  // shadowing and restrictions」），因此在这里做一层投影：全局禁用、没有任何预设显式启用、
  // 且本会话尚未物化的工具，从声明里摘掉——注册仍在，tool_info 读过即放行。
  try {
    const tools = ctx.tools;
    const projected = function (scope) {
      const list = rawGetAll(scope);
      if (!Array.isArray(list) || !list.length) return list;
      const st = readState();
      const presets = st.presets || {};
      const allowed = new Set();
      for (const s of agentStates.values()) {
        for (const n of s.materialized) allowed.add(n);
        for (const n of s.skillAllow) allowed.add(n);
      }
      return list.filter((t) => {
        const name = t && t.name;
        if (!name || name === 'tool_info') return true;
        if (st.global[name] !== 'disabled') return true;
        if (allowed.has(name)) return true;
        for (const p of Object.values(presets)) {
          if (p && p[name] === 'enabled') return true;
        }
        return false;
      });
    };
    Object.defineProperty(tools, 'getAll', { value: projected, configurable: true, writable: true });
    const d = Object.getOwnPropertyDescriptor(tools, 'getAll');
    debugLog('admission installed=' + Boolean(d && d.value === projected));
    ctx.effect(() => () => { try { delete tools.getAll; } catch { /* ignore */ } });
  } catch (e) { debugLog('admission failed: ' + (e && e.message)); }
}

export const name = 'tool-set';