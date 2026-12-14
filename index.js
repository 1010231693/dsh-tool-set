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
    odPrefix: '[按需] ',
    odNote: '工具定义或技能目录中带 [按需] 标记的条目：只有说明，参数 schema / 技能正文未注入。需要调用时先 tool_info("<名字>") 读取；读取后即物化，本会话内恢复原生可调用。',
    groupSys: 'DSH 内置工具', groupSkills: '技能 Skills',
    noDesc: '{name}：（该条目未提供说明）', summaryFallback: '{name}：按需时把完整说明写进工具定义',
    infoDesc: '读取按需条目的参数 schema（技能为正文节选）；首次读取即物化，本会话内该条目恢复原生可调用。name 取自工具定义或技能目录。',
    infoNameDesc: '按需条目的工具名或技能名。',
    notFound: '未找到 {name}。', schemaTitle: '## 参数 schema',
    materializedTool: '已物化：本会话内可直接调用 {name}（说明见其工具定义）。',
    skillTitle: '# 技能 {name}', skillBody: '## 正文（节选）',
    materializedSkill: '已物化：本会话内可用 skill 工具加载 {name}。', emptyName: '(空)',
    denyDisabled: '技能 {name} 在当前范围被禁用（dsh-tool-set）。',
    denyOndemandReason: '技能 {name} 为按需：先调用 tool_info 读取其说明（读取后本会话内可加载）。',
    denyOndemandTool: '工具 {name} 为按需：先调用 tool_info("{name}") 读取参数 schema（读取后本会话内可调用）。',
    denyOndemandMessage: '技能 {name} 为按需：先调用 tool_info 读取其说明。',
    dlgExportTitle: '导出工具控制配置', dlgImportTitle: '导入工具控制配置',
    dlgJsonFilter: 'JSON 文件 (*.json)|*.json|所有文件 (*.*)|*.*', dlgAllFiles: '所有文件',
    errBadJson: '不是合法 JSON',
    errNoLatest: 'Downloads 里没有 dsh-tool-set-*.json（也兼容旧的 dsh-tool-control-*），先把导出文件放进去',
    errReadFail: '读取 {file} 失败：{err}', errParseFail: '读取或解析失败：{err}', presetPrefix: '预设:',
  },
  en: {
    odPrefix: '[on-demand] ',
    odNote: 'Items marked [on-demand] in tool definitions or the skill catalog show their description only; the parameter schema / skill body is not injected. Before calling one, read it with tool_info("<name>"); reading materializes it and restores native callability for this session.',
    groupSys: 'DSH built-in tools', groupSkills: 'Skills',
    noDesc: '{name}: (no description provided)', summaryFallback: '{name}: writes the full description into the tool definition on demand',
    infoDesc: 'Read the parameter schema of an on-demand item (for skills, an excerpt of the body); the first read materializes it and restores native callability in this session. name comes from the tool definitions or the skill catalog.',
    infoNameDesc: 'Name of an on-demand tool or skill.',
    notFound: 'Not found: {name}.', schemaTitle: '## Parameter schema',
    materializedTool: 'Materialized: you can call {name} directly in this session (description in its tool definition).',
    skillTitle: '# Skill {name}', skillBody: '## Body (excerpt)',
    materializedSkill: 'Materialized: you can load {name} with the skill tool in this session.', emptyName: '(empty)',
    denyDisabled: 'Skill {name} is disabled in the current scope (dsh-tool-set).',
    denyOndemandReason: 'Skill {name} is on-demand: call tool_info first to read its description (then it can be loaded in this session).',
    denyOndemandTool: 'Tool {name} is on-demand: call tool_info("{name}") first to read its parameter schema (then it becomes callable in this session).',
    denyOndemandMessage: 'Skill {name} is on-demand: call tool_info first to read its description.',
    dlgExportTitle: 'Export tool control config', dlgImportTitle: 'Import tool control config',
    dlgJsonFilter: 'JSON files (*.json)|*.json|All files (*.*)|*.*', dlgAllFiles: 'All files',
    errBadJson: 'Invalid JSON',
    errNoLatest: 'No dsh-tool-set-*.json found in Downloads (legacy dsh-tool-control-* also accepted). Put an exported file there first.',
    errReadFail: 'Failed to read {file}: {err}', errParseFail: 'Failed to read or parse: {err}', presetPrefix: 'preset:',
  },
  ja: {
    odPrefix: '［オンデマンド］',
    odNote: 'ツール定義またはスキル一覧で［オンデマンド］と付いた項目は説明のみで、パラメータ schema / スキル本文は注入されていません。呼び出す前に tool_info("<名前>") で読んでください。読むと物化され、このセッション内でネイティブに呼び出せます。',
    groupSys: 'DSH 組み込みツール', groupSkills: 'スキル',
    noDesc: '{name}：（この項目の説明はありません）', summaryFallback: '{name}：オンデマンド時に完全な説明を注入',
    infoDesc: 'オンデマンド項目のパラメータ schema を読み取ります（スキルは本文の抜粋）。初回読み取りで物化され、このセッション内でネイティブに呼び出せます。name はツール定義かスキル一覧から取得します。',
    infoNameDesc: 'オンデマンド項目のツール名またはスキル名。',
    notFound: '{name} が見つかりません。', schemaTitle: '## パラメータ schema',
    materializedTool: '物化済み：このセッション内で {name} を直接呼び出せます（説明はツール定義）。',
    skillTitle: '# スキル {name}', skillBody: '## 本文（抜粋）',
    materializedSkill: '物化済み：このセッション内で skill ツールから {name} を読み込めます。', emptyName: '（空）',
    denyDisabled: 'スキル {name} は現在の範囲で無効です（dsh-tool-set）。',
    denyOndemandReason: 'スキル {name} はオンデマンドです：先に tool_info で説明を読んでください（読むとこのセッション内で読み込めます）。',
    denyOndemandTool: 'ツール {name} はオンデマンドです：先に tool_info("{name}") でパラメータ schema を読んでください（読むとこのセッション内で呼び出せます）。',
    denyOndemandMessage: 'スキル {name} はオンデマンドです：先に tool_info で説明を読んでください。',
    dlgExportTitle: 'ツール制御設定をエクスポート', dlgImportTitle: 'ツール制御設定をインポート',
    dlgJsonFilter: 'JSON ファイル (*.json)|*.json|すべてのファイル (*.*)|*.*', dlgAllFiles: 'すべてのファイル',
    errBadJson: 'JSON として無効です',
    errNoLatest: 'Downloads に dsh-tool-set-*.json がありません（旧 dsh-tool-control-* も可）。先にエクスポートファイルを置いてください。',
    errReadFail: '{file} の読み込みに失敗：{err}', errParseFail: '読み込みまたは解析に失敗：{err}', presetPrefix: 'プリセット:',
  },
  es: {
    odPrefix: '[bajo demanda] ',
    odNote: 'Los elementos marcados [bajo demanda] en las definiciones de herramientas o el catálogo de habilidades solo muestran su descripción; el esquema de parámetros / cuerpo de la habilidad no se inyecta. Antes de llamar, léelo con tool_info("<nombre>"); al leerlo se materializa y vuelve a ser invocable de forma nativa en esta sesión.',
    groupSys: 'Herramientas integradas de DSH', groupSkills: 'Habilidades',
    noDesc: '{name}: (sin descripción)', summaryFallback: '{name}: inyecta la descripción completa bajo demanda',
    infoDesc: 'Lee el esquema de parámetros de un elemento bajo demanda (para habilidades, un extracto del cuerpo); la primera lectura lo materializa y lo vuelve invocable de forma nativa en esta sesión. name proviene de las definiciones de herramientas o del catálogo de habilidades.',
    infoNameDesc: 'Nombre de una herramienta o habilidad bajo demanda.',
    notFound: 'No se encontró {name}.', schemaTitle: '## Esquema de parámetros',
    materializedTool: 'Materializado: puedes llamar a {name} directamente en esta sesión (descripción en su definición de herramienta).',
    skillTitle: '# Habilidad {name}', skillBody: '## Cuerpo (extracto)',
    materializedSkill: 'Materializado: puedes cargar {name} con la herramienta skill en esta sesión.', emptyName: '(vacío)',
    denyDisabled: 'La habilidad {name} está desactivada en el ámbito actual (dsh-tool-set).',
    denyOndemandReason: 'La habilidad {name} está bajo demanda: llama primero a tool_info para leer su descripción (después podrá cargarse en esta sesión).',
    denyOndemandTool: 'La herramienta {name} está bajo demanda: llama primero a tool_info("{name}") para leer su esquema de parámetros (después podrá invocarse en esta sesión).',
    denyOndemandMessage: 'La habilidad {name} está bajo demanda: llama primero a tool_info para leer su descripción.',
    dlgExportTitle: 'Exportar configuración de control de herramientas', dlgImportTitle: 'Importar configuración de control de herramientas',
    dlgJsonFilter: 'Archivos JSON (*.json)|*.json|Todos los archivos (*.*)|*.*', dlgAllFiles: 'Todos los archivos',
    errBadJson: 'JSON no válido',
    errNoLatest: 'No hay dsh-tool-set-*.json en Descargas (también se aceptan los antiguos dsh-tool-control-*). Coloca primero un archivo exportado.',
    errReadFail: 'Error al leer {file}: {err}', errParseFail: 'Error al leer o analizar: {err}', presetPrefix: 'preajuste:',
  },
  fr: {
    odPrefix: '[à la demande] ',
    odNote: 'Les éléments marqués [à la demande] dans les définitions d’outils ou le catalogue de compétences n’affichent que leur description ; le schéma des paramètres / le corps de la compétence n’est pas injecté. Avant d’appeler, lisez-le avec tool_info("<nom>") ; la lecture le matérialise et rétablit l’appel natif dans cette session.',
    groupSys: 'Outils intégrés DSH', groupSkills: 'Compétences',
    noDesc: '{name} : (aucune description fournie)', summaryFallback: '{name} : injecte la description complète à la demande',
    infoDesc: 'Lit le schéma de paramètres d’un élément à la demande (pour les compétences, un extrait du corps) ; la première lecture le matérialise et le rend appelable nativement dans cette session. name vient des définitions d’outils ou du catalogue de compétences.',
    infoNameDesc: 'Nom d’un outil ou d’une compétence à la demande.',
    notFound: 'Introuvable : {name}.', schemaTitle: '## Schéma des paramètres',
    materializedTool: 'Matérialisé : vous pouvez appeler {name} directement dans cette session (description dans sa définition d’outil).',
    skillTitle: '# Compétence {name}', skillBody: '## Corps (extrait)',
    materializedSkill: 'Matérialisé : vous pouvez charger {name} avec l’outil skill dans cette session.', emptyName: '(vide)',
    denyDisabled: 'La compétence {name} est désactivée dans la portée actuelle (dsh-tool-set).',
    denyOndemandReason: 'La compétence {name} est à la demande : appelez d’abord tool_info pour lire sa description (ensuite elle pourra être chargée dans cette session).',
    denyOndemandTool: 'L’outil {name} est à la demande : appelez d’abord tool_info("{name}") pour lire son schéma de paramètres (ensuite il sera appelable dans cette session).',
    denyOndemandMessage: 'La compétence {name} est à la demande : appelez d’abord tool_info pour lire sa description.',
    dlgExportTitle: 'Exporter la configuration de contrôle des outils', dlgImportTitle: 'Importer la configuration de contrôle des outils',
    dlgJsonFilter: 'Fichiers JSON (*.json)|*.json|Tous les fichiers (*.*)|*.*', dlgAllFiles: 'Tous les fichiers',
    errBadJson: 'JSON invalide',
    errNoLatest: 'Aucun dsh-tool-set-*.json dans Téléchargements (les anciens dsh-tool-control-* sont aussi acceptés). Placez d’abord un fichier exporté.',
    errReadFail: 'Échec de lecture de {file} : {err}', errParseFail: 'Échec de lecture ou d’analyse : {err}', presetPrefix: 'préréglage :',
  },
  de: {
    odPrefix: '[bei Bedarf] ',
    odNote: 'Einträge mit [bei Bedarf] in Werkzeugdefinitionen oder im Skill-Katalog zeigen nur ihre Beschreibung; das Parameter-Schema / der Skill-Text wird nicht injiziert. Lies den Eintrag vor dem Aufruf mit tool_info("<Name>"); das Lesen materialisiert ihn und stellt die native Aufrufbarkeit in dieser Sitzung wieder her.',
    groupSys: 'DSH-integrierte Werkzeuge', groupSkills: 'Skills',
    noDesc: '{name}: (keine Beschreibung vorhanden)', summaryFallback: '{name}: injiziert bei Bedarf die vollständige Beschreibung',
    infoDesc: 'Liest das Parameter-Schema eines Bei-Bedarf-Eintrags (bei Skills einen Auszug des Inhalts); das erste Lesen materialisiert ihn und stellt die native Aufrufbarkeit in dieser Sitzung wieder her. name stammt aus den Werkzeugdefinitionen oder dem Skill-Katalog.',
    infoNameDesc: 'Name eines Werkzeugs oder Skills bei Bedarf.',
    notFound: 'Nicht gefunden: {name}.', schemaTitle: '## Parameter-Schema',
    materializedTool: 'Materialisiert: Du kannst {name} in dieser Sitzung direkt aufrufen (Beschreibung in seiner Werkzeugdefinition).',
    skillTitle: '# Skill {name}', skillBody: '## Inhalt (Auszug)',
    materializedSkill: 'Materialisiert: Du kannst {name} in dieser Sitzung mit dem skill-Werkzeug laden.', emptyName: '(leer)',
    denyDisabled: 'Skill {name} ist im aktuellen Bereich deaktiviert (dsh-tool-set).',
    denyOndemandReason: 'Skill {name} ist bei Bedarf: Rufe zuerst tool_info auf, um die Beschreibung zu lesen (danach kann er in dieser Sitzung geladen werden).',
    denyOndemandTool: 'Werkzeug {name} ist bei Bedarf: Rufe zuerst tool_info("{name}") auf, um das Parameter-Schema zu lesen (danach ist es in dieser Sitzung aufrufbar).',
    denyOndemandMessage: 'Skill {name} ist bei Bedarf: Rufe zuerst tool_info auf, um die Beschreibung zu lesen.',
    dlgExportTitle: 'Werkzeugsteuerungs-Konfiguration exportieren', dlgImportTitle: 'Werkzeugsteuerungs-Konfiguration importieren',
    dlgJsonFilter: 'JSON-Dateien (*.json)|*.json|Alle Dateien (*.*)|*.*', dlgAllFiles: 'Alle Dateien',
    errBadJson: 'Ungültiges JSON',
    errNoLatest: 'Keine dsh-tool-set-*.json in Downloads gefunden (alte dsh-tool-control-* werden auch akzeptiert). Lege zuerst eine exportierte Datei dort ab.',
    errReadFail: 'Lesen von {file} fehlgeschlagen: {err}', errParseFail: 'Lesen oder Parsen fehlgeschlagen: {err}', presetPrefix: 'Preset:',
  },
  ru: {
    odPrefix: '[по требованию] ',
    odNote: 'Элементы с пометкой [по требованию] в определениях инструментов или каталоге навыков содержат только описание; схема параметров / текст навыка не внедряются. Перед вызовом прочитайте его через tool_info("<имя>"); чтение материализует элемент, и в этой сессии он снова доступен как нативный.',
    groupSys: 'Встроенные инструменты DSH', groupSkills: 'Навыки',
    noDesc: '{name}: (описание не указано)', summaryFallback: '{name}: при «по требованию» внедряется полное описание',
    infoDesc: 'Читает схему параметров элемента «по требованию» (для навыков — фрагмент текста); первое чтение материализует его и возвращает нативную вызываемость в этой сессии. name берётся из определений инструментов или каталога навыков.',
    infoNameDesc: 'Имя инструмента или навыка «по требованию».',
    notFound: 'Не найдено: {name}.', schemaTitle: '## Схема параметров',
    materializedTool: 'Материализовано: в этой сессии можно напрямую вызывать {name} (описание в его определении).',
    skillTitle: '# Навык {name}', skillBody: '## Текст (фрагмент)',
    materializedSkill: 'Материализовано: в этой сессии {name} можно загрузить через инструмент skill.', emptyName: '(пусто)',
    denyDisabled: 'Навык {name} отключён в текущей области (dsh-tool-set).',
    denyOndemandReason: 'Навык {name} «по требованию»: сначала вызовите tool_info, чтобы прочитать описание (после этого его можно загрузить в этой сессии).',
    denyOndemandTool: 'Инструмент {name} «по требованию»: сначала вызовите tool_info("{name}"), чтобы прочитать схему параметров (после этого он будет доступен в этой сессии).',
    denyOndemandMessage: 'Навык {name} «по требованию»: сначала вызовите tool_info, чтобы прочитать описание.',
    dlgExportTitle: 'Экспорт конфигурации управления инструментами', dlgImportTitle: 'Импорт конфигурации управления инструментами',
    dlgJsonFilter: 'Файлы JSON (*.json)|*.json|Все файлы (*.*)|*.*', dlgAllFiles: 'Все файлы',
    errBadJson: 'Некорректный JSON',
    errNoLatest: 'В Downloads нет dsh-tool-set-*.json (старые dsh-tool-control-* тоже принимаются). Сначала положите туда экспортированный файл.',
    errReadFail: 'Не удалось прочитать {file}: {err}', errParseFail: 'Не удалось прочитать или разобрать: {err}', presetPrefix: 'пресет:',
  },
  pt: {
    odPrefix: '[sob demanda] ',
    odNote: 'Itens marcados [sob demanda] nas definições de ferramentas ou no catálogo de habilidades mostram apenas a descrição; o esquema de parâmetros / corpo da habilidade não é injetado. Antes de chamar, leia-o com tool_info("<nome>"); a leitura materializa o item e o torna chamável nativamente nesta sessão.',
    groupSys: 'Ferramentas integradas do DSH', groupSkills: 'Habilidades',
    noDesc: '{name}: (sem descrição)', summaryFallback: '{name}: injeta a descrição completa sob demanda',
    infoDesc: 'Lê o esquema de parâmetros de um item sob demanda (para habilidades, um trecho do corpo); a primeira leitura materializa o item e restaura a chamada nativa nesta sessão. name vem das definições de ferramentas ou do catálogo de habilidades.',
    infoNameDesc: 'Nome de uma ferramenta ou habilidade sob demanda.',
    notFound: 'Não encontrado: {name}.', schemaTitle: '## Esquema de parâmetros',
    materializedTool: 'Materializado: você pode chamar {name} diretamente nesta sessão (descrição na sua definição de ferramenta).',
    skillTitle: '# Habilidade {name}', skillBody: '## Corpo (trecho)',
    materializedSkill: 'Materializado: você pode carregar {name} com a ferramenta skill nesta sessão.', emptyName: '(vazio)',
    denyDisabled: 'A habilidade {name} está desativada no escopo atual (dsh-tool-set).',
    denyOndemandReason: 'A habilidade {name} está sob demanda: chame tool_info primeiro para ler a descrição (depois ela pode ser carregada nesta sessão).',
    denyOndemandTool: 'A ferramenta {name} está sob demanda: chame tool_info("{name}") primeiro para ler o esquema de parâmetros (depois ela fica chamável nesta sessão).',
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
// 按需态注入工具定义的文本：用户自定义说明优先；否则该条目 description 原文，不做截断。
// 插件不替 MCP 工具编简介——说明文本由各工具自己提供，只决定「注入哪一部分」。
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
    // 面板展示与估算用的条目清单（brief 等字段仅 UI 使用，不参与注入）。
    const sumAll = readSummaries();
    const withVis = (items) => items.map((it) => {
      return {
        ...it,
        summary: defaultSummary(it.name, it.description),
        visibility: Object.fromEntries(presets.map((p) => [p.id, perPreset[p.id] ? (perPreset[p.id].tools || perPreset[p.id].skills).has(it.full) : true])),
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

  /* ---------- 按需：改写工具定义（说明进 description，schema 剥离） ---------- */
  // DSH 发给模型的「工具定义」只有 name / description / parameters（见 dsh-tools 的
  // projectToolSchema()）。因此按需态不再往系统提示词写一节目录，而是把说明直接写进该
  // 工具自己的 description：模型在工具列表里就看见它做什么，只是没有参数 schema。
  // 禁用条目仍然整条从工具声明里摘掉（投影里做）。
  const OD_PARAMETERS = Object.freeze({ type: 'object', properties: {} });
  const ondemandDefinition = (def, name, custom) => ({
    ...def,
    // 只加一个短标记；「怎么用」的说明只在系统提示词注入一次（见 odNote section），
    // 不在每个工具定义里重复——26 个 MCP 工具重复一句就是 2.6K 字符。
    description: ht('odPrefix') + injectText(name, def.description, custom),
    parameters: OD_PARAMETERS,
  });

  /* ---------- 每 agent 装配 ---------- */
  const setupAgent = (agent) => {
    const pctx = agent.ctx;
    let initialPreset = null;
    try { initialPreset = currentPresetId(agent); } catch { /* ignore */ }
    const scope = initialPreset ?? 'global';
    const state = {
      agent, scope, materialized: new Set(), skillAllow: new Set(),
      hidden: new Set(), restrictDispose: null, skillModes: null,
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
    // 当前 scope 下是否存在按需条目：没有就不注入那句入口说明。
    const hasOndemand = () => {
      try {
        const st = readState();
        const scopeSt = (st.presets || {})[state.scope] || {};
        const names = new Set([...Object.keys(st.global || {}), ...Object.keys(scopeSt)]);
        for (const n of names) if (modeOf(st, state.scope, n) === 'ondemand') return true;
        return false;
      } catch { return false; }
    };
    // 说明不再走系统提示词；只留一句「[按需] 标记怎么用」，全篇注入一次（有按需条目时才注入）。
    try {
      pctx.systemPrompt.section({ name: 'tool-set-od-note', order: 800, text: () => hasOndemand() ? ht('odNote') : '' });
      debugLog('scope ready=' + scope + ' (od note section registered)');
    } catch (e) { debugLog('od note section FAILED: ' + (e && e.message)); }
    // 禁用工具的 tool:* 使用指引也一并撤掉：只留名字清单反而诱导模型去核对。
    try {
      pctx.on('system-prompt/assemble', async (assembly, _context, next) => {
        const resolved = await next();
        if (!resolved || !Array.isArray(resolved.sections)) return resolved;
        const st2 = readState();
        // 生效态必须按本 agent 的范围解析（预设覆盖 → 全局 → 原生基线）。
        // 只看全局层会漏掉「预设页里全部禁用」的情况，导致 mcp:<server> 简介继续注入。
        const off = (n) => modeOf(st2, state.scope, n) === 'disabled';
        const names = resolved.sections.map((s) => String((s && s.name) || ''));
        // 某 MCP 服务的工具全被禁用时，连它的服务简介一起撤掉。
        // 清单必须来自「注册全量」，不能用本 agent 可见的工具：被禁用的已进 restrict 的 deny，
        // 在 rawGetAll(agent) 里根本看不到，用它建表永远查不到这个服务。
        // 三个来源合并（宿主层注册 / 宇宙并集 / 配置里出现过的名字），错过预热也不会漏判。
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
          if (!list || !list.size) return false;
          return [...list].every((n) => off(n));
        };
        const anyServerOn = [...byServer.keys()].some((s) => !serverAllOff(s));
        // 资源服务列表段会把所有 MCP 服务名写成数组。只撤整段不够——部分服务全禁时，
        // 名字还留在数组里。全禁的服务名从这里删掉；列表被删空则整段撤。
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
        // 按需未物化的工具：原生 guidance 段一并撤掉，说明只留在工具定义的 description 里，
        // 避免同一份简介同时进「工具定义」和「系统提示词」（dsh-doc 的 tool-design 明确要求只说一次）。
        const isOd = (n) => modeOf(st2, state.scope, n) === 'ondemand' && !state.materialized.has(n);
        const kept = [];
        for (const s of resolved.sections) {
          const nm = String((s && s.name) || '');
          if (nm.startsWith('tool:')) {
            const tn = nm.slice(5);
            if (!off(tn) && !isOd(tn)) kept.push(s);
            continue;
          }
          if (nm.startsWith('mcp:')) {
            // dsh-mcp-client 注册的服务简介段名是 `mcp:<server>:tools`（tool-loading.ts），
            // 旧代码按 `mcp:<server>` 比对，服务名后面多出的 `:tools` 让判定永远不成立。
            const rest = nm.slice(4);
            const server = rest.endsWith(':tools') ? rest.slice(0, -6) : rest;
            if (!serverAllOff(server)) kept.push(s);
            continue;
          }
          // 资源服务段落列举所有 MCP 服务名：整段撤或按服务名逐一删。
          if (nm === 'mcp-resource-servers') {
            if (byServer.size && !anyServerOn) continue;
            const patched = patchResourceServers(s);
            if (patched) kept.push(patched);
            continue;
          }
          kept.push(s);
        }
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
        // 原生技能目录（<available_skills>）就是技能的「工具定义」：
        // 禁用项整行摘掉；按需项留在原位、描述换成用户自定义说明（未填则原文）+ 短标记；
        // 启用项不干涉。原生因 disable-model-invocation 不列出的按需技能要补一行——
        // 否则面板里改的自定义说明没有任何地方能体现。
        const stNow = readState();
        const sumNow = readSummaries();
        const skillMode = (name) => modeOf(stNow, state.scope, name);
        const hideSkill = (name) => skillMode(name) === 'disabled';
        const tagSkill = (name) => skillMode(name) === 'ondemand' && !state.skillAllow.has(name);
        // 只加同一个短标记；怎么用由系统提示词里的那句统一说明（odNote）。
        const odTag = ' ' + ht('odPrefix').trim();
        // 条目起始行：- / * 开头，名字可带反引号，后接冒号（兼容 "- name: desc" 与 "- `name`: desc"）。
        const START_RE = /^\s*[-*]\s+(`?)([^`\s:：]+)\1\s*[:：]?/;
        const customOf = (name) => String(sumNow[name] || '').trim();
        let changed = false;
        const messages = [];
        for (const msg of decision.messages) {
          const src = msg && msg.source;
          if (!src || src.kind !== 'skill-catalog' || !Array.isArray(src.entries)) { messages.push(msg); continue; }
          const present = new Set(src.entries.map((e) => e && e.name));
          const banned = new Set(src.entries.filter((e) => e && hideSkill(e.name)).map((e) => e.name));
          const tagged = new Set(src.entries.filter((e) => e && !banned.has(e.name) && tagSkill(e.name)).map((e) => e.name));
          // 候选来自配置，而不是 skills.list()：DSH 不把 disable-model-invocation 的技能
          // 列进 list（handoff 就是这种），按 list 挑候选永远补不到它。
          // 逐个用 skills.get() 确认是技能；取不到定义但不是工具（rawGetAll 的工具名）时，
          // 只有用户填了自定义说明才补——避免把工具名混进技能目录。
          const cfgNames = new Set([
            ...Object.keys(stNow.global || {}),
            ...Object.keys((stNow.presets || {})[state.scope] || {}),
          ]);
          const toolNames = new Set();
          try { for (const t of rawGetAll() || []) toolNames.add(t.name); } catch { /* ignore */ }
          const extraText = new Map();
          for (const n of cfgNames) {
            if (present.has(n) || !tagSkill(n)) continue;
            let def = null;
            try { def = await ctx.skills.get(n, state.skillKey ? { scope: state.skillKey } : {}); } catch { def = null; }
            if (!def && toolNames.has(n)) continue;
            const d = customOf(n) || String((def && (def.description || def.whenToUse)) || '');
            if (!def && !d) continue;
            extraText.set(n, d);
          }
          const extra = [...extraText.keys()];
          if (!banned.size && !tagged.size && !extra.length) { messages.push(msg); continue; }
          changed = true;
          if (banned.size) {
            const keptEntries = src.entries.filter((e) => !banned.has(e.name));
            if (!keptEntries.length && !extra.length) { debugLog('skill catalog: dropped whole message (' + banned.size + ' hidden)'); continue; }
          }
          const blocks = Array.isArray(msg.content) ? msg.content : [];
          let hidLines = 0;
          let tagLines = 0;
          let retitled = 0;
          let retitledLines = 0;
          let nextBlocks = blocks.map((b) => {
            if (!b || b.type !== 'text' || typeof b.text !== 'string') return b;
            const out = [];
            let dropping = false;
            let tagging = false;
            let currentName = '';
            for (const ln of b.text.split('\n')) {
              let isStart = false;
              let lineName = '';
              if (/^\s*[-*]\s+\S/.test(ln)) {
                isStart = true;
                const hit = START_RE.exec(ln);
                lineName = hit ? hit[2] : '';
                currentName = lineName;
                dropping = !!lineName && banned.has(lineName);
                tagging = !!lineName && tagged.has(lineName);
              } else if (/^\s*$/.test(ln) || /^\s*</.test(ln)) {
                dropping = false; // 空行或 <available_skills> 标签行：结束当前条目块
                tagging = false;
                currentName = '';
              }
              // 非条目起始的非空行 = 上一块的续行，沿用 dropping
              if (dropping) { hidLines++; continue; }
              // 描述已被自定义说明替换：原描述的续行一并丢掉，避免新旧两段并存。
              if (tagging && !isStart && currentName && customOf(currentName)) { retitledLines++; continue; }
              if (tagging && isStart) {
                const custom = customOf(lineName);
                let line = ln;
                if (custom) {
                  const hit = START_RE.exec(ln);
                  const cut = ln.slice(0, hit.index + hit[0].length);
                  line = (/[:：]\s*$/.test(hit[0]) ? cut.replace(/[:：]\s*$/, ': ') : cut + ': ') + custom;
                  retitled++;
                }
                out.push(line + odTag);
                tagLines++;
                continue;
              }
              out.push(ln);
            }
            return { ...b, text: out.join('\n') };
          });
          // 补条目：插在 </available_skills> 之前；找不到标签就接到最后一个文本块。
          if (extra.length) {
            const lines = extra.map((n) => {
              const d = extraText.get(n) || '';
              return `- \`${n}\`${d ? ': ' + d : ''}${odTag}`;
            });
            let done = false;
            nextBlocks = nextBlocks.map((b) => {
              if (done || !b || b.type !== 'text' || typeof b.text !== 'string') return b;
              if (!b.text.includes('</available_skills>')) return b;
              done = true;
              return { ...b, text: b.text.replace('</available_skills>', lines.join('\n') + '\n</available_skills>') };
            });
            if (!done) {
              for (let i = nextBlocks.length - 1; i >= 0; i -= 1) {
                const b = nextBlocks[i];
                if (b && b.type === 'text' && typeof b.text === 'string') {
                  nextBlocks = nextBlocks.slice();
                  nextBlocks[i] = { ...b, text: b.text.replace(/\s*$/, '') + '\n' + lines.join('\n') + '\n' };
                  break;
                }
              }
            }
          }
          debugLog('skill catalog: hid ' + banned.size + ' disabled / tagged ' + tagLines + ' on-demand, retitled ' + retitled + ', appended ' + extra.length + ', ' + hidLines + ' line(s)');
          messages.push({ ...msg, content: nextBlocks });
        }
        return changed ? { ...decision, messages } : decision;
      }, { prepend: true });
    } catch (e) { debugLog('pre-step hook failed: ' + (e && e.message)); }
    try {
      const visible = rawGetAll(agent) || [];
      const st = readState();
      // 只有「禁用」进 restrict：按需必须保留工具声明（简介就写在它的 description 里），
      // 靠 tools/pre-execute 拦调用、tool_info 物化放行。
      state.hidden = new Set(visible.map((t) => t.name).filter((n) => modeOf(st, state.scope, n) === 'disabled'));
    } catch (e) { console.warn('[tool-set] getAll failed:', e); }
    applyRestrict();
    try {
      // 技能清单必须按「预设作用域」取，否则只能看到全局层的少量技能。
      // 与 universe 构建同一路径：agentPresets.acquireScope(scope) → key。
      // 用 state.scope 而不是创建时的 presetId：用户可能后来切了预设。
      const loadSkillList = async () => {
        let lease = null;
        let key = null;
        const pid = state.scope && state.scope !== 'global' ? state.scope : null;
        if (pid) {
          try { lease = await ctx.agentPresets.acquireScope(pid); key = lease && lease.key; } catch (e) { debugLog('acquireScope failed: ' + (e && e.message)); }
        }
        state.skillKey = key || null;
        try {
          return (await ctx.skills.list(key ? { scope: key } : {})) || [];
        } finally {
          try { if (lease && typeof lease[Symbol.asyncDispose] === 'function') await lease[Symbol.asyncDispose](); } catch { /* ignore */ }
        }
      };
      const refreshSkills = () => loadSkillList().then((list) => {
        const st = readState();
        state.skillModes = Object.fromEntries((list || []).map((s) => [s.name, modeOf(st, state.scope, s.name)]));
        const modes = Object.values(state.skillModes);
        debugLog('skill modes n=' + modes.length + ' nonEnabled=' + modes.filter((m) => m !== 'enabled').length + ' scope=' + state.scope + ' key=' + (state.skillKey ? 'yes' : 'no'));
      }).catch((e) => debugLog('skills.list/modes failed: ' + (e && e.message)));
      state.refreshSkills = refreshSkills;
      refreshSkills();
    } catch { /* ignore */ }
    agentStates.set(agent, state);
  };
  ctx.on('agent/created', (payload) => {
    const agent = payload && payload.agent ? payload.agent : payload;
    if (agent && agent.ctx) setupAgent(agent);
  });
  // 会话尚未开始时用户切换预设（agentPresets.select）会 emit 这个事件。
  // setupAgent 已经在 created 时按 events 读了最新值；这里兜底处理「先建 agent、后切预设」。
  ctx.on('agent-preset/selected', (sessionId, preset) => {
    if (!sessionId || !preset) return;
    for (const [ag, st] of agentStates) {
      if (!ag || !ag.session || ag.session.id !== sessionId) continue;
      if (st.scope === preset) continue;
      st.scope = preset;
      st.skillAllow = new Set();
      st.materialized = new Set();
      try {
        const stt = readState();
        const vis = rawGetAll(ag) || [];
        st.hidden = new Set(vis.map((t) => t.name).filter((n) => modeOf(stt, preset, n) === 'disabled'));
      } catch { /* ignore */ }
      try { st.refreshSkills?.(); } catch { /* ignore */ }
      try { st.applyRestrict(); } catch { /* ignore */ }
      debugLog('preset switched: ' + String(sessionId).slice(0, 12) + ' -> ' + preset);
    }
  });

  /* ---------- 三态门禁：禁用/按需未物化的技能与工具在 pre-execute 拒绝并引导 ---------- */
  // 按需工具虽然保留了声明（简介在 description 里），但参数 schema 没注入，
  // 直接调用几乎一定填错参数，所以在执行前拦住、引导先 tool_info 取 schema。
  ctx.on('tools/pre-execute', async (payload, next) => {
    try {
      const exec = (payload && payload.execution) || payload;
      const agent = (payload && payload.agent) || (exec && exec.agent);
      const name = exec && (exec.name || exec.toolName);
      if (agent && name && name !== 'skill' && name !== 'tool_info') {
        const st = agentStates.get(agent);
        if (st) {
          const m = modeOf(readState(), st.scope, name);
          if (m === 'ondemand' && !st.materialized.has(name)) {
            const dmsg = ht('denyOndemandTool', { name });
            return { kind: 'deny', reason: dmsg, message: dmsg };
          }
        }
      }
      if (name === 'skill' && agent) {
        const st = agentStates.get(agent);
        if (st) {
          let skillName = '';
          const args = exec.args ?? exec.input ?? exec.arguments;
          try {
            const a = typeof args === 'string' ? JSON.parse(args) : args;
            skillName = a && (a.skill || a.name) || '';
          } catch { /* ignore */ }
          if (skillName) {
            // 现算，不读 skillModes 快照：用户切换预设后那份快照是旧的。
            const m = modeOf(readState(), st.scope, skillName);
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
        // 按需态只把简介写进工具定义，完整说明留在这里现取。
        const full = String(def.description || '').trim();
        return { text: `# ${name}\n\n${full ? full + '\n\n' : ''}${ht('schemaTitle')}\n\n\`\`\`json\n${JSON.stringify(schema, null, 2)}\n\`\`\`\n\n${ht('materializedTool', { name })}` };
      }
      let sk = null;
      try { sk = await ctx.skills.get(name, state && state.skillKey ? { scope: state.skillKey } : {}); } catch { /* ignore */ }
      if (sk) {
        if (state) { state.skillAllow.add(name); state.materialized.add(name); state.applyRestrict(); }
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
  // shadowing and restrictions」），因此在这里做一层投影：
  //   · 禁用且未物化 → 从声明里整条摘掉；
  //   · 按需且未物化 → 保留声明，把简介写进 description、parameters 换成空对象（schema 不占上下文）；
  //   · 其余照原样。注册本身不动，tool_info 读过即放行 / 恢复完整定义。
  try {
    const tools = ctx.tools;
    const projected = function (scope) {
      const list = rawGetAll(scope);
      if (!Array.isArray(list) || !list.length) return list;
      const st = readState();
      const presets = st.presets || {};
      const sum = readSummaries();
      // scope 就是 Agent（dsh-tools 的 ToolStep.capture → ctx.tools.getAll(agent)）。
      // 能对上装配状态时，按该 agent 的生效范围精确解析（预设覆盖 → 全局 → 原生基线），
      // 否则（其它调用方传 scope key）才退回「全局 + 任一预设显式启用」的宽松判断。
      const stAgent = scope && typeof scope === 'object' ? agentStates.get(scope) : null;
      const allowed = new Set();
      if (stAgent) {
        for (const n of stAgent.materialized) allowed.add(n);
        for (const n of stAgent.skillAllow) allowed.add(n);
      } else {
        for (const s of agentStates.values()) {
          for (const n of s.materialized) allowed.add(n);
          for (const n of s.skillAllow) allowed.add(n);
        }
      }
      const modeFor = (name) => {
        if (stAgent) return modeOf(st, stAgent.scope, name);
        let presetEnabled = false;
        for (const p of Object.values(presets)) {
          if (p && p[name] === 'enabled') { presetEnabled = true; break; }
        }
        return presetEnabled ? 'enabled' : (st.global[name] || 'enabled');
      };
      const out = [];
      for (const t of list) {
        const name = t && t.name;
        if (!name || name === 'tool_info') { out.push(t); continue; }
        const mode = modeFor(name);
        if (mode === 'disabled') {
          if (allowed.has(name)) out.push(t); // 已物化：本会话恢复原生可调用
          continue;
        }
        if (mode === 'ondemand' && !allowed.has(name)) { out.push(ondemandDefinition(t, name, sum[name])); continue; }
        out.push(t);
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