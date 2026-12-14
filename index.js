// dsh-tool-set Host：三态引擎（启用/按需/禁用）+ tool_info 物化 + 按需目录 + 设置面板数据源。
// 生效范围模型见 docs/adr/0002-two-level-effective-scope.md；物化机制见 docs/adr/0001-on-demand-materialization.md。
import z from '@deepseek-ai/schemastery';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
/* ---------- Host i18n：注入给模型/用户的文案跟随 DSH 界面语言 ---------- */
// 语言来源：Client 启动/切换语言时 POST /tool-set/lang（DSH locale active id，如 zh-CN / en / ja）；Host 落盘兜底。
const HOST_LANG_FILE = path.join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh', 'dsh-tool-set-lang.json');
const HOST_I18N = {
  zh: {
    catTitle: '# 按需条目（dsh-tool-set）',
    catLede: '以下条目的完整说明已给出，但参数 schema 未注入。需要调用时先 tool_info(name) 读取参数 schema；读取后即物化，本会话内恢复原生可调用。',
    catHeading: '## 按需',
    groupSys: 'DSH 内置工具', groupSkills: '技能 Skills',
    noDesc: '{name}：（该条目未提供说明）', summaryFallback: '{name}：按需时注入完整说明原文',
    infoDesc: '读取按需条目的参数 schema（技能为正文节选）；首次读取即物化，本会话内该条目恢复原生可调用。name 取自按需目录。',
    infoNameDesc: '按需目录中的工具或技能名称。',
    notFound: '未找到 {name}。', schemaTitle: '## 参数 schema',
    materializedTool: '已物化：本会话内可直接调用 {name}（说明见按需目录）。',
    skillTitle: '# 技能 {name}', skillBody: '## 正文（节选）',
    materializedSkill: '已物化：本会话内可用 skill 工具加载 {name}。', emptyName: '(空)',
    denyDisabled: '技能 {name} 在当前范围被禁用（dsh-tool-set）。',
    denyOndemandReason: '技能 {name} 为按需：先调用 tool_info 读取其说明（读取后本会话内可加载）。',
    denyOndemandMessage: '技能 {name} 为按需：先调用 tool_info 读取其说明。',
    dlgExportTitle: '导出工具控制配置', dlgImportTitle: '导入工具控制配置',
    dlgJsonFilter: 'JSON 文件 (*.json)|*.json|所有文件 (*.*)|*.*', dlgAllFiles: '所有文件',
    errBadJson: '不是合法 JSON',
    errNoLatest: 'Downloads 里没有 dsh-tool-set-*.json（也兼容旧的 dsh-tool-control-*），先把导出文件放进去',
    errReadFail: '读取 {file} 失败：{err}', errParseFail: '读取或解析失败：{err}', presetPrefix: '预设:',
  },
  en: {
    catTitle: '# On-demand items (dsh-tool-set)',
    catLede: 'The full descriptions of the items below are provided, but their parameter schemas are not injected. Before calling one, use tool_info(name) to read its parameter schema; reading it materializes the item, and it becomes natively callable for this session.',
    catHeading: '## On-demand',
    groupSys: 'DSH built-in tools', groupSkills: 'Skills',
    noDesc: '{name}: (no description provided)', summaryFallback: '{name}: injects the full description on demand',
    infoDesc: 'Read the parameter schema of an on-demand item (for skills, an excerpt of the body); the first read materializes it and restores native callability in this session. name comes from the on-demand catalog.',
    infoNameDesc: 'Name of a tool or skill in the on-demand catalog.',
    notFound: 'Not found: {name}.', schemaTitle: '## Parameter schema',
    materializedTool: 'Materialized: you can call {name} directly in this session (description in the on-demand catalog).',
    skillTitle: '# Skill {name}', skillBody: '## Body (excerpt)',
    materializedSkill: 'Materialized: you can load {name} with the skill tool in this session.', emptyName: '(empty)',
    denyDisabled: 'Skill {name} is disabled in the current scope (dsh-tool-set).',
    denyOndemandReason: 'Skill {name} is on-demand: call tool_info first to read its description (then it can be loaded in this session).',
    denyOndemandMessage: 'Skill {name} is on-demand: call tool_info first to read its description.',
    dlgExportTitle: 'Export tool control config', dlgImportTitle: 'Import tool control config',
    dlgJsonFilter: 'JSON files (*.json)|*.json|All files (*.*)|*.*', dlgAllFiles: 'All files',
    errBadJson: 'Invalid JSON',
    errNoLatest: 'No dsh-tool-set-*.json found in Downloads (legacy dsh-tool-control-* also accepted). Put an exported file there first.',
    errReadFail: 'Failed to read {file}: {err}', errParseFail: 'Failed to read or parse: {err}', presetPrefix: 'preset:',
  },
  ja: {
    catTitle: '# オンデマンド項目（dsh-tool-set）',
    catLede: '以下の項目は完全な説明のみを注入し、パラメータ schema は注入していません。呼び出す前に tool_info(name) で schema を読んでください。読むと物化され、このセッション内でネイティブに呼び出せます。',
    catHeading: '## オンデマンド',
    groupSys: 'DSH 組み込みツール', groupSkills: 'スキル',
    noDesc: '{name}：（この項目の説明はありません）', summaryFallback: '{name}：オンデマンド時に完全な説明を注入',
    infoDesc: 'オンデマンド項目のパラメータ schema を読み取ります（スキルは本文の抜粋）。初回読み取りで物化され、このセッション内でネイティブに呼び出せます。name はオンデマンド一覧から取得します。',
    infoNameDesc: 'オンデマンド一覧にあるツールまたはスキル名。',
    notFound: '{name} が見つかりません。', schemaTitle: '## パラメータ schema',
    materializedTool: '物化済み：このセッション内で {name} を直接呼び出せます（説明はオンデマンド一覧）。',
    skillTitle: '# スキル {name}', skillBody: '## 本文（抜粋）',
    materializedSkill: '物化済み：このセッション内で skill ツールから {name} を読み込めます。', emptyName: '（空）',
    denyDisabled: 'スキル {name} は現在の範囲で無効です（dsh-tool-set）。',
    denyOndemandReason: 'スキル {name} はオンデマンドです：先に tool_info で説明を読んでください（読むとこのセッション内で読み込めます）。',
    denyOndemandMessage: 'スキル {name} はオンデマンドです：先に tool_info で説明を読んでください。',
    dlgExportTitle: 'ツール制御設定をエクスポート', dlgImportTitle: 'ツール制御設定をインポート',
    dlgJsonFilter: 'JSON ファイル (*.json)|*.json|すべてのファイル (*.*)|*.*', dlgAllFiles: 'すべてのファイル',
    errBadJson: 'JSON として無効です',
    errNoLatest: 'Downloads に dsh-tool-set-*.json がありません（旧 dsh-tool-control-* も可）。先にエクスポートファイルを置いてください。',
    errReadFail: '{file} の読み込みに失敗：{err}', errParseFail: '読み込みまたは解析に失敗：{err}', presetPrefix: 'プリセット:',
  },
  es: {
    catTitle: '# Elementos bajo demanda (dsh-tool-set)',
    catLede: 'Los elementos siguientes incluyen su descripción completa, pero su esquema de parámetros no se inyecta. Antes de llamar, usa tool_info(name) para leer el esquema; al leerlo se materializa y queda invocable de forma nativa en esta sesión.',
    catHeading: '## Bajo demanda',
    groupSys: 'Herramientas integradas de DSH', groupSkills: 'Habilidades',
    noDesc: '{name}: (sin descripción)', summaryFallback: '{name}: inyecta la descripción completa bajo demanda',
    infoDesc: 'Lee el esquema de parámetros de un elemento bajo demanda (para habilidades, un extracto del cuerpo); la primera lectura lo materializa y lo vuelve invocable de forma nativa en esta sesión. name proviene del catálogo bajo demanda.',
    infoNameDesc: 'Nombre de una herramienta o habilidad del catálogo bajo demanda.',
    notFound: 'No se encontró {name}.', schemaTitle: '## Esquema de parámetros',
    materializedTool: 'Materializado: puedes llamar a {name} directamente en esta sesión (descripción en el catálogo bajo demanda).',
    skillTitle: '# Habilidad {name}', skillBody: '## Cuerpo (extracto)',
    materializedSkill: 'Materializado: puedes cargar {name} con la herramienta skill en esta sesión.', emptyName: '(vacío)',
    denyDisabled: 'La habilidad {name} está desactivada en el ámbito actual (dsh-tool-set).',
    denyOndemandReason: 'La habilidad {name} está bajo demanda: llama primero a tool_info para leer su descripción (después podrá cargarse en esta sesión).',
    denyOndemandMessage: 'La habilidad {name} está bajo demanda: llama primero a tool_info para leer su descripción.',
    dlgExportTitle: 'Exportar configuración de control de herramientas', dlgImportTitle: 'Importar configuración de control de herramientas',
    dlgJsonFilter: 'Archivos JSON (*.json)|*.json|Todos los archivos (*.*)|*.*', dlgAllFiles: 'Todos los archivos',
    errBadJson: 'JSON no válido',
    errNoLatest: 'No hay dsh-tool-set-*.json en Descargas (también se aceptan los antiguos dsh-tool-control-*). Coloca primero un archivo exportado.',
    errReadFail: 'Error al leer {file}: {err}', errParseFail: 'Error al leer o analizar: {err}', presetPrefix: 'preajuste:',
  },
  fr: {
    catTitle: '# Éléments à la demande (dsh-tool-set)',
    catLede: 'Les éléments ci-dessous fournissent leur description complète, mais leur schéma de paramètres n’est pas injecté. Avant d’appeler, utilisez tool_info(name) pour lire le schéma ; la lecture matérialise l’élément, qui devient appelable nativement dans cette session.',
    catHeading: '## À la demande',
    groupSys: 'Outils intégrés DSH', groupSkills: 'Compétences',
    noDesc: '{name} : (aucune description fournie)', summaryFallback: '{name} : injecte la description complète à la demande',
    infoDesc: 'Lit le schéma de paramètres d’un élément à la demande (pour les compétences, un extrait du corps) ; la première lecture le matérialise et le rend appelable nativement dans cette session. name vient du catalogue à la demande.',
    infoNameDesc: 'Nom d’un outil ou d’une compétence du catalogue à la demande.',
    notFound: 'Introuvable : {name}.', schemaTitle: '## Schéma des paramètres',
    materializedTool: 'Matérialisé : vous pouvez appeler {name} directement dans cette session (description dans le catalogue à la demande).',
    skillTitle: '# Compétence {name}', skillBody: '## Corps (extrait)',
    materializedSkill: 'Matérialisé : vous pouvez charger {name} avec l’outil skill dans cette session.', emptyName: '(vide)',
    denyDisabled: 'La compétence {name} est désactivée dans la portée actuelle (dsh-tool-set).',
    denyOndemandReason: 'La compétence {name} est à la demande : appelez d’abord tool_info pour lire sa description (ensuite elle pourra être chargée dans cette session).',
    denyOndemandMessage: 'La compétence {name} est à la demande : appelez d’abord tool_info pour lire sa description.',
    dlgExportTitle: 'Exporter la configuration de contrôle des outils', dlgImportTitle: 'Importer la configuration de contrôle des outils',
    dlgJsonFilter: 'Fichiers JSON (*.json)|*.json|Tous les fichiers (*.*)|*.*', dlgAllFiles: 'Tous les fichiers',
    errBadJson: 'JSON invalide',
    errNoLatest: 'Aucun dsh-tool-set-*.json dans Téléchargements (les anciens dsh-tool-control-* sont aussi acceptés). Placez d’abord un fichier exporté.',
    errReadFail: 'Échec de lecture de {file} : {err}', errParseFail: 'Échec de lecture ou d’analyse : {err}', presetPrefix: 'préréglage :',
  },
  de: {
    catTitle: '# Bei-Bedarf-Einträge (dsh-tool-set)',
    catLede: 'Die folgenden Einträge enthalten ihre vollständige Beschreibung, aber ihr Parameter-Schema wird nicht injiziert. Rufe vor dem Aufruf tool_info(name) auf, um das Schema zu lesen; das Lesen materialisiert den Eintrag, danach ist er in dieser Sitzung nativ aufrufbar.',
    catHeading: '## Bei Bedarf',
    groupSys: 'DSH-integrierte Werkzeuge', groupSkills: 'Skills',
    noDesc: '{name}: (keine Beschreibung vorhanden)', summaryFallback: '{name}: injiziert bei Bedarf die vollständige Beschreibung',
    infoDesc: 'Liest das Parameter-Schema eines Bei-Bedarf-Eintrags (bei Skills einen Auszug des Inhalts); das erste Lesen materialisiert ihn und stellt die native Aufrufbarkeit in dieser Sitzung wieder her. name stammt aus dem Bei-Bedarf-Katalog.',
    infoNameDesc: 'Name eines Werkzeugs oder Skills aus dem Bei-Bedarf-Katalog.',
    notFound: 'Nicht gefunden: {name}.', schemaTitle: '## Parameter-Schema',
    materializedTool: 'Materialisiert: Du kannst {name} in dieser Sitzung direkt aufrufen (Beschreibung im Bei-Bedarf-Katalog).',
    skillTitle: '# Skill {name}', skillBody: '## Inhalt (Auszug)',
    materializedSkill: 'Materialisiert: Du kannst {name} in dieser Sitzung mit dem skill-Werkzeug laden.', emptyName: '(leer)',
    denyDisabled: 'Skill {name} ist im aktuellen Bereich deaktiviert (dsh-tool-set).',
    denyOndemandReason: 'Skill {name} ist bei Bedarf: Rufe zuerst tool_info auf, um die Beschreibung zu lesen (danach kann er in dieser Sitzung geladen werden).',
    denyOndemandMessage: 'Skill {name} ist bei Bedarf: Rufe zuerst tool_info auf, um die Beschreibung zu lesen.',
    dlgExportTitle: 'Werkzeugsteuerungs-Konfiguration exportieren', dlgImportTitle: 'Werkzeugsteuerungs-Konfiguration importieren',
    dlgJsonFilter: 'JSON-Dateien (*.json)|*.json|Alle Dateien (*.*)|*.*', dlgAllFiles: 'Alle Dateien',
    errBadJson: 'Ungültiges JSON',
    errNoLatest: 'Keine dsh-tool-set-*.json in Downloads gefunden (alte dsh-tool-control-* werden auch akzeptiert). Lege zuerst eine exportierte Datei dort ab.',
    errReadFail: 'Lesen von {file} fehlgeschlagen: {err}', errParseFail: 'Lesen oder Parsen fehlgeschlagen: {err}', presetPrefix: 'Preset:',
  },
  ru: {
    catTitle: '# Элементы «по требованию» (dsh-tool-set)',
    catLede: 'Для элементов ниже приведено полное описание, но схема параметров не внедряется. Перед вызовом прочитайте схему через tool_info(name); чтение материализует элемент, и в этой сессии он снова доступен как нативный.',
    catHeading: '## По требованию',
    groupSys: 'Встроенные инструменты DSH', groupSkills: 'Навыки',
    noDesc: '{name}: (описание не указано)', summaryFallback: '{name}: при «по требованию» внедряется полное описание',
    infoDesc: 'Читает схему параметров элемента «по требованию» (для навыков — фрагмент текста); первое чтение материализует его и возвращает нативную вызываемость в этой сессии. name берётся из каталога «по требованию».',
    infoNameDesc: 'Имя инструмента или навыка из каталога «по требованию».',
    notFound: 'Не найдено: {name}.', schemaTitle: '## Схема параметров',
    materializedTool: 'Материализовано: в этой сессии можно напрямую вызывать {name} (описание в каталоге «по требованию»).',
    skillTitle: '# Навык {name}', skillBody: '## Текст (фрагмент)',
    materializedSkill: 'Материализовано: в этой сессии {name} можно загрузить через инструмент skill.', emptyName: '(пусто)',
    denyDisabled: 'Навык {name} отключён в текущей области (dsh-tool-set).',
    denyOndemandReason: 'Навык {name} «по требованию»: сначала вызовите tool_info, чтобы прочитать описание (после этого его можно загрузить в этой сессии).',
    denyOndemandMessage: 'Навык {name} «по требованию»: сначала вызовите tool_info, чтобы прочитать описание.',
    dlgExportTitle: 'Экспорт конфигурации управления инструментами', dlgImportTitle: 'Импорт конфигурации управления инструментами',
    dlgJsonFilter: 'Файлы JSON (*.json)|*.json|Все файлы (*.*)|*.*', dlgAllFiles: 'Все файлы',
    errBadJson: 'Некорректный JSON',
    errNoLatest: 'В Downloads нет dsh-tool-set-*.json (старые dsh-tool-control-* тоже принимаются). Сначала положите туда экспортированный файл.',
    errReadFail: 'Не удалось прочитать {file}: {err}', errParseFail: 'Не удалось прочитать или разобрать: {err}', presetPrefix: 'пресет:',
  },
  pt: {
    catTitle: '# Itens sob demanda (dsh-tool-set)',
    catLede: 'Os itens abaixo trazem a descrição completa, mas o esquema de parâmetros não é injetado. Antes de chamar, use tool_info(name) para ler o esquema; a leitura materializa o item, e ele volta a ser chamável nativamente nesta sessão.',
    catHeading: '## Sob demanda',
    groupSys: 'Ferramentas integradas do DSH', groupSkills: 'Habilidades',
    noDesc: '{name}: (sem descrição)', summaryFallback: '{name}: injeta a descrição completa sob demanda',
    infoDesc: 'Lê o esquema de parâmetros de um item sob demanda (para habilidades, um trecho do corpo); a primeira leitura materializa o item e restaura a chamada nativa nesta sessão. name vem do catálogo sob demanda.',
    infoNameDesc: 'Nome de uma ferramenta ou habilidade do catálogo sob demanda.',
    notFound: 'Não encontrado: {name}.', schemaTitle: '## Esquema de parâmetros',
    materializedTool: 'Materializado: você pode chamar {name} diretamente nesta sessão (descrição no catálogo sob demanda).',
    skillTitle: '# Habilidade {name}', skillBody: '## Corpo (trecho)',
    materializedSkill: 'Materializado: você pode carregar {name} com a ferramenta skill nesta sessão.', emptyName: '(vazio)',
    denyDisabled: 'A habilidade {name} está desativada no escopo atual (dsh-tool-set).',
    denyOndemandReason: 'A habilidade {name} está sob demanda: chame tool_info primeiro para ler a descrição (depois ela pode ser carregada nesta sessão).',
    denyOndemandMessage: 'A habilidade {name} está sob demanda: chame tool_info primeiro para ler a descrição.',
    dlgExportTitle: 'Exportar configuração de controle de ferramentas', dlgImportTitle: 'Importar configuração de controle de ferramentas',
    dlgJsonFilter: 'Arquivos JSON (*.json)|*.json|Todos os arquivos (*.*)|*.*', dlgAllFiles: 'Todos os arquivos',
    errBadJson: 'JSON inválido',
    errNoLatest: 'Não há dsh-tool-set-*.json em Downloads (os antigos dsh-tool-control-* também são aceitos). Coloque primeiro um arquivo exportado.',
    errReadFail: 'Falha ao ler {file}: {err}', errParseFail: 'Falha ao ler ou analisar: {err}', presetPrefix: 'predefinição:',
  },
};
let hostLang = '';
const normLang = (raw) => {
  const x = String(raw || '').toLowerCase().replace(/_/g, '-');
  if (!x) return '';
  const base = x.split('-')[0];
  if (base === 'zh') return 'zh';
  return HOST_I18N[base] ? base : 'en';
};
const loadHostLang = () => {
  if (hostLang) return hostLang;
  try {
    const v = JSON.parse(fs.readFileSync(HOST_LANG_FILE, 'utf8'));
    const l = normLang(v && v.lang);
    if (l) { hostLang = l; return hostLang; }
  } catch { /* ignore */ }
  hostLang = 'en';
  return hostLang;
};
const setHostLang = (raw) => {
  const l = normLang(raw) || 'en';
  hostLang = l;
  try { fs.mkdirSync(path.dirname(HOST_LANG_FILE), { recursive: true }); fs.writeFileSync(HOST_LANG_FILE, JSON.stringify({ lang: l }), 'utf8'); } catch { /* ignore */ }
  return l;
};
const ht = (key, vars) => {
  const dict = HOST_I18N[loadHostLang()] || HOST_I18N.en;
  let s = dict[key] != null ? dict[key] : (HOST_I18N.en[key] != null ? HOST_I18N.en[key] : key);
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(String(vars[k]));
  return s;
};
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
const LOG_PATH = 'D:\\Work\\Agent\\My-Project\\dsh-tool-set\\debug.log';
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
function estTokens(desc, name) {
  const len = String(desc || '').length || String(name || '').length + 40;
  return Math.max(120, Math.round(len / 2.5));
}
// 面板行展示用的一句摘要（仅 UI 展示，不参与任何注入）。
function defaultSummary(name, desc) {
  const first = String(desc || '').split(/[\n。]/)[0].trim();
  if (!first) return ht('summaryFallback', { name });
  return first.length > 28 ? first.slice(0, 28) + '…' : first;
}
// 按需目录实际注入的文本：用户自定义优先；否则完整说明原文，不做任何截断。
function injectText(name, desc, custom) {
  const c = String(custom || '').trim();
  if (c) return c;
  const d = String(desc || '').trim();
  return d || ht('noDesc', { name });
}
// 参数 schema 的字符量（用于面板估算；schema 不注入上下文，由 tool_info 现取）。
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
      if (m === 'ondemand' && !state.materialized.has(it.full) && !state.skillAllow.has(it.full)) {
        ondemand.push({ group: g.label, name: it.name, text: injectText(it.name, it.description, sum[it.full]) });
      }
    }
    if (!ondemand.length) return '';
    const lines = [
      ht('catTitle'),
      ht('catLede'),
      ht('catHeading'),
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
        // 原生技能目录（<available_skills>）只留「启用」项：
        // 禁用的一律不出现；按需的已由 tool-set-catalog（system prompt）注入简介，
        // 这里再从 <available_skills> 摘掉，避免同一份简介进两次上下文；启用项走 DSH 原生，不干涉。
        const stNow = readState();
        const offSkill = (name) => {
          const m = modeOf(stNow, state.scope, name);
          if (m === 'ondemand') return !state.skillAllow.has(name);
          return m === 'disabled';
        };
        // 条目起始行：- / * 开头，名字可带反引号，后接冒号（兼容 "- name: desc" 与 "- `name`: desc"）。
        const START_RE = /^\s*[-*]\s+(`?)([^`\s:：]+)\1\s*[:：]?/;
        let changed = false;
        const messages = [];
        for (const msg of decision.messages) {
          const src = msg && msg.source;
          if (!src || src.kind !== 'skill-catalog' || !Array.isArray(src.entries)) { messages.push(msg); continue; }
          const banned = new Set(src.entries.filter((e) => e && offSkill(e.name)).map((e) => e.name));
          if (!banned.size) { messages.push(msg); continue; }
          changed = true;
          const keptEntries = src.entries.filter((e) => !banned.has(e.name));
          if (!keptEntries.length) { debugLog('skill catalog: dropped whole message (' + banned.size + ' hidden)'); continue; }
          const blocks = Array.isArray(msg.content) ? msg.content : [];
          let hidLines = 0;
          const nextBlocks = blocks.map((b) => {
            if (!b || b.type !== 'text' || typeof b.text !== 'string') return b;
            const out = [];
            let dropping = false;
            for (const ln of b.text.split('\n')) {
              if (/^\s*[-*]\s+\S/.test(ln)) {
                const hit = START_RE.exec(ln);
                dropping = !!(hit && banned.has(hit[2]));
              } else if (/^\s*$/.test(ln) || /^\s*</.test(ln)) {
                dropping = false; // 空行或 <available_skills> 标签行：结束当前条目块
              }
              // 非条目起始的非空行 = 上一块的续行，沿用 dropping
              if (dropping) { hidLines++; continue; }
              out.push(ln);
            }
            return { ...b, text: out.join('\n') };
          });
          debugLog('skill catalog: hid ' + banned.size + ' skill(s), ' + hidLines + ' line(s) (disabled / on-demand)');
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
              const dmsg = ht('denyDisabled', { name: skillName });
              return { kind: 'deny', reason: dmsg, message: dmsg };
            }
            if (m === 'ondemand' && !st.skillAllow.has(skillName)) {
              return { kind: 'deny', reason: ht('denyOndemandReason', { name: skillName }), message: ht('denyOndemandMessage', { name: skillName }) };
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
    description: ht('infoDesc'),
    parameters: {
      name: { type: 'string', required: true, description: ht('infoNameDesc') },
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
          return { text: ht('notFound', { name }) };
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
        return { text: `# ${name}\n\n${ht('schemaTitle')}\n\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`\n\n${ht('materializedTool', { name })}` };
      }
      let sk = null;
      try { sk = await ctx.skills.get(name, state && state.skillKey ? { scope: state.skillKey } : {}); } catch { /* ignore */ }
      if (sk) {
        if (state) { state.skillAllow.add(name); state.materialized.add(name); try { await state.applyShadow?.(); } catch { /* ignore */ } }
        const body = String(sk.content || '').slice(0, 1500);
        return { text: `${ht('skillTitle', { name })}\n\n${sk.description || ''}\n\n${ht('skillBody')}\n\n${body}\n\n${ht('materializedSkill', { name })}` };
      }
      return { text: ht('notFound', { name: name || ht('emptyName') }) };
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