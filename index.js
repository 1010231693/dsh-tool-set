// dsh-tool-control Host：三态引擎（启用/按需/禁用）+ tool_info 物化 + 按需目录 + 设置面板数据源。
// 生效范围模型见 docs/adr/0002-two-level-effective-scope.md；物化机制见 docs/adr/0001-on-demand-materialization.md。
import z from '@deepseek-ai/schemastery';
import fs from 'node:fs';
const debugLog = (m) => { try { fs.appendFileSync('D:\\Work\\Agent\\My-Project\\dsh-tool-control\\debug.log', m + '\n'); } catch { /* ignore */ } };

const BUILTIN_PRESETS = ['standard', 'chat', 'ptc', 'minimal', 'cordis'];

export const Config = z.object({
  // 稀疏状态：{ global: {tool: mode}, presets: {presetId: {tool: mode}} }，mode ∈ enabled|ondemand|disabled
  // volatile：设置表单只投影 volatile 字段；volatile 改动就地生效不重启插件。
  statesJson: z.string().default('{"global":{},"presets":{}}').volatile(),
  // 短说明覆盖：{ toolName: summary }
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
function defaultSummary(name, desc) {
  const first = String(desc || '').split(/[\n。]/)[0].trim();
  if (!first) return name + '：按需读取完整说明后调用';
  return first.length > 28 ? first.slice(0, 28) + '…' : first;
}

export function apply(ctx, config) {
  const readState = () => {
    const st = parseJson(cfgGet(config.statesJson), { global: {}, presets: {} });
    return { global: st.global || {}, presets: st.presets || {} };
  };
  const readSummaries = () => parseJson(cfgGet(config.summariesJson), {});
  const modeOf = (st, scope, tool) => (st.presets[scope] || {})[tool] ?? st.global[tool] ?? 'enabled';
  const agentStates = new Map();
  let universeCache = null;

  /* ---------- 工具宇宙 ---------- */
  const buildUniverse = async () => {
    // 宿主作用域的工具（MCP 工具注册在宿主层）
    let hostTools = [];
    try { hostTools = ctx.tools.getAll(); } catch { hostTools = []; }
    let presets = [];
    try { presets = await ctx.agentPresets.list(); } catch { presets = []; }
    presets = presets
      .map((p) => ({ id: p.id, name: p.name || p.id, order: p.order || 0, builtin: BUILTIN_PRESETS.includes(p.id) }))
      .sort((a, b) => ((a.builtin ? 0 : 1) - (b.builtin ? 0 : 1)) || (a.order - b.order) || a.id.localeCompare(b.id));
    // 逐预设挂载，收集该预设可见的工具与技能（预设挂载的工具只出现在预设作用域）
    const perPreset = {};
    const toolDesc = new Map(); // name -> description（并集）
    const skillDesc = new Map(); // name -> {description, src}（并集）
    for (const t of hostTools) if (t && t.name && t.name !== 'tool_info') toolDesc.set(t.name, t.description || '');
    for (const p of presets) {
      let lease = null;
      try {
        lease = await ctx.agentPresets.acquireScope(p.id);
        const key = lease && lease.key;
        if (!key) { perPreset[p.id] = null; debugLog('scope ' + p.id + ' no key'); continue; }
        const tools = ctx.tools.getAll(key) || [];
        for (const t of tools) if (t && t.name && t.name !== 'tool_info') toolDesc.set(t.name, t.description || toolDesc.get(t.name) || '');
        let skills = [];
        try { skills = (await ctx.skills.list({ scope: key })) || []; } catch { skills = []; }
        for (const s of skills) skillDesc.set(s.name, { description: s.description || s.whenToUse || '', src: s.source || '' });
        perPreset[p.id] = { tools: new Set(tools.map((t) => t.name)), skills: new Set(skills.map((s) => s.name)) };
        debugLog('scope ' + p.id + ' tools=' + tools.length + ' skills=' + skills.length);
      } catch (e) { perPreset[p.id] = null; debugLog('scope FAIL ' + p.id + ' ' + (e && e.message)); }
      finally { try { if (lease && typeof lease[Symbol.asyncDispose] === 'function') await lease[Symbol.asyncDispose](); } catch { /* ignore */ } }
    }
    const mcp = new Map();
    const sys = [];
    for (const [name, description] of toolDesc) {
      if (name.startsWith('mcp__')) {
        const parts = name.split('__');
        const server = parts[1] || 'mcp';
        if (!mcp.has(server)) mcp.set(server, []);
        mcp.get(server).push({ full: name, name: name.slice(parts[0].length + 1 + parts[1].length + 2), description });
      } else {
        sys.push({ full: name, name, description });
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
      items: [...skillDesc.entries()].map(([name, info]) => ({
        full: name, name, description: info.description, src: info.src,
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
    if (!universeCache || Date.now() - universeAt > 30000) await refreshUniverse();
    return universeCache || { presets: [], groups: [] };
  };

  /* ---------- 按需目录 ---------- */
  const buildCatalog = (state) => {
    const sum = readSummaries();
    const u = universeCache;
    if (!u) return '';
    const st = readState();
    const ondemand = [];
    const disabled = [];
    for (const g of u.groups) for (const it of g.items) {
      const m = modeOf(st, state.scope, it.full);
      if (m === 'ondemand' && !state.materialized.has(it.full)) ondemand.push(`[${g.label}] ${it.name} — ${sum[it.full] || it.summary}`);
      else if (m === 'disabled') disabled.push(it.name);
    }
    if (!ondemand.length && !disabled.length) return '';
    const lines = [
      '# 按需工具目录（dsh-tool-control）',
      '以下工具未注入完整说明与参数 schema。需要时先调用 tool_info(name) 读取完整说明；读取后即物化，本会话内恢复原生可调用。',
    ];
    if (ondemand.length) lines.push('## 按需', ...ondemand);
    if (disabled.length) lines.push('## 禁用（直接调用会报错）', disabled.join('、'));
    return lines.join('\n');
  };

  /* ---------- 每 agent 装配 ---------- */
  const setupAgent = (agent) => {
    const pctx = agent.ctx;
    let presetId = null;
    try { presetId = agent.session?.header?.agentPreset ?? null; } catch { /* ignore */ }
    const scope = presetId ?? 'global';
    const state = { agent, presetId, scope, materialized: new Set(), skillAllow: new Set(), hidden: new Set(), restrictDispose: null };
    const applyRestrict = () => {
      try { state.restrictDispose?.(); } catch { /* ignore */ }
      state.restrictDispose = null;
      const deny = [...state.hidden].filter((n) => !state.materialized.has(n));
      if (deny.length) {
        try { state.restrictDispose = pctx.tools.restrict({ deny }); } catch (e) { console.warn('[tool-control] restrict failed:', e); }
      }
    };
    state.applyRestrict = applyRestrict;
    try {
      const visible = pctx.tools.getAll(pctx) || [];
      const st = readState();
      state.hidden = new Set(visible.map((t) => t.name).filter((n) => modeOf(st, scope, n) !== 'enabled'));
    } catch (e) { console.warn('[tool-control] getAll failed:', e); }
    applyRestrict();
    try {
      const st = readState();
      ctx.skills.list({ scope: pctx }).then((list) => {
        state.skillModes = Object.fromEntries((list || []).map((s) => [s.name, modeOf(st, scope, s.name)]));
      }).catch(() => {});
    } catch { /* ignore */ }
    try {
      pctx.systemPrompt.section({ name: 'tool-control-catalog', order: 800, text: () => buildCatalog(state) });
    } catch (e) { console.warn('[tool-control] section failed:', e); }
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
              return { kind: 'deny', reason: `技能 ${skillName} 在当前范围被禁用（dsh-tool-control）。`, message: `技能 ${skillName} 在当前范围被禁用（dsh-tool-control）。` };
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
    description: '读取按需工具或技能的完整说明与参数 schema；首次读取即物化，本会话内该工具恢复原生可调用。name 取自按需目录。',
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
      let def = null;
      try { def = ctx.tools.get(name); } catch { /* ignore */ }
      if (!def) {
        try { for (const t of ctx.tools.getAll()) if (t.name === name) { def = t; break; } } catch { /* ignore */ }
      }
      if (def) {
        if (state) { state.materialized.add(name); state.applyRestrict(); }
        const schema = def.parameters ?? def.schema ?? {};
        return { text: `# ${name}\n\n${def.description || ''}\n\n## 参数 schema\n\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`\n\n已物化：本会话内可直接调用 ${name}。` };
      }
      let sk = null;
      try { sk = await ctx.skills.get(name, {}); } catch { /* ignore */ }
      if (sk) {
        if (state) state.skillAllow.add(name);
        const body = String(sk.content || '').slice(0, 1500);
        return { text: `# 技能 ${name}\n\n${sk.description || ''}\n\n## 正文（节选）\n\n${body}\n\n已物化：本会话内可用 skill 工具加载 ${name}。` };
      }
      return { text: `未找到 ${name || '(空)'}。它可能不在当前范围的宇宙中；可用名称见按需目录。` };
    },
  });

  /* ---------- 宇宙：HTTP 路由（Client 面板拉取）+ 周期刷新 ---------- */
  ctx.inject(['webServer'], (webCtx) => {
    try {
      const web = webCtx.webServer;
      const dispose = web.register({
        kind: 'exact',
        path: '/tool-control/world',
        auth: 'anonymous',
        async handler(request, response) {
          const u = await getUniverse();
          response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          response.end(JSON.stringify(u));
        },
      });
      debugLog('route registered');
      ctx.effect(() => () => { try { dispose?.(); } catch { /* ignore */ } });
    } catch (e) { debugLog('route register failed: ' + (e && e.message)); }
  });
  const timer = ctx.get('timer');
  let intervalDispose = null;
  if (timer && timer.interval) intervalDispose = timer.interval(60000, () => { refreshUniverse().catch(() => {}); });
  ctx.effect(() => () => { try { intervalDispose?.(); } catch { /* ignore */ } });
}

export const name = 'tool-control';