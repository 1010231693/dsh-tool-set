// dsh-tool-set Host：三态引擎（启用/按需/禁用）——声明层准入投影 + tool_search 检索 / tool_call 转发调用 + 设置面板数据源。
// 生效范围模型见 docs/adr/0002-two-level-effective-scope.md；按需机制：声明层摘除 + tool_search 检索 + tool_call 转发。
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
  "zh": {
    "odNote": "按需档的工具与技能不在工具列表和技能目录里。需要时先用 tool_search 检索（列表含完整说明），再用 tool_search({ id }) 查看参数 schema，最后用 tool_call({ id, kind, args }) 调用或加载。",
    "groupSys": "DSH 内置工具",
    "groupSkills": "技能 Skills",
    "noDesc": "{name}：（该条目未提供说明）",
    "summaryFallback": "{name}：按需时在检索结果中展示完整说明",
    "notFound": "未找到 {name}。",
    "schemaTitle": "## 参数 schema",
    "skillTitle": "# 技能 {name}",
    "emptyName": "(空)",
    "denyDisabled": "技能 {name} 在当前范围被禁用（dsh-tool-set）。",
    "dlgExportTitle": "导出工具控制配置",
    "dlgImportTitle": "导入工具控制配置",
    "dlgJsonFilter": "JSON 文件 (*.json)|*.json|所有文件 (*.*)|*.*",
    "dlgAllFiles": "所有文件",
    "errBadJson": "不是合法 JSON",
    "errNoLatest": "Downloads 里没有 dsh-tool-set-*.json（也兼容旧的 dsh-tool-control-*），先把导出文件放进去",
    "errReadFail": "读取 {file} 失败：{err}",
    "errParseFail": "读取或解析失败：{err}",
    "presetPrefix": "预设:",
    "searchDesc": "检索当前会话里「按需」档的工具与技能（它们不在工具列表和技能目录中）。传 query：按关键词列出匹配项及完整说明；传 id：查看该项的完整说明与参数 schema（工具）。找到后用 tool_call 调用或加载。",
    "searchQueryDesc": "关键词（不区分大小写，多个词需全部命中）；留空则列出全部按需项。与 id 二选一。",
    "searchIdDesc": "按精确 id 查看完整说明与参数 schema，id 取自上一次检索结果。与 query 二选一。",
    "searchKindDesc": "限定类型：tool、skill 或 all（默认 all）。",
    "callDesc": "调用「按需」工具或加载「按需」技能，id 必须来自 tool_search 结果。工具：把目标工具的参数对象直接放进 args。技能：返回 SKILL.md 正文。",
    "callIdDesc": "能力 id：工具的完整名，或技能名。",
    "callKindDesc": "能力类型：tool 或 skill（与 tool_search 报告的 kind 一致）。",
    "callArgsDesc": "目标工具的参数对象（直接传，不要套 {id, kind, args}）；加载技能时忽略。",
    "callForceDesc": "仅技能：本会话已加载过时，传 true 重新返回正文。",
    "denyDisabledTool": "工具 {name} 在当前范围被禁用（dsh-tool-set）。",
    "notOnDemand": "{name} 不在当前范围的按需能力中（可能已启用、已禁用或名字有误）。",
    "callUnavailable": "工具 {name} 当前不可用。",
    "callFailed": "调用 {name} 失败：{err}",
    "callNoResult": "调用 {name} 未返回结果。",
    "callNeedArgs": "args 必须是参数对象。",
    "callNeedId": "tool_call 缺少必填参数 id：请调用 tool_call({ id: \"工具或技能名\", kind: \"tool\" 或 \"skill\", args: { ... } })，id 必须是 tool_search 结果里的完整名字。",
    "callBadKind": "kind 只能是 tool 或 skill。",
    "skillLoaded": "技能 {name} 已在本会话加载过；按上文内容执行即可。需要重新读取请传 force: true。",
    "searchEmpty": "当前范围没有按需能力。",
    "searchNoMatch": "没有匹配“{query}”的按需能力。",
    "searchTruncated": "仅显示前 {n} 项（共 {total} 项），请补充关键词缩小范围。",
    "searchFollowup": "查看详情：tool_search({ id })；调用：tool_call({ id, kind, args })。"
  },
  "en": {
    "odNote": "On-demand tools and skills are not in the tool list or the skill catalog. When needed, search with tool_search (results include full descriptions), inspect the parameter schema with tool_search({ id }), then call or load it with tool_call({ id, kind, args }).",
    "groupSys": "DSH built-in tools",
    "groupSkills": "Skills",
    "noDesc": "{name}: (no description provided)",
    "summaryFallback": "{name}: full description is shown in search results when on demand",
    "notFound": "Not found: {name}.",
    "schemaTitle": "## Parameter schema",
    "skillTitle": "# Skill {name}",
    "emptyName": "(empty)",
    "denyDisabled": "Skill {name} is disabled in the current scope (dsh-tool-set).",
    "dlgExportTitle": "Export tool control config",
    "dlgImportTitle": "Import tool control config",
    "dlgJsonFilter": "JSON files (*.json)|*.json|All files (*.*)|*.*",
    "dlgAllFiles": "All files",
    "errBadJson": "Invalid JSON",
    "errNoLatest": "No dsh-tool-set-*.json found in Downloads (legacy dsh-tool-control-* also accepted). Put an exported file there first.",
    "errReadFail": "Failed to read {file}: {err}",
    "errParseFail": "Failed to read or parse: {err}",
    "presetPrefix": "preset:",
    "searchDesc": "Search on-demand tools and skills of this session (they are not in the tool list or the skill catalog). With query: list matches with their full descriptions; with id: show the full description and parameter schema (tools). Then invoke or load with tool_call.",
    "searchQueryDesc": "Keywords (case-insensitive, all words must match); empty lists every on-demand item. Use either query or id.",
    "searchIdDesc": "Exact id from a previous search result, to show the full description and parameter schema. Use either query or id.",
    "searchKindDesc": "Restrict kind: tool, skill or all (default all).",
    "callDesc": "Invoke an on-demand tool or load an on-demand skill; id must come from a tool_search result. Tools: pass the target tool's parameter object as args. Skills: returns the SKILL.md body.",
    "callIdDesc": "Capability id: the full tool name, or the skill name.",
    "callKindDesc": "Capability kind: tool or skill (as reported by tool_search).",
    "callArgsDesc": "Parameter object for the target tool (pass it directly, do not wrap it in {id, kind, args}); ignored for skills.",
    "callForceDesc": "Skills only: pass true to return the body again when already loaded in this session.",
    "denyDisabledTool": "Tool {name} is disabled in the current scope (dsh-tool-set).",
    "notOnDemand": "{name} is not an on-demand capability of the current scope (it may be enabled, disabled, or misspelled).",
    "callUnavailable": "Tool {name} is not available.",
    "callFailed": "Calling {name} failed: {err}",
    "callNoResult": "Calling {name} returned no result.",
    "callNeedArgs": "args must be a parameter object.",
    "callNeedId": "tool_call is missing the required id argument: call tool_call({ id: \"<tool or skill name>\", kind: \"tool\" or \"skill\", args: { ... } }); id must be the exact name returned by tool_search.",
    "callBadKind": "kind must be tool or skill.",
    "skillLoaded": "Skill {name} is already loaded in this session; follow the instructions above. Pass force: true to load it again.",
    "searchEmpty": "No on-demand capabilities in the current scope.",
    "searchNoMatch": "No on-demand capability matches \"{query}\".",
    "searchTruncated": "Showing the first {n} of {total}; refine the query to narrow the list.",
    "searchFollowup": "Inspect: tool_search({ id }); invoke: tool_call({ id, kind, args })."
  },
  "ja": {
    "odNote": "オンデマンドのツールとスキルはツール一覧やスキル一覧に含まれません。必要なときは tool_search で検索し（結果に完全な説明を含む）、tool_search({ id }) でパラメータ schema を確認し、tool_call({ id, kind, args }) で呼び出すか読み込みます。",
    "groupSys": "DSH 組み込みツール",
    "groupSkills": "スキル",
    "noDesc": "{name}：（この項目の説明はありません）",
    "summaryFallback": "{name}：オンデマンド時は検索結果に完全な説明を表示",
    "notFound": "{name} が見つかりません。",
    "schemaTitle": "## パラメータ schema",
    "skillTitle": "# スキル {name}",
    "emptyName": "（空）",
    "denyDisabled": "スキル {name} は現在の範囲で無効です（dsh-tool-set）。",
    "dlgExportTitle": "ツール制御設定をエクスポート",
    "dlgImportTitle": "ツール制御設定をインポート",
    "dlgJsonFilter": "JSON ファイル (*.json)|*.json|すべてのファイル (*.*)|*.*",
    "dlgAllFiles": "すべてのファイル",
    "errBadJson": "JSON として無効です",
    "errNoLatest": "Downloads に dsh-tool-set-*.json がありません（旧 dsh-tool-control-* も可）。先にエクスポートファイルを置いてください。",
    "errReadFail": "{file} の読み込みに失敗：{err}",
    "errParseFail": "読み込みまたは解析に失敗：{err}",
    "presetPrefix": "プリセット:",
    "searchDesc": "このセッションのオンデマンドのツールとスキルを検索します（ツール一覧・スキル一覧には出ません）。query：キーワードに一致する項目と完全な説明を一覧表示。id：完全な説明とパラメータ schema を表示。その後 tool_call で呼び出し・読み込みします。",
    "searchQueryDesc": "キーワード（大文字小文字を区別せず、複数語は全て一致）。空欄なら全オンデマンド項目を列挙。id と二択。",
    "searchIdDesc": "前回の検索結果の正確な id。完全な説明とパラメータ schema を表示。query と二択。",
    "searchKindDesc": "種類を限定：tool、skill、all（既定 all）。",
    "callDesc": "オンデマンドのツールを呼び出すか、オンデマンドのスキルを読み込みます。id は tool_search の結果から。ツール：対象ツールの引数オブジェクトをそのまま args に。スキル：SKILL.md の本文を返します。",
    "callIdDesc": "能力 id：ツールの完全名、またはスキル名。",
    "callKindDesc": "能力の種類：tool または skill（tool_search の kind と一致）。",
    "callArgsDesc": "対象ツールの引数オブジェクト（そのまま渡す。{id, kind, args} で包まない）。スキルでは無視。",
    "callForceDesc": "スキルのみ：このセッションで読み込み済みでも true で本文を再取得。",
    "denyDisabledTool": "ツール {name} は現在の範囲で無効です（dsh-tool-set）。",
    "notOnDemand": "{name} は現在の範囲のオンデマンド能力ではありません（有効・無効・名前の間違いのいずれか）。",
    "callUnavailable": "ツール {name} は利用できません。",
    "callFailed": "{name} の呼び出しに失敗：{err}",
    "callNoResult": "{name} の呼び出しは結果を返しませんでした。",
    "callNeedArgs": "args は引数オブジェクトである必要があります。",
    "callNeedId": "tool_call に必須パラメータ id がありません：tool_call({ id: \"ツールまたはスキル名\", kind: \"tool\" または \"skill\", args: { ... } }) の形で呼び出してください。id は tool_search の結果にある完全な名前です。",
    "callBadKind": "kind は tool または skill のみです。",
    "skillLoaded": "スキル {name} はこのセッションで読み込み済みです。上記の内容に従ってください。再読み込みは force: true。",
    "searchEmpty": "現在の範囲にオンデマンド能力はありません。",
    "searchNoMatch": "「{query}」に一致するオンデマンド能力はありません。",
    "searchTruncated": "先頭 {n} 件のみ表示（全 {total} 件）。キーワードで絞り込んでください。",
    "searchFollowup": "詳細：tool_search({ id })；呼び出し：tool_call({ id, kind, args })。"
  },
  "es": {
    "odNote": "Las herramientas y habilidades bajo demanda no están en la lista de herramientas ni en el catálogo de habilidades. Cuando se necesiten, búscalas con tool_search (los resultados incluyen la descripción completa), consulta el esquema con tool_search({ id }) y luego llama o carga con tool_call({ id, kind, args }).",
    "groupSys": "Herramientas integradas de DSH",
    "groupSkills": "Habilidades",
    "noDesc": "{name}: (sin descripción)",
    "summaryFallback": "{name}: la descripción completa se muestra en los resultados de búsqueda cuando está bajo demanda",
    "notFound": "No se encontró {name}.",
    "schemaTitle": "## Esquema de parámetros",
    "skillTitle": "# Habilidad {name}",
    "emptyName": "(vacío)",
    "denyDisabled": "La habilidad {name} está desactivada en el ámbito actual (dsh-tool-set).",
    "dlgExportTitle": "Exportar configuración de control de herramientas",
    "dlgImportTitle": "Importar configuración de control de herramientas",
    "dlgJsonFilter": "Archivos JSON (*.json)|*.json|Todos los archivos (*.*)|*.*",
    "dlgAllFiles": "Todos los archivos",
    "errBadJson": "JSON no válido",
    "errNoLatest": "No hay dsh-tool-set-*.json en Descargas (también se aceptan los antiguos dsh-tool-control-*). Coloca primero un archivo exportado.",
    "errReadFail": "Error al leer {file}: {err}",
    "errParseFail": "Error al leer o analizar: {err}",
    "presetPrefix": "preajuste:",
    "searchDesc": "Busca herramientas y habilidades bajo demanda de esta sesión (no aparecen en la lista de herramientas ni en el catálogo). Con query: enumera coincidencias con su descripción completa; con id: muestra la descripción completa y el esquema (herramientas). Después usa tool_call para invocar o cargar.",
    "searchQueryDesc": "Palabras clave (sin distinguir mayúsculas; todas deben coincidir); vacío enumera todo lo que está bajo demanda. Usa query o id, no ambos.",
    "searchIdDesc": "Id exacto de un resultado anterior para ver la descripción completa y el esquema. Usa query o id, no ambos.",
    "searchKindDesc": "Limita el tipo: tool, skill o all (por defecto all).",
    "callDesc": "Invoca una herramienta bajo demanda o carga una habilidad bajo demanda; el id debe venir de un resultado de tool_search. Herramientas: pasa el objeto de parámetros de la herramienta destino en args. Habilidades: devuelve el cuerpo de SKILL.md.",
    "callIdDesc": "Id de la capacidad: el nombre completo de la herramienta o el nombre de la habilidad.",
    "callKindDesc": "Tipo: tool o skill (según lo informado por tool_search).",
    "callArgsDesc": "Objeto de parámetros de la herramienta destino (pásalo directamente, sin envolverlo en {id, kind, args}); se ignora al cargar habilidades.",
    "callForceDesc": "Solo habilidades: true para devolver el cuerpo aunque ya se cargó en esta sesión.",
    "denyDisabledTool": "La herramienta {name} está desactivada en el ámbito actual (dsh-tool-set).",
    "notOnDemand": "{name} no es una capacidad bajo demanda del ámbito actual (puede estar activada, desactivada o mal escrita).",
    "callUnavailable": "La herramienta {name} no está disponible.",
    "callFailed": "Error al llamar a {name}: {err}",
    "callNoResult": "La llamada a {name} no devolvió resultado.",
    "callNeedArgs": "args debe ser un objeto de parámetros.",
    "callNeedId": "A tool_call le falta el parámetro obligatorio id: llama a tool_call({ id: \"<nombre de herramienta o habilidad>\", kind: \"tool\" o \"skill\", args: { ... } }); el id debe ser el nombre exacto devuelto por tool_search.",
    "callBadKind": "kind debe ser tool o skill.",
    "skillLoaded": "La habilidad {name} ya se cargó en esta sesión; sigue las instrucciones anteriores. Usa force: true para volver a cargarla.",
    "searchEmpty": "No hay capacidades bajo demanda en el ámbito actual.",
    "searchNoMatch": "Ninguna capacidad bajo demanda coincide con «{query}».",
    "searchTruncated": "Se muestran las primeras {n} de {total}; precisa la consulta para reducir la lista.",
    "searchFollowup": "Detalle: tool_search({ id }); invocar: tool_call({ id, kind, args })."
  },
  "fr": {
    "odNote": "Les outils et compétences à la demande ne figurent ni dans la liste des outils ni dans le catalogue des compétences. Au besoin, recherchez avec tool_search (les résultats incluent la description complète), consultez le schéma avec tool_search({ id }), puis appelez ou chargez avec tool_call({ id, kind, args }).",
    "groupSys": "Outils intégrés DSH",
    "groupSkills": "Compétences",
    "noDesc": "{name} : (aucune description fournie)",
    "summaryFallback": "{name} : la description complète s’affiche dans les résultats de recherche à la demande",
    "notFound": "Introuvable : {name}.",
    "schemaTitle": "## Schéma des paramètres",
    "skillTitle": "# Compétence {name}",
    "emptyName": "(vide)",
    "denyDisabled": "La compétence {name} est désactivée dans la portée actuelle (dsh-tool-set).",
    "dlgExportTitle": "Exporter la configuration de contrôle des outils",
    "dlgImportTitle": "Importer la configuration de contrôle des outils",
    "dlgJsonFilter": "Fichiers JSON (*.json)|*.json|Tous les fichiers (*.*)|*.*",
    "dlgAllFiles": "Tous les fichiers",
    "errBadJson": "JSON invalide",
    "errNoLatest": "Aucun dsh-tool-set-*.json dans Téléchargements (les anciens dsh-tool-control-* sont aussi acceptés). Placez d’abord un fichier exporté.",
    "errReadFail": "Échec de lecture de {file} : {err}",
    "errParseFail": "Échec de lecture ou d’analyse : {err}",
    "presetPrefix": "préréglage :",
    "searchDesc": "Recherche les outils et compétences à la demande de cette session (absents de la liste des outils et du catalogue des compétences). Avec query : liste les correspondances avec leur description complète ; avec id : affiche la description complète et le schéma (outils). Utilisez ensuite tool_call pour appeler ou charger.",
    "searchQueryDesc": "Mots-clés (sans casse, tous doivent correspondre) ; vide liste tout ce qui est à la demande. Utilisez query ou id, pas les deux.",
    "searchIdDesc": "Id exact d’un résultat précédent, pour afficher la description complète et le schéma. Utilisez query ou id, pas les deux.",
    "searchKindDesc": "Limite le type : tool, skill ou all (par défaut all).",
    "callDesc": "Appelle un outil à la demande ou charge une compétence à la demande ; l’id doit provenir d’un résultat tool_search. Outils : passez l’objet de paramètres de l’outil cible dans args. Compétences : renvoie le corps de SKILL.md.",
    "callIdDesc": "Id de la capacité : nom complet de l’outil, ou nom de la compétence.",
    "callKindDesc": "Type : tool ou skill (tel que rapporté par tool_search).",
    "callArgsDesc": "Objet de paramètres de l’outil cible (à passer directement, sans l’envelopper dans {id, kind, args}) ; ignoré pour les compétences.",
    "callForceDesc": "Compétences seulement : true pour renvoyer le corps même si déjà chargé dans cette session.",
    "denyDisabledTool": "L’outil {name} est désactivé dans la portée actuelle (dsh-tool-set).",
    "notOnDemand": "{name} n’est pas une capacité à la demande de la portée actuelle (activé, désactivé ou mal orthographié).",
    "callUnavailable": "L’outil {name} n’est pas disponible.",
    "callFailed": "Échec de l’appel à {name} : {err}",
    "callNoResult": "L’appel à {name} n’a renvoyé aucun résultat.",
    "callNeedArgs": "args doit être un objet de paramètres.",
    "callNeedId": "Il manque le paramètre obligatoire id dans tool_call : appelez tool_call({ id: \"<nom d’outil ou de compétence>\", kind: \"tool\" ou \"skill\", args: { ... } }) ; l’id doit être le nom exact renvoyé par tool_search.",
    "callBadKind": "kind doit valoir tool ou skill.",
    "skillLoaded": "La compétence {name} est déjà chargée dans cette session ; suivez les instructions ci-dessus. Passez force: true pour la recharger.",
    "searchEmpty": "Aucune capacité à la demande dans la portée actuelle.",
    "searchNoMatch": "Aucune capacité à la demande ne correspond à « {query} ».",
    "searchTruncated": "Affichage des {n} premiers sur {total} ; précisez la requête pour réduire la liste.",
    "searchFollowup": "Détail : tool_search({ id }) ; appeler : tool_call({ id, kind, args })."
  },
  "de": {
    "odNote": "On-Demand-Werkzeuge und -Skills stehen weder in der Werkzeugliste noch im Skill-Katalog. Bei Bedarf mit tool_search suchen (Ergebnisse enthalten die vollständige Beschreibung), mit tool_search({ id }) das Schema ansehen und dann mit tool_call({ id, kind, args }) aufrufen oder laden.",
    "groupSys": "DSH-integrierte Werkzeuge",
    "groupSkills": "Skills",
    "noDesc": "{name}: (keine Beschreibung vorhanden)",
    "summaryFallback": "{name}: die vollständige Beschreibung erscheint bei On-Demand in den Suchergebnissen",
    "notFound": "Nicht gefunden: {name}.",
    "schemaTitle": "## Parameter-Schema",
    "skillTitle": "# Skill {name}",
    "emptyName": "(leer)",
    "denyDisabled": "Skill {name} ist im aktuellen Bereich deaktiviert (dsh-tool-set).",
    "dlgExportTitle": "Werkzeugsteuerungs-Konfiguration exportieren",
    "dlgImportTitle": "Werkzeugsteuerungs-Konfiguration importieren",
    "dlgJsonFilter": "JSON-Dateien (*.json)|*.json|Alle Dateien (*.*)|*.*",
    "dlgAllFiles": "Alle Dateien",
    "errBadJson": "Ungültiges JSON",
    "errNoLatest": "Keine dsh-tool-set-*.json in Downloads gefunden (alte dsh-tool-control-* werden auch akzeptiert). Lege zuerst eine exportierte Datei dort ab.",
    "errReadFail": "Lesen von {file} fehlgeschlagen: {err}",
    "errParseFail": "Lesen oder Parsen fehlgeschlagen: {err}",
    "presetPrefix": "Preset:",
    "searchDesc": "Durchsucht die On-Demand-Werkzeuge und -Skills dieser Sitzung (sie stehen nicht in der Werkzeugliste oder im Skill-Katalog). Mit query: Treffer mit vollständiger Beschreibung auflisten; mit id: vollständige Beschreibung und Parameterschema (Werkzeuge) anzeigen. Danach mit tool_call aufrufen oder laden.",
    "searchQueryDesc": "Stichwörter (Groß-/Kleinschreibung egal, alle müssen passen); leer listet alle On-Demand-Einträge. Entweder query oder id.",
    "searchIdDesc": "Exakte id aus einem früheren Suchergebnis, um vollständige Beschreibung und Schema anzuzeigen. Entweder query oder id.",
    "searchKindDesc": "Art einschränken: tool, skill oder all (Standard all).",
    "callDesc": "Ruft ein On-Demand-Werkzeug auf oder lädt einen On-Demand-Skill; die id muss aus einem tool_search-Ergebnis stammen. Werkzeuge: das Parameterobjekt des Zielwerkzeugs direkt in args. Skills: liefert den SKILL.md-Text.",
    "callIdDesc": "Fähigkeits-id: vollständiger Werkzeugname oder Skill-Name.",
    "callKindDesc": "Art: tool oder skill (wie von tool_search gemeldet).",
    "callArgsDesc": "Parameterobjekt des Zielwerkzeugs (direkt übergeben, nicht in {id, kind, args} einpacken); bei Skills ignoriert.",
    "callForceDesc": "Nur Skills: true, um den Text erneut zu liefern, wenn er in dieser Sitzung schon geladen wurde.",
    "denyDisabledTool": "Werkzeug {name} ist im aktuellen Bereich deaktiviert (dsh-tool-set).",
    "notOnDemand": "{name} ist keine On-Demand-Fähigkeit des aktuellen Bereichs (aktiviert, deaktiviert oder falsch geschrieben).",
    "callUnavailable": "Werkzeug {name} ist nicht verfügbar.",
    "callFailed": "Aufruf von {name} fehlgeschlagen: {err}",
    "callNoResult": "Aufruf von {name} lieferte kein Ergebnis.",
    "callNeedArgs": "args muss ein Parameterobjekt sein.",
    "callNeedId": "In tool_call fehlt der erforderliche Parameter id: Rufe tool_call({ id: \"<Werkzeug- oder Skillname>\", kind: \"tool\" oder \"skill\", args: { ... } }) auf; die id muss der exakte Name aus dem tool_search-Ergebnis sein.",
    "callBadKind": "kind muss tool oder skill sein.",
    "skillLoaded": "Skill {name} wurde in dieser Sitzung bereits geladen; folge den Anweisungen oben. Mit force: true erneut laden.",
    "searchEmpty": "Keine On-Demand-Fähigkeiten im aktuellen Bereich.",
    "searchNoMatch": "Keine On-Demand-Fähigkeit passt zu „{query}“.",
    "searchTruncated": "Nur die ersten {n} von {total} angezeigt; bitte die Suche eingrenzen.",
    "searchFollowup": "Details: tool_search({ id }); aufrufen: tool_call({ id, kind, args })."
  },
  "ru": {
    "odNote": "Инструменты и навыки «по требованию» отсутствуют в списке инструментов и каталоге навыков. При необходимости найдите их через tool_search (в результатах есть полное описание), посмотрите схему через tool_search({ id }), затем вызовите или загрузите через tool_call({ id, kind, args }).",
    "groupSys": "Встроенные инструменты DSH",
    "groupSkills": "Навыки",
    "noDesc": "{name}: (описание не указано)",
    "summaryFallback": "{name}: полное описание показывается в результатах поиска для «по требованию»",
    "notFound": "Не найдено: {name}.",
    "schemaTitle": "## Схема параметров",
    "skillTitle": "# Навык {name}",
    "emptyName": "(пусто)",
    "denyDisabled": "Навык {name} отключён в текущей области (dsh-tool-set).",
    "dlgExportTitle": "Экспорт конфигурации управления инструментами",
    "dlgImportTitle": "Импорт конфигурации управления инструментами",
    "dlgJsonFilter": "Файлы JSON (*.json)|*.json|Все файлы (*.*)|*.*",
    "dlgAllFiles": "Все файлы",
    "errBadJson": "Некорректный JSON",
    "errNoLatest": "В Downloads нет dsh-tool-set-*.json (старые dsh-tool-control-* тоже принимаются). Сначала положите туда экспортированный файл.",
    "errReadFail": "Не удалось прочитать {file}: {err}",
    "errParseFail": "Не удалось прочитать или разобрать: {err}",
    "presetPrefix": "пресет:",
    "searchDesc": "Ищет инструменты и навыки «по требованию» текущей сессии (их нет в списке инструментов и каталоге навыков). С query: список совпадений с полным описанием; с id: полное описание и схема параметров (инструменты). Затем вызовите или загрузите через tool_call.",
    "searchQueryDesc": "Ключевые слова (без учёта регистра, должны совпасть все); пусто — перечислить все. Нужно указать query или id.",
    "searchIdDesc": "Точный id из прошлого результата поиска: полное описание и схема параметров. Нужно указать query или id.",
    "searchKindDesc": "Ограничить тип: tool, skill или all (по умолчанию all).",
    "callDesc": "Вызывает инструмент «по требованию» или загружает навык «по требованию»; id должен быть из результата tool_search. Инструменты: объект параметров целевого инструмента передайте в args. Навыки: возвращает текст SKILL.md.",
    "callIdDesc": "Id возможности: полное имя инструмента или имя навыка.",
    "callKindDesc": "Тип: tool или skill (как указано в tool_search).",
    "callArgsDesc": "Объект параметров целевого инструмента (передайте напрямую, без обёртки {id, kind, args}); для навыков игнорируется.",
    "callForceDesc": "Только навыки: true, чтобы вернуть текст снова, если он уже загружен в сессии.",
    "denyDisabledTool": "Инструмент {name} отключён в текущей области (dsh-tool-set).",
    "notOnDemand": "{name} не является возможностью «по требованию» текущей области (включена, отключена или опечатка).",
    "callUnavailable": "Инструмент {name} недоступен.",
    "callFailed": "Ошибка вызова {name}: {err}",
    "callNoResult": "Вызов {name} не вернул результат.",
    "callNeedArgs": "args должен быть объектом параметров.",
    "callNeedId": "В tool_call отсутствует обязательный параметр id: вызовите tool_call({ id: \"<имя инструмента или навыка>\", kind: \"tool\" или \"skill\", args: { ... } }); id должен быть точным именем из результата tool_search.",
    "callBadKind": "kind должен быть tool или skill.",
    "skillLoaded": "Навык {name} уже загружен в этой сессии; следуйте инструкциям выше. Передайте force: true для повторной загрузки.",
    "searchEmpty": "В текущей области нет возможностей «по требованию».",
    "searchNoMatch": "Нет возможностей «по требованию» по запросу «{query}».",
    "searchTruncated": "Показаны первые {n} из {total}; уточните запрос.",
    "searchFollowup": "Подробнее: tool_search({ id }); вызвать: tool_call({ id, kind, args })."
  },
  "pt": {
    "odNote": "Ferramentas e habilidades sob demanda não estão na lista de ferramentas nem no catálogo de habilidades. Quando precisar, pesquise com tool_search (os resultados incluem a descrição completa), veja o esquema com tool_search({ id }) e depois chame ou carregue com tool_call({ id, kind, args }).",
    "groupSys": "Ferramentas integradas do DSH",
    "groupSkills": "Habilidades",
    "noDesc": "{name}: (sem descrição)",
    "summaryFallback": "{name}: a descrição completa aparece nos resultados da busca quando sob demanda",
    "notFound": "Não encontrado: {name}.",
    "schemaTitle": "## Esquema de parâmetros",
    "skillTitle": "# Habilidade {name}",
    "emptyName": "(vazio)",
    "denyDisabled": "A habilidade {name} está desativada no escopo atual (dsh-tool-set).",
    "dlgExportTitle": "Exportar configuração de controle de ferramentas",
    "dlgImportTitle": "Importar configuração de controle de ferramentas",
    "dlgJsonFilter": "Arquivos JSON (*.json)|*.json|Todos os arquivos (*.*)|*.*",
    "dlgAllFiles": "Todos os arquivos",
    "errBadJson": "JSON inválido",
    "errNoLatest": "Não há dsh-tool-set-*.json em Downloads (os antigos dsh-tool-control-* também são aceitos). Coloque primeiro um arquivo exportado.",
    "errReadFail": "Falha ao ler {file}: {err}",
    "errParseFail": "Falha ao ler ou analisar: {err}",
    "presetPrefix": "predefinição:",
    "searchDesc": "Pesquisa ferramentas e habilidades sob demanda desta sessão (não aparecem na lista de ferramentas nem no catálogo). Com query: lista correspondências com a descrição completa; com id: mostra a descrição completa e o esquema (ferramentas). Depois use tool_call para chamar ou carregar.",
    "searchQueryDesc": "Palavras-chave (sem diferenciar maiúsculas; todas devem corresponder); vazio lista tudo. Use query ou id, não ambos.",
    "searchIdDesc": "Id exato de um resultado anterior, para ver a descrição completa e o esquema. Use query ou id, não ambos.",
    "searchKindDesc": "Limita o tipo: tool, skill ou all (padrão all).",
    "callDesc": "Chama uma ferramenta sob demanda ou carrega uma habilidade sob demanda; o id deve vir de um resultado de tool_search. Ferramentas: passe o objeto de parâmetros da ferramenta de destino em args. Habilidades: retorna o corpo do SKILL.md.",
    "callIdDesc": "Id da capacidade: nome completo da ferramenta ou nome da habilidade.",
    "callKindDesc": "Tipo: tool ou skill (conforme informado por tool_search).",
    "callArgsDesc": "Objeto de parâmetros da ferramenta de destino (passe direto, sem envolver em {id, kind, args}); ignorado para habilidades.",
    "callForceDesc": "Somente habilidades: true para retornar o corpo de novo se já carregada nesta sessão.",
    "denyDisabledTool": "A ferramenta {name} está desativada no escopo atual (dsh-tool-set).",
    "notOnDemand": "{name} não é uma capacidade sob demanda do escopo atual (ativada, desativada ou com nome errado).",
    "callUnavailable": "A ferramenta {name} não está disponível.",
    "callFailed": "Falha ao chamar {name}: {err}",
    "callNoResult": "A chamada a {name} não retornou resultado.",
    "callNeedArgs": "args deve ser um objeto de parâmetros.",
    "callNeedId": "Falta o parâmetro obrigatório id em tool_call: chame tool_call({ id: \"<nome da ferramenta ou habilidade>\", kind: \"tool\" ou \"skill\", args: { ... } }); o id deve ser o nome exato retornado por tool_search.",
    "callBadKind": "kind deve ser tool ou skill.",
    "skillLoaded": "A habilidade {name} já foi carregada nesta sessão; siga as instruções acima. Use force: true para carregá-la novamente.",
    "searchEmpty": "Não há capacidades sob demanda no escopo atual.",
    "searchNoMatch": "Nenhuma capacidade sob demanda corresponde a \"{query}\".",
    "searchTruncated": "Mostrando as primeiras {n} de {total}; refine a consulta para reduzir a lista.",
    "searchFollowup": "Detalhes: tool_search({ id }); chamar: tool_call({ id, kind, args })."
  }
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
  const ondemandItems = async (agent) => {
    const st = agent ? agentStates.get(agent) : null;
    const scope = st ? st.scope : 'global';
    const cur = readState();
    const sum = readSummaries();
    const items = [];
    try {
      for (const t of rawGetAll(agent) || []) {
        if (!t || !t.name || META_TOOLS.has(t.name) || modeOf(cur, scope, t.name) !== 'ondemand') continue;
        items.push({ kind: 'tool', id: t.name, name: t.name, description: descFor(t.name, t.description, sum[t.name]) });
      }
    } catch { /* ignore */ }
    try {
      const { list } = await readSkillList(st ? st.scope : 'global');
      for (const s of list) {
        if (!s || !s.name || modeOf(cur, scope, s.name) !== 'ondemand') continue;
        items.push({ kind: 'skill', id: s.name, name: s.name, description: descFor(s.name, s.description || s.whenToUse || '', sum[s.name]) });
      }
    } catch { /* ignore */ }
    return items;
  };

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
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      const matched = words.length ? scoped.filter((it) => words.every((w) => (it.id + ' ' + it.description).toLowerCase().includes(w))) : scoped;
      if (!matched.length) return textOut(ht('searchNoMatch', { query }));
      const LIMIT = 30;
      const lines = matched.slice(0, LIMIT).map((it) => `- [${it.kind}] ${it.id}: ${it.description}`);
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
          return textOut(`${ht('skillTitle', { name: id })}\n\n${desc ? desc + '\n\n' : ''}${body}`);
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