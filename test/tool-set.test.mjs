// 回归测试：三态只作用在「声明面」+ tool_search 检索 / tool_call 转发调用 + 面板只列真实注册的工具。
//
// 采用「启用 / 按需 / 禁用」三态模型：
//   · 启用：工具定义随请求下发（完整 description + schema），技能留在 <available_skills>；
//   · 按需：不进声明与技能目录；模型用 tool_search（完整说明，不截断）→ tool_call（ctx.tools.execute 转发）访问；
//   · 禁用：不进声明、检索不到、pre-execute 拒绝。
//
// 运行：npm test（node --test）。测试加载真实的 index.js，只把 DSH 的 ctx 替换成最小模拟。
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-tool-set-test-'));
process.env.DSH_TOOL_SET_LOG = path.join(TMP, 'debug.log');
after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ignore */ } });
const mod = await import(pathToFileURL(path.resolve('index.js')).href);

const W = 'mcp__wincu__windows_computer_use_';
const ENTRY = W + 'tools';
const HEALTH = W + 'health';
const WINDOWS = W + 'list_windows';
const SHOT = W + 'screenshot';
const LAUNCH = W + 'launch_app';
const tool = (name, desc) => ({ name, description: desc || ('description of ' + name), parameters: { type: 'object', properties: { arg: { type: 'string' } } } });
const STATES = {
  global: {},
  presets: { 'lite-standard': { [WINDOWS]: 'disabled', [SHOT]: 'disabled', [LAUNCH]: 'ondemand', [ENTRY]: 'enabled', alpha: 'enabled', beta: 'ondemand', gamma: 'disabled' } },
};
const SKILLS = [
  { name: 'alpha', description: 'alpha skill desc', content: 'ALPHA BODY' },
  { name: 'beta', description: 'beta skill desc', content: 'BETA BODY' },
  { name: 'gamma', description: 'gamma skill desc', content: 'GAMMA BODY' },
];
const META = ['tool_search', 'tool_call'];

function mount({ states = STATES, summaries = {}, hostTools, agentTools, agentPrivateTools, byScope = {}, skills = SKILLS, defaultId = 'lite-standard' } = {}) {
  const handlers = new Map();
  const routes = new Map();
  const injects = [];
  const defs = new Map();
  const executes = [];
  const st = {
    hostTools: hostTools || [tool(ENTRY), tool(HEALTH)],
    agentTools: [...(agentTools || [tool(ENTRY), tool(HEALTH), tool(WINDOWS), tool(SHOT), tool(LAUNCH), tool('bash')]), ...(agentPrivateTools || [])],
    liveAgents: [],
    byScope,
    skills,
    nextResult: { isError: false, value: null, content: [{ type: 'text', text: 'FORWARDED-OK' }] },
  };
  const withMeta = (list) => [...list, ...META.map((n) => defs.get(n)).filter(Boolean)];
  const ctx = {
    tools: {
      getAll: (scope) => withMeta(scope && scope.session ? st.agentTools : (scope ? (st.byScope[scope] ?? st.hostTools) : st.hostTools)),
      get: (name) => [...st.hostTools, ...st.agentTools].find((t) => t.name === name),
      execute: async (input) => { executes.push(input); return { results: [{ callId: input.calls[0].id, result: st.nextResult }], additionalContexts: [], concluded: false }; },
      register: (def) => { defs.set(def.name, def); return () => {}; },
      restrict: () => () => {},
    },
    on: (ev, fn) => { if (!handlers.has(ev)) handlers.set(ev, []); handlers.get(ev).push(fn); },
    effect: () => {},
    inject: (deps, cb) => injects.push(cb),
    get: (name) => (name === 'agents' ? { list: () => st.liveAgents } : null),
    skills: {
      list: async () => st.skills,
      get: async (name) => st.skills.find((s) => s.name === name) || null,
    },
    agentPresets: {
      defaultId,
      list: async () => [{ id: 'lite-standard', name: 'lite-standard' }, { id: 'standard', name: 'standard' }],
      acquireScope: async (id) => ({ key: id, [Symbol.asyncDispose]: async () => {} }),
    },
  };
  mod.apply(ctx, { statesJson: JSON.stringify(states), summariesJson: JSON.stringify(summaries) });
  const listeners = (ev) => handlers.get(ev) || [];
  const last = (ev) => { const fns = listeners(ev); assert.equal(fns.length, 1, 'expected exactly one ' + ev + ' listener'); return fns[0]; };
  const agent = (preset = 'lite-standard') => {
    const own = new Map();
    const pctx = { systemPrompt: { section: () => () => {} }, on: (ev, fn) => own.set(ev, fn), tools: {} };
    const a = { ctx: pctx, own, id: 'agent-' + preset, session: { id: 'session-1', events: [{ type: 'agent-preset/selected', data: { agentPreset: preset } }] } };
    last('agent/created')({ agent: a });
    return a;
  };
  const call = (name, args, a) => ({ name, arguments: args, agent: a, callId: 'c1', signal: new AbortController().signal });
  const pre = (exec) => last('tools/pre-execute')(exec, () => Promise.resolve({ kind: 'allow' }));
  const assemble = (sections, a) => a.own.get('system-prompt/assemble')({}, a, () => Promise.resolve({ sections }));
  const step = (a, decision) => a.own.get('agent/pre-step')({}, () => Promise.resolve(decision));
  const run = async (name, args, a) => {
    const d = defs.get(name); assert.ok(d, 'registered: ' + name);
    const res = await d.execute(args, { agent: a, callId: 'c1', signal: new AbortController().signal });
    return { ...res, text: (Array.isArray(res.content) ? res.content : []).map((b) => (b && b.type === 'text' ? b.text : '[' + ((b && b.type) || 'block') + ']')).join('\n') };
  };
  const universe = async () => {
    for (const cb of injects) cb({ webServer: { register: (r) => { routes.set(r.path, r.handler); return () => {}; } }, effect: () => {} });
    let body = '';
    await routes.get('/tool-set/world')({}, { writeHead: () => {}, end: (b) => { body = b; } });
    return JSON.parse(body);
  };
  return { ctx, st, defs, executes, agent, call, pre, assemble, step, run, universe, listeners, last };
}

test('注册的元工具：tool_search / tool_call 常驻（不受三态控制），不进宇宙分组', async () => {
  const m = mount();
  assert.ok(m.defs.has('tool_search') && m.defs.has('tool_call'));
  // output.schema 必须落在 DSH 支持的 JSON Schema 子集内（不支持 type:'json'，否则 register 会抛错导致插件加载失败）
  for (const n of META) {
    const sch = JSON.stringify(m.defs.get(n).output.schema);
    assert.ok(!/'type':"json"|"type":"json"/.test(sch), n + ' output schema 不得含 type:json');
    assert.ok(typeof m.defs.get(n).output.render === 'function');
    // 模型看到的 parameters 必须是合法 JSON Schema（不是扁平属性表），否则弱模型容易丢必填参数。
    const p = m.defs.get(n).parameters;
    assert.equal(p && p.type, 'object', n + ' parameters.type = object');
    assert.ok(p && p.properties && typeof p.properties === 'object', n + ' parameters.properties 存在');
  }
  assert.deepEqual(m.defs.get('tool_call').parameters.required, ['id', 'kind'], 'tool_call 必填 id / kind');
  const u = await m.universe();
  const all = u.groups.flatMap((g) => g.items.map((it) => it.full));
  assert.ok(!all.includes('tool_search') && !all.includes('tool_call'), '元工具不出现在面板分组');
  assert.equal(u.defaultPreset, 'lite-standard', 'world 携带当前默认预设，供面板默认选中');
  const m2 = mount({ defaultId: null });
  const u2 = await m2.universe();
  assert.equal(u2.defaultPreset, null, '未配置默认预设时为 null');
});

test('准入投影：只有「启用」进声明；按需/禁用都摘掉；其它 scope 原样；启用保留完整说明与 schema', () => {
  const m = mount();
  const a = m.agent();
  const names = m.ctx.tools.getAll(a).map((t) => t.name).sort();
  assert.deepEqual(names, [HEALTH, ENTRY, 'bash', 'tool_call', 'tool_search'].sort());
  const health = m.ctx.tools.getAll(a).find((t) => t.name === HEALTH);
  assert.equal(health.description, 'description of ' + HEALTH, '启用的工具保留完整 description');
  assert.deepEqual(health.parameters, { type: 'object', properties: { arg: { type: 'string' } } }, '启用的工具保留 schema');
  // 非 agent 作用域（宿主 / 预设 key）不被过滤
  assert.equal(m.ctx.tools.getAll().length, m.st.hostTools.length + META.length);
  assert.equal(m.ctx.tools.getAll('lite-standard').length, m.st.hostTools.length + META.length);
  // 切换预设后按新范围解析：standard 未配置 → 全部启用
  const a2 = m.agent('standard');
  const n2 = m.ctx.tools.getAll(a2).map((t) => t.name);
  assert.ok(n2.includes(WINDOWS), 'standard 预设未配置 → 全部启用');
  assert.ok(!n2.includes('tool_search') && !n2.includes('tool_call'), '该范围没有按需能力 → 元工具不进声明（零额外上下文）');
});

test('Agent 私有作用域工具（如官方电脑操作）并入宇宙，并按观察到的预设生效、可三态控制', async () => {
  const agentOnlyTool = tool('cua_run_code', 'Run a TypeScript program to observe and operate desktop applications.');
  const states = { global: {}, presets: { 'lite-standard': { cua_run_code: 'ondemand' } } };
  const m = mount({ states, agentPrivateTools: [agentOnlyTool] });
  const a = m.agent('lite-standard');
  m.st.liveAgents = [a];
  const u = await m.universe();
  const sys = u.groups.find((g) => g.id === 'sys');
  const item = sys.items.find((it) => it.full === 'cua_run_code');
  assert.ok(item, 'Agent 私有作用域里的工具应出现在面板宇宙中（无需硬编码名字）');
  assert.equal(item.visibility['lite-standard'], true, '对观察到它的预设可见');
  assert.equal(item.visibility['standard'], false, '未观察到该工具的预设不虚构可见性');
  // 按需状态在声明面生效：不进入该 Agent 的 getAll，但 tool_search 能检索到
  assert.ok(!m.ctx.tools.getAll(a).some((t) => t.name === 'cua_run_code'), '按需 → 从声明摘除');
  const r = await m.run('tool_search', { query: 'observe desktop' }, a);
  assert.match(r.text, /cua_run_code/, '按需的 Agent 私有工具可被 tool_search 检索');
  // 缺 id 时给出可自纠的明确提示，而不是含混的“未找到 (空)”
  const bad = await m.run('tool_call', { kind: 'tool', args: { code: '1' } }, a);
  assert.match(bad.text, /缺少必填参数 id/, '缺少 id 时提示正确调用格式');
  // 没有任何活跃 Agent / 未启用相关插件时不报错、不产生条目
  const m2 = mount();
  const u2 = await m2.universe();
  assert.ok(!u2.groups.some((g) => g.items.some((it) => it.full === 'cua_run_code')));
});

test('tool_search：只检索按需项，列表带完整说明（不截断）/自定义说明优先，id 查详情含 schema', async () => {
  const m = mount();
  const a = m.agent();
  const r1 = await m.run('tool_search', {}, a);
  assert.match(r1.text, /- \[tool\] mcp__wincu__windows_computer_use_launch_app: description of mcp__wincu__windows_computer_use_launch_app/, '完整说明（不截断）');
  assert.ok(!r1.text.includes('list_windows') && !r1.text.includes(HEALTH), '启用/禁用项不出现在检索结果');
  assert.match(r1.text, /- \[skill\] beta: beta skill desc/, '按需技能也列出');
  assert.ok(!r1.text.includes('alpha') && !r1.text.includes('gamma'));
  // 关键词过滤
  const r2 = await m.run('tool_search', { query: 'launch' }, a);
  assert.match(r2.text, /launch_app/);
  assert.doesNotMatch(r2.text, /\[skill\]/);
  const r3 = await m.run('tool_search', { query: 'zzz-nomatch' }, a);
  assert.doesNotMatch(r3.text, /launch_app/);
  assert.match(r3.text, /zzz-nomatch/);
  // kind 过滤
  const r4 = await m.run('tool_search', { kind: 'skill' }, a);
  assert.match(r4.text, /\[skill\] beta/);
  assert.doesNotMatch(r4.text, /launch_app/);
  // id 详情（工具）：完整说明 + 参数 schema
  const r5 = await m.run('tool_search', { id: LAUNCH }, a);
  assert.match(r5.text, /description of mcp__wincu__windows_computer_use_launch_app/);
  assert.match(r5.text, /"arg"/);
  // id 详情（技能）
  const r6 = await m.run('tool_search', { id: 'beta' }, a);
  assert.match(r6.text, /beta skill desc/);
  // 启用/禁用/不存在的 id：不泄露说明
  for (const id of [HEALTH, SHOT, 'nope']) {
    const r = await m.run('tool_search', { id }, a);
    assert.ok(!r.text.includes('description of'), '不泄露说明：' + id);
    assert.ok(r.text.includes(id));
  }
  // 自定义说明优先（列表与详情）
  const m2 = mount({ summaries: { [LAUNCH]: '自定义短说明', beta: '自定义技能说明' } });
  const r7 = await m2.run('tool_search', {}, m2.agent());
  assert.match(r7.text, /launch_app: 自定义短说明/);
  assert.match(r7.text, /\[skill\] beta: 自定义技能说明/);
  const r8 = await m2.run('tool_search', { id: LAUNCH }, m2.agent());
  assert.match(r8.text, /自定义短说明/);
});

test('tool_call：经 ctx.tools.execute 转发（不带 toolStep）；禁用/未知/参数非法被挡；技能返回正文并去重', async () => {
  const m = mount();
  const a = m.agent();
  const r1 = await m.run('tool_call', { id: LAUNCH, kind: 'tool', args: { arg: 'v' } }, a);
  assert.equal(r1.text, 'FORWARDED-OK');
  assert.equal(m.executes.length, 1);
  const inp = m.executes[0];
  assert.equal(inp.calls[0].name, LAUNCH);
  assert.equal(inp.calls[0].type, 'tool-call');
  assert.equal(inp.calls[0].arguments, '{"arg":"v"}');
  assert.equal(inp.agent, a);
  assert.equal(inp.toolStep, undefined, '不带 toolStep：声明集之外的按需工具仍可达');
  // 禁用工具：拒绝且不触发执行
  const r2 = await m.run('tool_call', { id: SHOT, kind: 'tool' }, a);
  assert.equal(m.executes.length, 1, '禁用工具不转发');
  assert.ok(r2.text.includes(SHOT) && !/FORWARDED/.test(r2.text));
  // 未知工具
  const r3 = await m.run('tool_call', { id: 'no_such_tool', kind: 'tool' }, a);
  assert.equal(m.executes.length, 1);
  assert.ok(r3.text.includes('no_such_tool'));
  // args 非对象：不转发
  const r4 = await m.run('tool_call', { id: LAUNCH, kind: 'tool', args: ['x'] }, a);
  assert.equal(m.executes.length, 1, '参数非法不转发');
  assert.ok(r4.text.length > 0);
  // 目标返回错误：透出错误文本
  m.st.nextResult = { isError: true, value: null, content: [{ type: 'text', text: 'BOOM' }] };
  const r5 = await m.run('tool_call', { id: LAUNCH, kind: 'tool' }, a);
  assert.match(r5.text, /BOOM/);
  // 非文本块原样透传（图片结果不丢）
  m.st.nextResult = { isError: false, value: null, content: [{ type: 'text', text: 'shot' }, { type: 'image', data: 'AAAA', mimeType: 'image/png' }] };
  const r6 = await m.run('tool_call', { id: LAUNCH, kind: 'tool' }, a);
  assert.equal(r6.content.length, 2);
  assert.deepEqual(r6.content[1], { type: 'image', data: 'AAAA', mimeType: 'image/png' });
  // 技能：返回正文；第二次去重；force 重新返回
  const s1 = await m.run('tool_call', { id: 'beta', kind: 'skill' }, a);
  assert.match(s1.text, /BETA BODY/);
  const s2 = await m.run('tool_call', { id: 'beta', kind: 'skill' }, a);
  assert.doesNotMatch(s2.text, /BETA BODY/);
  assert.match(s2.text, /beta/);
  const s3 = await m.run('tool_call', { id: 'beta', kind: 'skill', force: true }, a);
  assert.match(s3.text, /BETA BODY/);
  // 禁用技能
  const s4 = await m.run('tool_call', { id: 'gamma', kind: 'skill' }, a);
  assert.doesNotMatch(s4.text, /GAMMA BODY/);
  // 非法 kind
  const b = await m.run('tool_call', { id: 'beta', kind: 'nope' }, a);
  assert.ok(b.text.length > 0);
});

test('pre-execute：禁用工具与禁用技能被拒；启用/按需/元工具放行', async () => {
  const m = mount();
  const a = m.agent();
  const deny1 = await m.pre(m.call(SHOT, {}, a));
  assert.equal(deny1.kind, 'deny', '禁用工具被拒');
  assert.match(deny1.reason, /screenshot/);
  assert.equal((await m.pre(m.call(HEALTH, {}, a))).kind, 'allow', '启用工具放行');
  assert.equal((await m.pre(m.call(LAUNCH, {}, a))).kind, 'allow', '按需工具不拦（由 tool_call 转发）');
  assert.equal((await m.pre(m.call('bash', {}, a))).kind, 'allow');
  const deny2 = await m.pre(m.call('skill', { name: 'gamma' }, a));
  assert.equal(deny2.kind, 'deny', '禁用技能被拒');
  assert.match(deny2.reason, /gamma/);
  assert.equal((await m.pre(m.call('skill', { name: 'beta' }, a))).kind, 'allow');
  assert.equal((await m.pre(m.call('tool_search', {}, a))).kind, 'allow');
  assert.equal((await m.pre(m.call('tool_call', {}, a))).kind, 'allow');
});

test('系统提示词：tool:<name> 只留启用项；全禁服务撤 mcp 段与资源名；按需工具的指引段不注入', async () => {
  const m = mount();
  const a = m.agent();
  const out = await m.assemble([
    { name: 'tool:' + HEALTH, text: 'health guide' },
    { name: 'tool:' + WINDOWS, text: 'windows guide' },
    { name: 'tool:' + LAUNCH, text: 'launch guide' },
    { name: 'mcp:wincu:tools', text: '### On-demand tools from MCP server wincu\n\n- health\n- list_windows' },
    { name: 'mcp:wincu', text: 'server intro' },
  ], a);
  assert.deepEqual(out.sections.map((s) => s.name), ['tool:' + HEALTH, 'mcp:wincu:tools', 'mcp:wincu'], '禁用与按需的 tool 段都撤；服务简介保留（未全禁）');
  // 全禁服务：mcp 段与资源名清单都撤/删
  const allOff = { global: {}, presets: { 'lite-standard': { [ENTRY]: 'disabled', [HEALTH]: 'disabled' } } };
  const m2 = mount({ states: allOff, hostTools: [tool(ENTRY), tool(HEALTH), tool('mcp__other__ping')], agentTools: [tool(ENTRY), tool(HEALTH), tool('mcp__other__ping')] });
  const out2 = await m2.assemble([
    { name: 'mcp:wincu:tools', text: 'wincu tools' },
    { name: 'mcp-resource-servers', text: '## MCP resource servers\n\nUse one of ["wincu", "other"].' },
  ], m2.agent());
  assert.deepEqual(out2.sections.map((s) => s.name), ['mcp-resource-servers']);
  assert.equal(out2.sections[0].text, '## MCP resource servers\n\nUse one of ["other"].');
});

test('技能目录：只留启用技能行；按需与禁用都整行摘除；全摘则整条撤', async () => {
  const m = mount();
  const a = m.agent();
  const mk = (entries) => ({
    source: { kind: 'skill-catalog', entries: entries.map((name) => ({ name })) },
    content: [{ type: 'text', text: '<available_skills>\n' + entries.map((n) => `- \`${n}\`: ${n} desc`).join('\n') + '\n</available_skills>' }],
  });
  const d1 = await m.step(a, { kind: 'continue', messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }, mk(['alpha', 'beta', 'gamma'])] });
  assert.equal(d1.messages.length, 2);
  const text = d1.messages[1].content[0].text;
  assert.match(text, /alpha/);
  assert.doesNotMatch(text, /beta/);
  assert.doesNotMatch(text, /gamma/);
  // 全部非启用 → 整条撤掉
  const d2 = await m.step(a, { kind: 'continue', messages: [mk(['beta', 'gamma'])] });
  assert.equal(d2.messages.length, 0);
  // 没有隐藏项：原样返回
  const d3 = await m.step(a, { kind: 'continue', messages: [mk(['alpha'])] });
  assert.equal(d3.messages.length, 1);
});

test('面板数据：只列实际注册的工具；配置里指向未注册工具的旧状态不显示', async () => {
  const m = mount({ hostTools: [tool(ENTRY), tool(HEALTH)] });
  const u = await m.universe();
  const group = u.groups.find((g) => g.id === 'mcp-wincu');
  assert.deepEqual(group.items.map((it) => it.full).sort(), [HEALTH, ENTRY].sort(), '只列已注册的两项');
  assert.ok(!group.items.some((it) => it.unloaded));
});

test('注册表变化后面板数据自动刷新，不等 60 秒周期', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const FRESH = W + 'fresh';
  const m = mount({ hostTools: [tool(ENTRY)] });
  const before = await m.universe();
  assert.ok(!before.groups.find((g) => g.id === 'mcp-wincu').items.some((it) => it.full === FRESH));
  m.st.hostTools = [tool(ENTRY), tool(FRESH)];
  m.last('tools/change')();
  t.mock.timers.tick(2000);
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
  const after = await m.universe();
  assert.ok(after.groups.find((g) => g.id === 'mcp-wincu').items.some((it) => it.full === FRESH), '新注册的工具出现在面板数据里');
});
