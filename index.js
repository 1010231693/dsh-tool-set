// dsh-tool-set Host：三态引擎（启用/按需/禁用）——声明层准入投影 + tool_search 检索 / tool_call 转发调用 + 设置面板数据源。
// 生效范围模型见 docs/adr/0002-two-level-effective-scope.md；按需机制：声明层摘除 + tool_search 检索 + tool_call 转发。
import z from '@deepseek-ai/schemastery';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { ht, loadHostLang, setHostLang } from './i18n.js';
/* ---------- 说明翻译：只服务面板展示，绝不参与系统提示词注入 ---------- */
const TRANS_FILE = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh', 'dsh-tool-set-translations.json');
const LANG_NAMES = { zh: '中文', en: 'English', ja: '日本語', es: 'Español', fr: 'Français', de: 'Deutsch', ru: 'Русский', pt: 'Português' };
const normTransLang = (raw) => {
  const x = String(raw || '').toLowerCase().replace(/_/g, '-');
  const b = x.split('-')[0];
  if (b === 'zh') return 'zh';
  return LANG_NAMES[b] ? b : '';
};
const transHash = (text) => crypto.createHash('sha1').update(String(text || ''), 'utf8').digest('hex').slice(0, 16);
const readTransStore = () => {
  try { const v = JSON.parse(fs.readFileSync(TRANS_FILE, 'utf8')); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
const writeTransStore = (all) => {
  try { fs.mkdirSync(path.dirname(TRANS_FILE), { recursive: true }); fs.writeFileSync(TRANS_FILE, JSON.stringify(all), 'utf8'); } catch { /* ignore */ }
};
// 不对译文做任何内容清洗（不剥离、不改写），只去掉首尾空白；纯净输出由提示词约束保证。
// 粗略完整性检查：译文明显过短或停在逗号/顿号上，视为可疑（仅提示，不改文本）。
const looksIncomplete = (orig, trans) => {
  const a = String(orig || '').trim();
  const b = String(trans || '').trim();
  if (!a) return false;
  if (!b) return true;
  if (b.length < a.length * 0.18) return true;
  if (/[，,、；;：:]$/.test(b)) return true;
  return false;
};
const llmCollect = async (llm, provider, model, prompt, maxTokens, timeoutMs) => {
  const ac = new AbortController();
  const timer = setTimeout(() => { try { ac.abort(); } catch { /* ignore */ } }, timeoutMs || 150000);
  try {
    let out = '';
    const stream = llm.stream({ provider, model, messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }], maxTokens, signal: ac.signal });
    for await (const ch of stream) {
      if (ch && ch.type === 'text-delta' && typeof ch.text === 'string') out += ch.text;
    }
    return out;
  } finally { clearTimeout(timer); }
};
// 日志走内存缓冲 + 异步落盘：热路径（assemble / pre-step / getAll）里同步 appendFileSync 会拖慢每一步。
// 默认写到工程目录的 debug.log；回归测试用环境变量 DSH_TOOL_SET_LOG 指到临时文件，避免写进真实日志。
const LOG_PATH = process.env.DSH_TOOL_SET_LOG || 'D:\\Work\\Agent\\My-Project\\dsh-tool-set\\debug.log';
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

export const inject = ['tools', 'systemPrompt', 'agentPresets', 'skills', 'llm', 'agentDefaultModel'];

function parseJson(s, fallback) {
  try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
}
// volatile 字段在 config 代理上可能是带 .get() 的活值，两种形态都兼容。
function cfgGet(v) {
  if (v && typeof v === 'object' && typeof v.get === 'function') { try { return v.get(); } catch { return undefined; } }
  return v;
}
    // 会话当前生效的预设：DSH 的 agentPresets.select() 往会话里追加 `agent-preset/selected`
    // 事件（dsh-agent-preset-registry/src/index.ts:414）。session.header.agentPreset 只是
    // 创建时的默认值——用户在界面上手动切的预设不改它，只追加事件。
function currentPresetId(agent) {
  try {
    const s = agent && agent.session;
    if (!s) return null;
    const evs = s.events || (s.surface && s.surface.events) || [];
    for (let i = evs.length - 1; i >= 0; i -= 1) {
      const e = evs[i];
      if (e && e.type === 'agent-preset/selected' && e.data && e.data.agentPreset) return String(e.data.agentPreset);
    }
    const h = s.header && s.header.agentPreset;
    return h ? String(h) : null;
  } catch { return null; }
}
// 面板行展示用的一句摘要（仅 UI 展示，不参与任何注入）。
function defaultSummary(name, desc) {
  const first = String(desc || '').split(/[\n。]/)[0].trim();
  if (!first) return ht('summaryFallback', { name });
  return first.length > 28 ? first.slice(0, 28) + '…' : first;
}
function schemaChars(t) {
  try {
    const s = t && (t.parameters ?? t.schema ?? t.inputSchema);
    return s ? JSON.stringify(s).length : 0;
  } catch { return 0; }
}

/* ---------- 原生文件对话框（Electron dialog 优先，PowerShell WinForms 兜底） ---------- */
// 导入/导出共用的「上次打开目录」，存 ~/.dsh 下的小文件，不污染插件 Config。
const LAST_DIR_FILE = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh', 'dsh-tool-set-lastdir.json');
const readLastDir = () => {
  try { const v = JSON.parse(fs.readFileSync(LAST_DIR_FILE, 'utf8')); return String((v && v.lastDir) || ''); } catch { return ''; }
};
const writeLastDir = (dir) => {
  try { fs.mkdirSync(path.dirname(LAST_DIR_FILE), { recursive: true }); fs.writeFileSync(LAST_DIR_FILE, JSON.stringify({ lastDir: String(dir || '') }), 'utf8'); } catch { /* ignore */ }
};
const loadElectronDialog = async () => {
  if (!process.versions.electron) return null;
  try {
    const mod = await import('electron');
    const dialog = mod.dialog || (mod.default && mod.default.dialog);
    return dialog && (typeof dialog.showOpenDialog === 'function' || typeof dialog.showSaveDialog === 'function') ? dialog : null;
  } catch { return null; }
};
const psQuote = (s) => "'" + String(s == null ? '' : s).replace(/'/g, "''") + "'";
const runPowerShell = (script, timeoutMs) => new Promise((resolve) => {
  let out = '';
  let err = '';
  let child = null;
  try {
    child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-Command', script], { windowsHide: true });
  } catch (e) { resolve({ code: -1, out, err: String(e) }); return; }
  const timer = setTimeout(() => { try { child.kill(); } catch { /* ignore */ } }, timeoutMs);
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  child.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, out, err: String(e) }); });
  child.on('close', (code) => { clearTimeout(timer); resolve({ code, out, err }); });
});
// WinForms 兜底：选中结果写临时文件（UTF-8 无 BOM），读不到即视为取消。
const pickViaPowerShell = async ({ mode, defaultDir, defaultName }) => {
  const tmp = path.join(os.tmpdir(), 'dsh-tool-set-pick-' + process.pid + '-' + Date.now() + '.txt');
  const type = mode === 'save' ? 'SaveFileDialog' : 'OpenFileDialog';
  const lines = [
    'Add-Type -AssemblyName System.Windows.Forms | Out-Null',
    '$dir = ' + psQuote(defaultDir || ''),
    '$tmp = ' + psQuote(tmp),
    'if (-not (Test-Path -LiteralPath $dir)) { $dir = [Environment]::GetFolderPath("UserProfile") }',
    '$dlg = New-Object System.Windows.Forms.' + type,
    '$dlg.Title = ' + psQuote(mode === 'save' ? ht('dlgExportTitle') : ht('dlgImportTitle')),
    '$dlg.Filter = "' + ht('dlgJsonFilter') + '"',
    '$dlg.InitialDirectory = $dir',
    '$dlg.CheckPathExists = $true',
  ];
  if (mode === 'save') {
    lines.push('$dlg.FileName = ' + psQuote(defaultName || 'dsh-tool-set.json'));
    lines.push('$dlg.DefaultExt = "json"');
    lines.push('$dlg.AddExtension = $true');
    lines.push('$dlg.OverwritePrompt = $true');
  } else {
    lines.push('$dlg.CheckFileExists = $true');
    lines.push('$dlg.Multiselect = $false');
  }
  lines.push('$r = $dlg.ShowDialog()');
  lines.push('if ($r -eq [System.Windows.Forms.DialogResult]::OK) {');
  lines.push('  [System.IO.File]::WriteAllText($tmp, $dlg.FileName, (New-Object System.Text.UTF8Encoding($false)))');
  lines.push('}');
  await runPowerShell(lines.join('\n'), 5 * 60 * 1000);
  let text = '';
  try { if (fs.existsSync(tmp)) text = fs.readFileSync(tmp, 'utf8').replace(/^\uFEFF/, '').trim(); } catch { /* ignore */ }
  try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
  return text || null;
};
/** 弹原生对话框，返回绝对路径；用户取消返回 null。 */
const pickPath = async ({ mode, defaultDir, defaultName }) => {
  const startDir = defaultDir && fs.existsSync(defaultDir) ? defaultDir : '';
  const dialog = await loadElectronDialog();
  if (dialog) {
    try {
      if (mode === 'save') {
        const r = await dialog.showSaveDialog({
          title: ht('dlgExportTitle'),
          defaultPath: startDir ? path.join(startDir, defaultName || 'dsh-tool-set.json') : (defaultName || 'dsh-tool-set.json'),
          filters: [{ name: 'JSON', extensions: ['json'] }],
        });
        if (r && !r.canceled && r.filePath) return r.filePath;
        if (r && r.canceled) return null;
      } else {
        const r = await dialog.showOpenDialog({
          title: ht('dlgImportTitle'),
          properties: ['openFile'],
          filters: [{ name: 'JSON', extensions: ['json'] }, { name: ht('dlgAllFiles'), extensions: ['*'] }],
          ...(startDir ? { defaultPath: startDir } : {}),
        });
        if (r && !r.canceled && r.filePaths && r.filePaths.length) return r.filePaths[0];
        if (r && r.canceled) return null;
      }
    } catch { /* 落到 PowerShell 兜底 */ }
  }
  return await pickViaPowerShell({ mode, defaultDir: startDir, defaultName });
};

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
  const META_TOOLS = new Set(['tool_search', 'tool_call']);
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
      if (t && t.name && !META_TOOLS.has(t.name)) {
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
          if (!t || !t.name || META_TOOLS.has(t.name)) continue;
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
    // 有些能力是按 Agent 私有作用域动态注册的（不在宿主/预设作用域里）：
    // 例如 DSH 原生电脑操作在 agent/created 后为每个活跃 Agent 单独 createScope 注册工具，
    // 只有 tools.getAll(agent) 才看得到。这里补扫活跃 Agent 的作用域，按实际注册结果并入宇宙；
    // 不硬编码任何工具名，未启用相关插件时扫描结果自然为空。
    const agentOnly = new Map(); // name -> Set<presetId | '*'>（观察到该 Agent 私有工具的预设）
    try {
      let agentsSvc = null;
      try { agentsSvc = ctx.get('agents') || ctx.agents; } catch { agentsSvc = ctx.agents; }
      const liveAgents = agentsSvc && typeof agentsSvc.list === 'function' ? (agentsSvc.list() || []) : [];
      const extraNames = new Set();
      for (const ag of liveAgents) {
        if (!ag) continue;
        let tools = [];
        try { tools = rawGetAll(ag) || []; } catch { tools = []; }
        if (!Array.isArray(tools) || !tools.length) continue;
        let pid = null;
        try { pid = currentPresetId(ag); } catch { pid = null; }
        // 预设已不存在（或 Agent 没有预设）时记为 '*'，避免面板里整条消失。
        if (pid && !presets.some((p) => p.id === pid)) pid = null;
        for (const t of tools) {
          if (!t || !t.name || META_TOOLS.has(t.name) || toolInfo.has(t.name)) continue;
          const description = t.description || '';
          toolInfo.set(t.name, { description, descChars: description.length, schemaChars: schemaChars(t) });
          if (!agentOnly.has(t.name)) agentOnly.set(t.name, new Set());
          agentOnly.get(t.name).add(pid || '*');
          extraNames.add(t.name);
        }
      }
      if (extraNames.size) debugLog('agent scoped extra tools=' + [...extraNames].join(','));
    } catch (e) { debugLog('agent scope scan failed: ' + (e && e.message)); }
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
    // 面板展示与估算用的条目清单（brief 等字段仅 UI 使用，不参与注入）。
    const sumAll = readSummaries();
    const withVis = (items) => items.map((it) => {
      const extraVis = agentOnly.get(it.full);
      const visibility = {};
      for (const p of presets) {
        const inScope = perPreset[p.id] ? (perPreset[p.id].tools || perPreset[p.id].skills).has(it.full) : true;
        visibility[p.id] = inScope || (extraVis ? (extraVis.has('*') || extraVis.has(p.id)) : false);
      }
      return {
        ...it,
        summary: defaultSummary(it.name, it.description),
        visibility,
      };
    });
    const groups = [{ id: 'sys', label: ht('groupSys'), items: withVis(sys) }];
    for (const [server, arr] of mcp) groups.push({ id: 'mcp-' + server, label: 'MCP · ' + server, items: withVis(arr) });
    groups.push({
      id: 'skills', label: ht('groupSkills'),
      items: [...skillDesc.entries()]
        .sort((a, b) => {
          const ra = SKILL_SRC_ORDER[a[1].src];
          const rb = SKILL_SRC_ORDER[b[1].src];
          const da = ra === undefined ? 9 : ra;
          const db = rb === undefined ? 9 : rb;
          return da !== db ? da - db : String(a[0]).localeCompare(String(b[0]));
        })
        .map(([name, info]) => {
          return {
            full: name, name, description: info.description, src: info.src,
            descChars: String(info.description || '').length, schemaChars: 0,
            modelInvocable: info.modelInvocable !== false,
            summary: defaultSummary(name, info.description),
            visibility: Object.fromEntries(presets.map((p) => [p.id, perPreset[p.id] ? perPreset[p.id].skills.has(name) : true])),
          };
        }),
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
  // 注册表一有变化（装载器装载了新工具、MCP 重连、插件启停）就刷新面板数据，不等 60 秒周期；
  // 一次重连会连发多条注册事件，合并成一次刷新。
  let changeTimer = null;
  const scheduleUniverseRefresh = (delay = 1500) => {
    if (changeTimer) return;
    changeTimer = setTimeout(() => { changeTimer = null; refreshUniverse().catch(() => {}); }, delay);
  };
  try {
    ctx.on('tools/change', () => scheduleUniverseRefresh(1500));
  } catch { /* ignore */ }
  // 导入过滤：按当前宇宙过滤，缺的工具/预设/技能直接忽略，不导致整体失败。
  const filterImport = async (data) => {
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
      if (!presetIds.has(pid)) { ignored.push(ht('presetPrefix') + pid); continue; }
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
    return { applied, ignored, statesJson: JSON.stringify(next), summariesJson: JSON.stringify(nextSum) };
  };

  /* ---------- 每 agent 装配：范围、技能清单、系统提示词与技能目录净化 ---------- */
  // 三态只作用在「声明面」：
  //   · 启用 → 该工具/技能保持原生：工具定义随请求下发，技能留在 <available_skills>；
  //   · 按需 → 不进工具列表 / 技能目录；模型用 tool_search 检索（完整说明，不截断）→ tool_call 转发调用或加载；
  //   · 禁用 → 不进任何声明，检索不到，执行入口（pre-execute）拒绝。
  // 生效态解析链：预设覆盖 → 全局 → 原生基线(enabled)。
  // 该 scope 是否存在「按需」能力（只按已注册工具与当前技能清单判断；没有按需能力时不挂元工具、不注入指针句）。
  const scopeHasOndemand = (agent, scope) => {
    try {
      const st = readState();
      if ((rawGetAll(agent) || []).some((t) => t && t.name && !META_TOOLS.has(t.name) && modeOf(st, scope, t.name) === 'ondemand')) return true;
      const stA = agent ? agentStates.get(agent) : null;
      return !!(stA && Object.values(stA.skillModes || {}).includes('ondemand'));
    } catch { return false; }
  };
  const readSkillList = async (scope) => {
    let lease = null;
    let key = null;
    const pid = scope && scope !== 'global' ? scope : null;
    if (pid) { try { lease = await ctx.agentPresets.acquireScope(pid); key = lease && lease.key; } catch { key = null; } }
    try { return { key: key || null, list: (await ctx.skills.list(key ? { scope: key } : {})) || [] }; }
    finally { try { if (lease && typeof lease[Symbol.asyncDispose] === 'function') await lease[Symbol.asyncDispose](); } catch { /* ignore */ } }
  };
  const setupAgent = (agent) => {
    const pctx = agent.ctx;
    let initialPreset = null;
    try { initialPreset = currentPresetId(agent); } catch { /* ignore */ }
    const state = { agent, scope: initialPreset ?? 'global', skillKey: null, skillModes: {}, loadedSkills: new Set() };
    const refreshSkills = async () => {
      try {
        const st = readState();
        const { key, list } = await readSkillList(state.scope);
        state.skillKey = key;
        state.skillModes = Object.fromEntries(list.map((s) => [s.name, modeOf(st, state.scope, s.name)]));
        debugLog('skill modes n=' + list.length + ' nonEnabled=' + Object.values(state.skillModes).filter((m) => m !== 'enabled').length + ' scope=' + state.scope + ' key=' + (key ? 'yes' : 'no'));
      } catch (e) { debugLog('skills.list/modes failed: ' + (e && e.message)); }
    };
    state.refreshSkills = refreshSkills;
    const hasOndemand = () => scopeHasOndemand(agent, state.scope);
    // 指针句：有按需能力时才注入；怎么用只说一次（系统提示词 section），不塞进工具定义。
    try {
      pctx.systemPrompt.section({ name: 'tool-set-od-note', order: 800, text: () => hasOndemand() ? ht('odNote') : '' });
    } catch (e) { debugLog('od note section FAILED: ' + (e && e.message)); }
    // 上下文净化：
    //   · tool:<name> 使用指引段：只保留「启用」的原生工具（按需/禁用都不再声明，指引也不注入）；
    //   · 某 MCP 服务的工具全被禁用时，撤掉它的 mcp:<server> / mcp:<server>:tools 段；
    //   · 资源服务名单段里剔除全禁的服务名（整段清空则撤掉）。
    try {
      pctx.on('system-prompt/assemble', async (assembly, _context, next) => {
        const resolved = await next();
        if (!resolved || !Array.isArray(resolved.sections)) return resolved;
        const st2 = readState();
        const modeOf2 = (n) => modeOf(st2, state.scope, n);
        const names = resolved.sections.map((s) => String((s && s.name) || ''));
        const byServer = new Map();
        const addServerTool = (fullName) => {
          const m = /^mcp__(.+?)__/.exec(typeof fullName === 'string' ? fullName : '');
          if (!m) return;
          if (!byServer.has(m[1])) byServer.set(m[1], new Set());
          byServer.get(m[1]).add(fullName);
        };
        const addAll = (list) => { for (const t of list || []) addServerTool(t && (t.name || t)); };
        try { addAll(rawGetAll()); } catch { /* ignore */ }
        try { addAll(rawGetAll(agent)); } catch { /* ignore */ }
        if (universeCache) for (const g of universeCache.groups) for (const it of g.items) addServerTool(it.full || it.name);
        for (const n of Object.keys(st2.global || {})) addServerTool(n);
        for (const n of Object.keys((st2.presets || {})[state.scope] || {})) addServerTool(n);
        const serverAllOff = (server) => {
          const list = byServer.get(server);
          return !!(list && list.size) && [...list].every((n) => modeOf2(n) === 'disabled');
        };
        const anyServerOn = [...byServer.keys()].some((s) => !serverAllOff(s));
        const patchResourceServers = (sec) => {
          const text = String((sec && sec.text) || '');
          const bannedServers = [...byServer.keys()].filter((s) => serverAllOff(s));
          if (!bannedServers.length) return sec;
          let touched = false;
          let emptied = false;
          const next = text.replace(/\[([^[\]]*)\]/g, (all, inner) => {
            const list = inner.split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
            if (!list.length) return all;
            const keptNames = list.filter((n) => !bannedServers.includes(n));
            if (keptNames.length === list.length) return all;
            touched = true;
            if (!keptNames.length) { emptied = true; return all; }
            return '[' + keptNames.map((n) => '"' + n + '"').join(',') + ']';
          });
          if (emptied) return null;
          if (!touched) return sec;
          debugLog('mcp-resource-servers: dropped ' + bannedServers.join(','));
          return { ...sec, text: next };
        };
        const kept = [];
        let rewritten = false;
        for (const s of resolved.sections) {
          const nm = String((s && s.name) || '');
          if (nm.startsWith('tool:')) { if (modeOf2(nm.slice(5)) === 'enabled') kept.push(s); continue; }
          if (nm.startsWith('mcp:')) {
            // dsh-mcp-client 注册的服务段名是 `mcp:<server>:tools`（tool-loading.ts），兼容 `mcp:<server>`。
            const rest = nm.slice(4);
            const server = rest.endsWith(':tools') ? rest.slice(0, -6) : rest;
            if (!serverAllOff(server)) kept.push(s);
            continue;
          }
          if (nm === 'mcp-resource-servers') {
            if (byServer.size && !anyServerOn) continue;
            const patched = patchResourceServers(s);
            if (patched && patched !== s) rewritten = true;
            if (patched) kept.push(patched);
            continue;
          }
          kept.push(s);
        }
        if (!rewritten && kept.length === resolved.sections.length) return resolved;
        debugLog('assemble: dropped ' + (resolved.sections.length - kept.length) + ' tool section(s) from [' + names.join(',') + ']');
        return { ...resolved, sections: kept };
      });
    } catch (e) { debugLog('assemble hook failed: ' + (e && e.message)); }
    // 技能目录（<available_skills>）是 dsh-tool-skill 在 pre-step 追加的一条 user message：
    // 只留「启用」的技能行；按需和禁用都整行摘除；一条不剩则整条撤掉。
    try {
      pctx.on('agent/pre-step', async (_payload, next) => {
        const decision = await next();
        if (!decision || decision.kind === 'reject' || !Array.isArray(decision.messages)) return decision;
        const stNow = readState();
        const skillOn = (name) => modeOf(stNow, state.scope, name) === 'enabled';
        const ENTRY_RE = /^\s*[-*]\s+(`?)([^`\s:：]+)\1\s*[:：]/;
        let changed = false;
        const messages = [];
        for (const msg of decision.messages) {
          const src = msg && msg.source;
          if (!src || src.kind !== 'skill-catalog' || !Array.isArray(src.entries)) { messages.push(msg); continue; }
          const hidden = new Set(src.entries.filter((e) => e && e.name && !skillOn(e.name)).map((e) => e.name));
          if (!hidden.size) { messages.push(msg); continue; }
          changed = true;
          let keptEntries = 0;
          const blocks = (Array.isArray(msg.content) ? msg.content : []).map((b) => {
            if (!b || b.type !== 'text' || typeof b.text !== 'string') return b;
            const out = [];
            let dropping = false;
            for (const ln of b.text.split('\n')) {
              if (/^\s*[-*]\s+\S/.test(ln)) {
                const hit = ENTRY_RE.exec(ln);
                const nm = hit ? hit[2] : '';
                dropping = !!nm && hidden.has(nm);
                if (!dropping) keptEntries += 1;
              } else if (/^\s*$/.test(ln) || /^\s*</.test(ln)) dropping = false;
              if (!dropping) out.push(ln);
            }
            return { ...b, text: out.join('\n') };
          });
          if (!keptEntries) { debugLog('skill catalog: dropped whole message (' + hidden.size + ' hidden)'); continue; }
          debugLog('skill catalog: hid ' + hidden.size + ' non-enabled skill(s)');
          messages.push({ ...msg, content: blocks });
        }
        return changed ? { ...decision, messages } : decision;
      }, { prepend: true });
    } catch (e) { debugLog('pre-step hook failed: ' + (e && e.message)); }
    try { refreshSkills(); } catch { /* ignore */ }
    agentStates.set(agent, state);
  };
  ctx.on('agent/created', (payload) => {
    const agent = payload && payload.agent ? payload.agent : payload;
    if (agent && agent.ctx) setupAgent(agent);
    // 按 Agent 私有作用域注册的工具随后才出现（它的注册也会发 tools/change）；这里兜底安排一次刷新。
    scheduleUniverseRefresh(1800);
  });
  ctx.on('agent/disposed', () => { scheduleUniverseRefresh(1500); });
  // 会话尚未开始时用户切换预设（agentPresets.select）会 emit 这个事件。
  ctx.on('agent-preset/selected', (sessionId, preset) => {
    if (!sessionId || !preset) return;
    for (const [ag, st] of agentStates) {
      if (!ag || !ag.session || ag.session.id !== sessionId || st.scope === preset) continue;
      st.scope = preset;
      st.loadedSkills = new Set();
      Promise.resolve().then(() => st.refreshSkills?.()).catch(() => {});
      debugLog('preset switched: ' + String(sessionId).slice(0, 12) + ' -> ' + preset);
    }
  });

  /* ---------- 执行面门禁：禁用项在 pre-execute 拒绝（声明面已摘掉；这里挡住直接/嵌套调用） ---------- */
  ctx.on('tools/pre-execute', async (payload, next) => {
    try {
      const exec = (payload && payload.execution) || payload;
      const agent = (payload && payload.agent) || (exec && exec.agent);
      const name = exec && (exec.name || exec.toolName);
      const st = agent && name ? agentStates.get(agent) : null;
      if (st && !META_TOOLS.has(name)) {
        if (name === 'skill') {
          let skillName = '';
          const args = exec.args ?? exec.input ?? exec.arguments;
          try { const a = typeof args === 'string' ? JSON.parse(args) : args; skillName = (a && (a.skill || a.name)) || ''; } catch { /* ignore */ }
          if (skillName && modeOf(readState(), st.scope, skillName) === 'disabled') {
            const d = ht('denyDisabled', { name: skillName });
            return { kind: 'deny', reason: d, message: d };
          }
        } else if (modeOf(readState(), st.scope, name) === 'disabled') {
          const d = ht('denyDisabledTool', { name });
          return { kind: 'deny', reason: d, message: d };
        }
      }
    } catch { /* ignore */ }
    return next();
  });

  /* ---------- 元工具输出：统一 { content }（原样透传块，图片等非文本结果不丢） ---------- */
  const textOut = (text) => ({ content: [{ type: 'text', text: String(text == null ? '' : text) }] });
  const metaOutput = {
    // 注意：output.schema 会被 DSH 的 assertSupportedJsonSchema 校验，只能用 json-schema 子集的 type（没有 'json'）；items 省略表示任意 JSON 块。
    schema: { type: 'object', additionalProperties: false, required: ['content'], properties: { content: { type: 'array' } } },
    render: (_args, value) => (value && Array.isArray(value.content) ? value.content : []),
  };
  const descFor = (name, raw, custom) => {
    const c = String(custom || '').trim();
    if (c) return c;
    return String(raw || '').trim() || ht('noDesc', { name });
  };
  // 工具 schema 里的必填字段名：只用于 tool_search 列表的最小提示，完整 schema 仍走 tool_search({ id })。
  const requiredFieldsOf = (t) => {
    try {
      const s = t && (t.parameters ?? t.schema ?? t.inputSchema);
      const r = s && Array.isArray(s.required) ? s.required : [];
      return r.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim());
    } catch { return []; }
  };
  const ondemandItems = async (agent) => {
    const st = agent ? agentStates.get(agent) : null;
    const scope = st ? st.scope : 'global';
    const cur = readState();
    const sum = readSummaries();
    const items = [];
    try {
      for (const t of rawGetAll(agent) || []) {
        if (!t || !t.name || META_TOOLS.has(t.name) || modeOf(cur, scope, t.name) !== 'ondemand') continue;
        items.push({ kind: 'tool', id: t.name, name: t.name, description: descFor(t.name, t.description, sum[t.name]), rawDescription: String(t.description || '').trim(), customDescription: String(sum[t.name] || '').trim(), required: requiredFieldsOf(t) });
      }
    } catch { /* ignore */ }
    try {
      const { list } = await readSkillList(st ? st.scope : 'global');
      for (const s of list) {
        if (!s || !s.name || modeOf(cur, scope, s.name) !== 'ondemand') continue;
        const raw = [s.description, s.whenToUse].filter(Boolean).join(' ').trim();
        items.push({ kind: 'skill', id: s.name, name: s.name, description: descFor(s.name, s.description || s.whenToUse || '', sum[s.name]), rawDescription: raw, customDescription: String(sum[s.name] || '').trim() });
      }
    } catch { /* ignore */ }
    return items;
  };

  /* ---------- tool_search 检索：宽松分词 + 相关性排序（原始说明与自定义说明都参与） ---------- */
  const normalizeSearch = (v) => String(v == null ? '' : v).normalize('NFKC').toLowerCase();
  const searchTokens = (v) => [...new Set(normalizeSearch(v).match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[a-z0-9]+/gu) || [])];
  const searchScore = (id, raw, custom, q, tokens) => {
    let score = 0;
    if (id === q) score += 1000;
    if (q && id.includes(q)) score += 300;
    if (q && custom.includes(q)) score += 120;
    if (q && raw.includes(q)) score += 60;
    let hits = 0;
    for (const w of tokens) {
      if (id.includes(w)) { score += 40; hits++; }
      else if (custom.includes(w)) { score += 12; hits++; }
      else if (raw.includes(w)) { score += 6; hits++; }
    }
    if (tokens.length && hits === tokens.length) score += 25;
    return score;
  };
  const LIMIT = 30;

  /* ---------- 按需发现：tool_search（只检索当前 scope 的按需能力；完整说明不截断） ---------- */
  ctx.tools.register({
    name: 'tool_search',
    host: 'independent',
    description: ht('searchDesc'),
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: ht('searchQueryDesc') },
        id: { type: 'string', description: ht('searchIdDesc') },
        kind: { type: 'string', enum: ['tool', 'skill', 'all'], description: ht('searchKindDesc') },
      },
    },
    output: metaOutput,
    async execute(args, exec) {
      const agent = exec && exec.agent;
      const kind = String((args && args.kind) || 'all');
      const id = String((args && args.id) || '').trim();
      const query = String((args && args.query) || '').trim();
      const items = await ondemandItems(agent);
      if (id) {
        const hit = items.find((it) => it.id === id && (kind === 'all' || it.kind === kind));
        if (!hit) return textOut(ht('notOnDemand', { name: id }));
        if (hit.kind === 'tool') {
          let def = null;
          try { for (const t of rawGetAll(agent) || []) if (t && t.name === id) { def = t; break; } } catch { /* ignore */ }
          const schema = def ? (def.parameters ?? def.schema ?? {}) : {};
          return textOut(`# ${id}\n\n${hit.description}\n\n${ht('schemaTitle')}\n\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`\n\n${ht('searchFollowup')}`);
        }
        return textOut(`${ht('skillTitle', { name: id })}\n\n${hit.description}\n\n${ht('searchFollowup')}`);
      }
      const scoped = items.filter((it) => kind === 'all' || it.kind === kind);
      if (!scoped.length) return textOut(ht('searchEmpty'));
      const q = normalizeSearch(query);
      const tokens = searchTokens(query);
      const ranked = scoped.map((it, index) => {
        const id = normalizeSearch(it.id);
        const raw = normalizeSearch(it.rawDescription);
        const custom = normalizeSearch(it.customDescription);
        const hay = id + ' ' + raw + ' ' + custom;
        const full = !!q && hay.includes(q);
        const word = tokens.some((w) => hay.includes(w));
        return { it, index, matched: !q || full || word, score: q && (full || word) ? searchScore(id, raw, custom, q, tokens) : 0 };
      }).filter((x) => x.matched);
      if (!ranked.length) {
        const available = scoped.slice(0, LIMIT).map((it) => `[${it.kind}] ${it.id}`).join(', ');
        let text = ht('searchNoMatch', { query }) + '\n' + ht('searchNoMatchAvailable', { items: available });
        if (scoped.length > LIMIT) text += '\n' + ht('searchTruncated', { n: LIMIT, total: scoped.length });
        return textOut(text + '\n\n' + ht('searchFollowup'));
      }
      ranked.sort((a, b) => b.score - a.score || a.index - b.index);
      const matched = ranked.map((x) => x.it);
      const lines = matched.slice(0, LIMIT).map((it) => {
        const line = `- [${it.kind}] ${it.id}: ${it.description}`;
        if (it.kind !== 'tool' || !it.required || !it.required.length) return line;
        return `${line} ${ht('searchRequired', { fields: it.required.join(', ') })}`;
      });
      let text = lines.join('\n');
      if (matched.length > LIMIT) text += '\n' + ht('searchTruncated', { n: LIMIT, total: matched.length });
      return textOut(text + '\n\n' + ht('searchFollowup'));
    },
  });

  /* ---------- 按需调用：tool_call（转发到 ctx.tools.execute；技能直接返回正文） ---------- */
  ctx.tools.register({
    name: 'tool_call',
    host: 'independent',
    description: ht('callDesc'),
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: ht('callIdDesc') },
        kind: { type: 'string', enum: ['tool', 'skill'], description: ht('callKindDesc') },
        args: { type: 'object', additionalProperties: true, description: ht('callArgsDesc') },
        force: { type: 'boolean', description: ht('callForceDesc') },
      },
      required: ['id', 'kind'],
    },
    output: metaOutput,
    async execute(args, exec) {
      const agent = exec && exec.agent;
      const st = agent ? agentStates.get(agent) : null;
      const scope = st ? st.scope : 'global';
      const id = String((args && args.id) || '').trim();
      const kind = String((args && args.kind) || '').trim();
      if (!id) return textOut(ht('callNeedId'));
      try {
        const cur = readState();
        if (kind === 'tool') {
          if (modeOf(cur, scope, id) === 'disabled') return textOut(ht('denyDisabledTool', { name: id }));
          let def = null;
          try { def = ctx.tools.get(id, agent); } catch { def = null; }
          if (!def) { try { for (const t of rawGetAll(agent) || []) if (t && t.name === id) { def = t; break; } } catch { /* ignore */ } }
          if (!def) return textOut(ht('callUnavailable', { name: id }));
          const rawArgs = args && args.args;
          if (rawArgs !== undefined && rawArgs !== null && (typeof rawArgs !== 'object' || Array.isArray(rawArgs))) return textOut(ht('callNeedArgs'));
          const argv = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
          // 转发走官方执行管线：不带 toolStep，声明集之外（被准入投影摘掉）的目标工具依然可达。
          const batch = await ctx.tools.execute({
            calls: [{ type: 'tool-call', id: `${(exec && exec.callId) || 'tool_call'}:tc:${id}`, name: id, arguments: JSON.stringify(argv) }],
            signal: (exec && exec.signal) || new AbortController().signal,
            agent,
          });
          const res = batch && batch.results && batch.results[0] && batch.results[0].result;
          if (!res) return textOut(ht('callNoResult', { name: id }));
          const hasBlocks = Array.isArray(res.content) && res.content.length > 0;
          if (res.isError) {
            const errText = hasBlocks ? res.content.map((b) => (b && b.type === 'text' ? String(b.text || '') : `[${(b && b.type) || 'block'}]`)).join('\n') : 'error';
            return textOut(ht('callFailed', { name: id, err: errText }));
          }
          if (hasBlocks) return { content: res.content };
          const v = res.value;
          return textOut(typeof v === 'string' ? v : JSON.stringify(v ?? ''));
        }
        if (kind === 'skill') {
          if (modeOf(cur, scope, id) === 'disabled') return textOut(ht('denyDisabled', { name: id }));
          const loaded = st && st.loadedSkills;
          if (loaded && loaded.has(id) && !(args && args.force)) return textOut(ht('skillLoaded', { name: id }));
          let sk = null;
          try { sk = await ctx.skills.get(id, st && st.skillKey ? { scope: st.skillKey } : {}); } catch { sk = null; }
          if (!sk) return textOut(ht('notFound', { name: id }));
          if (loaded) loaded.add(id);
          const desc = String(sk.description || sk.whenToUse || '').trim();
          const body = String(sk.content || '').trim();
          const base = sk.resourceBase;
          const esc = (v) => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
          let hint = '';
          if (base === undefined) {
            const provider = sk.provider;
            if (typeof provider === 'string' && provider.trim()) {
              hint = `<skill_resources>\nResources for this skill are managed by provider "${esc(provider)}".\nLoad referenced resources only as needed.\n</skill_resources>\n\n`;
            }
          } else if (base && base.kind === 'directory' && typeof base.path === 'string' && base.path.trim() && (base.host === undefined || typeof base.host === 'string')) {
            const host = base.host === undefined ? '' : ` on host ${esc(JSON.stringify(base.host))}`;
            hint = `<skill_resources>\nBase directory for this skill: ${esc(base.path)}${host}\nResolve relative paths mentioned by this skill against the base directory before using them. Load referenced resources only as needed.\n</skill_resources>\n\n`;
          } else if (base && base.kind === 'url' && typeof base.url === 'string' && base.url.trim()) {
            hint = `<skill_resources>\nBase URL for this skill: ${esc(base.url)}\nResolve relative URLs mentioned by this skill against the base URL before using them. Load referenced resources only as needed.\n</skill_resources>\n\n`;
          } else if (base && base.kind === 'opaque' && typeof base.description === 'string' && base.description.trim()) {
            hint = `<skill_resources>\nResources for this skill: ${esc(base.description)}\nLoad referenced resources only as needed.\n</skill_resources>\n\n`;
          }
          return textOut(`${ht('skillTitle', { name: id })}\n\n${desc ? desc + '\n\n' : ''}${hint}${body}`);
        }
        return textOut(ht('callBadKind'));
      } catch (e) {
        return textOut(ht('callFailed', { name: id, err: String((e && e.message) || e) }));
      }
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
          // 用户当前选择的默认预设（Agent 预设页的「新任务默认」，agent-preset-registry 的 selectedDefault）。
          // 每次请求现场读取，不受宇宙 5 分钟缓存影响；没有或服务不可用时为 null。
          let defaultPreset = null;
          try {
            const d = ctx.agentPresets && ctx.agentPresets.defaultId;
            if (typeof d === 'string' && d) defaultPreset = d;
          } catch { /* 保持 null */ }
          response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          response.end(JSON.stringify({ ...u, defaultPreset }));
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
            try { data = JSON.parse(body); } catch { json(response, 400, { ok: false, error: ht('errBadJson') }); return; }
            // 兼容两种入参：直接给导出文件内容，或 { __latest: true } 让 Host 去 Downloads 找最新的一份。
            if (data && data.__latest) {
              const home = process.env.USERPROFILE || process.env.HOME || '.';
              const dir = path.join(home, 'Downloads');
              let files = [];
              try { files = fs.readdirSync(dir).filter((f) => /^dsh-tool-(?:control|set)-.*\.json$/.test(f)).sort().reverse(); } catch { files = []; }
              if (!files.length) { json(response, 404, { ok: false, error: ht('errNoLatest') }); return; }
              try { data = JSON.parse(fs.readFileSync(path.join(dir, files[0]), 'utf8')); } catch (e) { json(response, 400, { ok: false, error: ht('errReadFail', { file: files[0], err: String((e && e.message) || e) }) }); return; }
            }
            const r = await filterImport(data);
            json(response, 200, { ok: true, ...r });
          } catch (e) { json(response, 500, { ok: false, error: String((e && e.message) || e) }); }
        },
      }));
      // 原生「另存为」：用户任选磁盘位置导出；成功后可记住上次目录。
      disposers.push(web.register({
        kind: 'exact',
        path: '/tool-set/pick-export',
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
            const stamp = new Date().toISOString().slice(0, 10);
            const file = await pickPath({ mode: 'save', defaultDir: readLastDir(), defaultName: 'dsh-tool-set-' + stamp + '.json' });
            if (!file) { json(response, 200, { ok: true, canceled: true }); return; }
            fs.mkdirSync(path.dirname(file), { recursive: true });
            fs.writeFileSync(file, JSON.stringify(payload, null, 2), 'utf8');
            writeLastDir(path.dirname(file));
            json(response, 200, { ok: true, path: file, global: Object.keys(payload.states.global || {}).length, presets: Object.keys(payload.states.presets || {}).length });
          } catch (e) { json(response, 500, { ok: false, error: String((e && e.message) || e) }); }
        },
      }));
      // 原生「打开」：用户任选文件导入；成功后可记住上次目录。
      disposers.push(web.register({
        kind: 'exact',
        path: '/tool-set/pick-import',
        auth: 'anonymous',
        async handler(request, response) {
          try {
            const file = await pickPath({ mode: 'open', defaultDir: readLastDir() });
            if (!file) { json(response, 200, { ok: true, canceled: true }); return; }
            writeLastDir(path.dirname(file));
            let data = null;
            try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { json(response, 400, { ok: false, error: ht('errParseFail', { err: String((e && e.message) || e) }) }); return; }
            const r = await filterImport(data);
            json(response, 200, { ok: true, path: file, ...r });
          } catch (e) { json(response, 500, { ok: false, error: String((e && e.message) || e) }); }
        },
      }));
      // 实时模型列表：每次请求都向 DSH 的 llm 服务查询，不缓存、不写死。
      disposers.push(web.register({
        kind: 'exact',
        path: '/tool-set/models',
        auth: 'anonymous',
        async handler(request, response) {
          try {
            let llm = null;
            try { llm = ctx.get('llm') || ctx.llm; } catch { llm = null; }
            if (!llm || typeof llm.listProviders !== 'function') { json(response, 503, { ok: false, error: 'llm service unavailable' }); return; }
            const groups = [];
            for (const p of llm.listProviders() || []) {
              try {
                const ms = await llm.listModels(p.id);
                groups.push({ id: p.id, label: p.name || p.id, models: (ms || []).map((m) => ({ id: m.id, name: m.name || m.id, description: m.description || '' })) });
              } catch { /* 单个 provider 失败不影响其它 */ }
            }
            let def = null;
            try {
              const dm = ctx.get('agentDefaultModel');
              const sel = dm && typeof dm.currentSelection === 'function' ? dm.currentSelection() : null;
              if (sel && sel.provider && sel.model) def = { provider: sel.provider, model: sel.model };
            } catch { def = null; }
            json(response, 200, { ok: true, groups, default: def });
          } catch (e) { json(response, 500, { ok: false, error: String((e && e.message) || e) }); }
        },
      }));
      // 说明翻译：用所选模型翻成 DSH 当前语言；译文只进翻译缓存，绝不写入 summaries / 注入上下文。
      disposers.push(web.register({
        kind: 'exact',
        path: '/tool-set/translate',
        auth: 'anonymous',
        async handler(request, response) {
          try {
            const body = await readBody(request);
            let data = {};
            try { data = JSON.parse(body || '{}'); } catch { data = {}; }
            const tool = String(data.tool || '');
            const text = String(data.text || '');
            const lang = normTransLang(data.lang) || loadHostLang();
            if (!tool || !text) { json(response, 400, { ok: false, error: 'tool/text required' }); return; }
            const key = lang + '|' + tool + '|' + transHash(text);
            const all = readTransStore();
            // meta：只查缓存，不触发翻译（打开弹窗时用）。
            if (data.meta) {
              const hit = all[key];
              if (!hit || !hit.text) { json(response, 200, { ok: true, cached: false }); return; }
              json(response, 200, { ok: true, cached: true, text: hit.text, at: hit.at, incomplete: !!hit.incomplete });
              return;
            }
            const provider = String(data.provider || '');
            const model = String(data.model || '');
            if (!provider || !model) { json(response, 400, { ok: false, error: 'provider/model required' }); return; }
            if (!data.force && all[key] && all[key].text) {
              json(response, 200, { ok: true, cached: true, text: all[key].text, at: all[key].at, incomplete: !!all[key].incomplete });
              return;
            }
            let llm = null;
            try { llm = ctx.get('llm') || ctx.llm; } catch { llm = null; }
            if (!llm || typeof llm.stream !== 'function') { json(response, 503, { ok: false, error: 'llm service unavailable' }); return; }
            const langName = LANG_NAMES[lang] || lang;
            const prompt = '请将下文翻译为' + langName + '，只回复译文，不回复任何无关内容：\n\n' + text;
            let raw = '';
            try {
              raw = await llmCollect(llm, provider, model, prompt, Math.max(1200, Math.min(8000, Math.ceil(text.length * 2))));
            } catch (e) {
              json(response, 502, { ok: false, error: String((e && e.message) || e) });
              return;
            }
            // 只去首尾空白，不做任何内容清洗/剥离，避免信息丢失。
            const translated = String(raw || '').trim();
            if (!translated) { json(response, 502, { ok: false, error: 'empty translation from the selected model (route may be unavailable)' }); return; }
            const incomplete = looksIncomplete(text, translated);
            const at = new Date().toISOString();
            // 同一（语言, 条目）只保留最新译文：原文变更或强制重译后删掉旧的哈希键，避免缓存无限堆积。
            const prefix = lang + '|' + tool + '|';
            for (const k of Object.keys(all)) {
              if (k === key) continue;
              const e = all[k];
              if ((e && e.lang === lang && e.tool === tool) || k.startsWith(prefix)) delete all[k];
            }
            all[key] = { tool, lang, provider, model, text: translated, at, incomplete };
            writeTransStore(all);
            debugLog('translate ' + tool + ' -> ' + lang + ' model=' + provider + '/' + model + ' chars=' + translated.length + (incomplete ? ' INCOMPLETE' : ''));
            json(response, 200, { ok: true, cached: false, text: translated, at, incomplete });
          } catch (e) { json(response, 500, { ok: false, error: String((e && e.message) || e) }); }
        },
      }));
      // 语言上报：Client 启动/切换语言时推送 DSH locale 的 active id；Host 据此生成注入文案并落盘兜底。
      disposers.push(web.register({
        kind: 'exact',
        path: '/tool-set/lang',
        auth: 'anonymous',
        async handler(request, response) {
          try {
            const body = await readBody(request);
            let data = {};
            try { data = JSON.parse(body || '{}'); } catch { data = {}; }
            const l = setHostLang(data && data.lang);
            debugLog('ui lang = ' + l + ' (raw=' + String(data && data.lang) + ')');
            json(response, 200, { ok: true, lang: l });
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
  ctx.effect(() => () => { try { intervalDispose?.(); } catch { /* ignore */ } try { clearTimeout(changeTimer); } catch { /* ignore */ } });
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

  /* ---------- 工具准入投影（声明面） ---------- */
  // 模型看到的工具定义来自 ctx.tools.getAll(agent)。这里只对 agent 作用域的读取做过滤：
  //   · 启用 → 原样（完整 description + 参数 schema）；
  //   · 按需 / 禁用 → 从声明里摘掉（按需经 tool_search 发现、tool_call 转发执行；禁用不可达）；
  //   · 宿主 / 预设作用域（scope 不是 agent）与其它调用方 → 原样返回；注册表本身不动。
  // 只摘声明、不改注册：tool_call 里的 ctx.tools.execute 仍能解析到按需工具。
  try {
    const tools = ctx.tools;
    const projected = function (scope) {
      const list = rawGetAll(scope);
      if (!Array.isArray(list) || !list.length) return list;
      if (!scope || typeof scope !== 'object' || !('id' in scope)) return list;
      const st = readState();
      const stAgent = agentStates.get(scope);
      const preset = stAgent ? stAgent.scope : 'global';
      const needMeta = scopeHasOndemand(scope, preset);
      const out = [];
      for (const t of list) {
        const name = t && t.name;
        if (!name) continue;
        if (META_TOOLS.has(name)) { if (needMeta) out.push(t); continue; }
        if (modeOf(st, preset, name) === 'enabled') out.push(t);
      }
      return out;
    };
    Object.defineProperty(tools, 'getAll', { value: projected, configurable: true, writable: true });
    const d = Object.getOwnPropertyDescriptor(tools, 'getAll');
    debugLog('admission installed=' + Boolean(d && d.value === projected));
    ctx.effect(() => () => { try { delete tools.getAll; } catch { /* ignore */ } });
  } catch (e) { debugLog('admission failed: ' + (e && e.message)); }
}

export const name = 'tool-set';