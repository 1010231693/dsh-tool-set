// dsh-tool-set Client：设置面板「工具控制」页。布局 = 原型方案 A 终版。
window.__ModuleLoader__.load({
  id: 'dsh-tool-set',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useCallback, useRef } = React;
    const ReactDOM = (() => { try { return require('react-dom'); } catch (e) { return null; } })();

    const CSS = `
.tc{--bg:#0e1013;--panel:#15181d;--panel2:#1a1e24;--line:#272c34;--line2:#313843;--text:#e7e9ec;--muted:#98a1ad;--dim:#6b7480;--accent:#4c8dff;--accent-soft:rgba(76,141,255,.16);--green:#3fb950;--green-soft:rgba(63,185,80,.16);--red:#e5534b;--red-soft:rgba(229,83,75,.14);color:var(--text);font-size:14px;line-height:1.5}
.tc .lede{color:var(--muted);margin:0 0 16px;font-size:13px}
.tc .io{margin-left:auto;display:flex;gap:8px;align-items:center;flex:0 0 auto}
.tc .iobtn{border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:6px;padding:3px 10px;font-size:12px;cursor:pointer;font-family:inherit;line-height:1.6;white-space:nowrap;flex:0 0 auto}
.tc .iobtn:hover{border-color:var(--accent);color:var(--accent)}
.tc .iomsg{font-size:11.5px;color:var(--accent);cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
/* 导出 / 导入结果独占一行（不能和模型胶囊、按钮挤在一行，否则会把它们压到换行） */
.tc .iomsg-row{display:flex;align-items:center;gap:8px;margin:-4px 0 10px;min-width:0;width:100%}
.tc .iomsg-row .iomsg{flex:1 1 auto}
.tc .notice .x{opacity:.6}
.tc .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px;align-items:center}
.tc .tabs button{border:1px solid var(--line);background:var(--panel);color:var(--muted);border-radius:999px;padding:5px 16px;font-size:13px;cursor:pointer;font-family:ui-monospace,Consolas,"PingFang SC",monospace}
.tc .tabs button:hover{border-color:var(--line2);color:var(--text)}
.tc .tabs button.on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.tc .tabs .ov{font-size:11px;color:#e3b341;margin-left:6px}
/* 预设同步：名称本身仍是切换页签的按钮；右侧箭头只负责展开同步来源菜单。 */
.tc .tabs .pset{position:relative;display:inline-flex;align-items:stretch;border:1px solid var(--line);background:var(--panel);border-radius:999px;max-width:100%;box-sizing:border-box}
.tc .tabs .pset .pname{display:inline-flex;align-items:center;min-width:0;border:none;background:transparent;color:var(--muted);font-family:ui-monospace,Consolas,"PingFang SC",monospace;font-size:13px;line-height:1.5;padding:5px 5px 5px 16px;cursor:pointer;border-radius:999px 0 0 999px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc .tabs .pset .pcar{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;padding:0 6px 0 4px;border:none;border-left:1px solid transparent;background:transparent;color:#8791a0;font-size:10px;line-height:1;cursor:pointer;border-radius:0 999px 999px 0;box-sizing:border-box}
.tc .tabs .pset:hover .pcar{border-left-color:var(--line)}
.tc .tabs .pset .pname:hover{color:var(--text)}
.tc .tabs .pset.on{border-color:var(--accent);background:var(--accent-soft)}
.tc .tabs .pset.on .pname,.tc .tabs .pset.on .pcar{color:var(--accent)}
.tc .tabs .pset.on .pname:hover{color:var(--accent)}
.tc .tabs .pset.open{box-shadow:0 0 0 1px rgba(76,141,255,.35)}
.tc .tabs .pset.open .pcar{transform:rotate(180deg);border-left-color:var(--line)}
.tc .tabs .pset.solo .pname{border-radius:999px;padding-right:16px}
.tc .tabs .pmenu{position:absolute;top:calc(100% + 6px);left:0;z-index:10030;width:238px;max-width:calc(100vw - 24px);background:#191d24;border:1px solid var(--line2);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.55);padding:6px;box-sizing:border-box;font-family:-apple-system,"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;cursor:default;text-align:left;white-space:normal;line-height:1.5}
.tc .tabs .pm-head{display:flex;align-items:baseline;gap:5px;padding:4px 7px 7px;border-bottom:1px solid var(--line);font-size:10.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tc .tabs .pm-head b{font-family:ui-monospace,Consolas,monospace;font-weight:600;color:var(--muted);overflow:hidden;text-overflow:ellipsis}
.tc .tabs .pm-item{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;border:none;background:transparent;color:var(--text);font:inherit;font-size:12.5px;text-align:left;padding:7px 9px;border-radius:7px;cursor:pointer;white-space:nowrap}
.tc .tabs .pm-item:hover,.tc .tabs .pm-item:focus{background:rgba(76,141,255,.13);outline:none}
.tc .tabs .pm-item:focus-visible{box-shadow:inset 0 0 0 1px var(--accent)}
.tc .tabs .pm-label{display:inline-flex;align-items:baseline;gap:5px;min-width:0;overflow:hidden;text-overflow:ellipsis;color:var(--muted)}
.tc .tabs .pm-label b{font-family:ui-monospace,Consolas,monospace;font-weight:600;color:var(--text);overflow:hidden;text-overflow:ellipsis}
.tc .tabs .pm-meta{flex:none;font-size:10.5px;color:var(--dim)}
.tc .tabs .pm-meta.has{color:#c9a24a}
.tc .tabs .pm-foot{border-top:1px solid var(--line);padding:7px 7px 3px;font-size:10.5px;line-height:1.6;color:var(--dim);white-space:normal}
.tc .iomsg.syncmsg{color:#6ea8ff}
.tc .undobtn{flex:none;border:1px solid rgba(76,141,255,.45);border-radius:999px;background:var(--accent-soft);color:#6ea8ff;padding:1px 10px;font:inherit;font-size:11.5px;line-height:1.6;cursor:pointer;white-space:nowrap}
.tc .undobtn:hover{border-color:var(--accent);color:#dce8ff}
@media (max-width:640px){.tc .tabs .pset .pname{padding-left:13px}}
.tc .inherit-ic{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px;height:18px;margin:0 2px;color:#6ea8ff}
.tc .inherit-ic svg{display:block}
.tc .card{border:1px solid var(--line);border-radius:12px;background:var(--panel);padding:14px 16px;max-width:100%;box-sizing:border-box}
/* 面板头必须单行：展开分组后容器出现滚动条会压缩可用宽度，标题改为收缩省略，右侧操作不折行 */
.tc .scope-head{display:flex;align-items:center;gap:10px;flex-wrap:nowrap;margin-bottom:10px;font-size:12px;color:var(--muted)}
.tc .scope-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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
.tc .seg button{border:1px solid var(--line);background:transparent;color:var(--muted);border-radius:999px;padding:2px 8px;font-size:12px;cursor:pointer}
.tc .seg button:hover{border-color:var(--line2);color:var(--text)}
.tc .seg button.on-enabled{background:var(--green-soft);color:#4ccf5e;border-color:rgba(63,185,80,.45)}
.tc .seg button.on-ondemand{background:var(--accent-soft);color:#6ea8ff;border-color:rgba(76,141,255,.45)}
.tc .seg button.on-disabled{background:var(--red-soft);color:#f07d76;border-color:rgba(229,83,75,.4)}
.tc .seg .n{margin-left:5px;font-size:11px;opacity:.62;font-variant-numeric:tabular-nums}
/* 行内三态：合并分段控件。未选中项保持正常可读（不变暗），只用背景/字色区分选中。 */
.tc .segm{align-items:stretch;gap:0;border:1px solid var(--line2);border-radius:999px;overflow:hidden;background:rgba(0,0,0,.15)}
.tc .segm button{border:none;border-radius:0;padding:3px 7px;font-size:11.5px;line-height:1.4;color:var(--muted);background:transparent}
.tc .segm button + button{border-left:1px solid var(--line2)}
.tc .segm button:hover{color:var(--text);background:rgba(255,255,255,.05)}
.tc .segm button.on-enabled{background:var(--green-soft);color:#4ccf5e}
.tc .segm button.on-ondemand{background:var(--accent-soft);color:#6ea8ff}
.tc .segm button.on-disabled{background:var(--red-soft);color:#f07d76}
.tc .row{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;min-width:0;flex-wrap:wrap;row-gap:4px}
.tc .row:hover{background:var(--panel2)}
.tc .tname{font-family:ui-monospace,Consolas,monospace;font-size:12.5px;flex:0 1 auto;min-width:0;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc .tdesc{flex:1 1 0;min-width:0;color:var(--muted);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;border-bottom:1px dashed transparent}
.tc .row-ops{flex:none;display:flex;gap:10px;align-items:center;margin-left:auto}
.tc .tdesc:hover{border-bottom-color:var(--line2);color:var(--text)}
.tc .tdesc.dimmed{color:var(--dim)}
.tc .tag{font-size:10px;line-height:1.6;border-radius:4px;padding:0 5px;border:1px solid var(--line);color:var(--dim);flex:none}
.tc .tag.inherit{color:#8fa3bf;border-color:rgba(143,163,191,.4)}
.tc .tag.override{color:#c9a24a;border-color:rgba(210,153,34,.35)}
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
.tc-hint{display:flex;gap:7px;align-items:flex-start;font-size:12px;color:var(--dim);line-height:1.65;margin:12px 0 2px;text-wrap:pretty}
.tc-hint .hi{flex:none;color:var(--accent);opacity:.8;line-height:1.6}
.tc-hint em{font-style:normal;color:var(--muted)}
.tc-hint .k{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;color:var(--muted);background:var(--panel2);border:1px solid var(--line2);border-radius:4px;padding:0 5px;white-space:nowrap}
/* 面板底部：意见反馈入口（新窗口打开 GitHub Issues） */
.tc .tc-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)}
.tc .tc-foot-tip{font-size:11.5px;color:var(--dim)}
.tc .tc-fb{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line2);border-radius:999px;background:rgba(255,255,255,.02);color:var(--muted);padding:4px 12px 4px 10px;font-size:11.5px;line-height:1.5;text-decoration:none;cursor:pointer;white-space:nowrap;transition:border-color .12s,color .12s,background .12s}
.tc .tc-fb:hover{border-color:var(--accent);color:#6ea8ff;background:rgba(76,141,255,.08)}
.tc .tc-fb svg{flex:none}
.tc .tc-fb .ext{font-size:10.5px;opacity:.75;margin-left:1px}
.tcpop-actions{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
.tcpop-actions button{border-radius:8px;padding:5px 16px;font-size:13px;cursor:pointer;border:1px solid var(--line2)}
.tcpop-actions .save{background:var(--accent);border-color:var(--accent);color:#fff}
.tcpop-actions .cancel{background:transparent;color:var(--muted)}
.tc .err{color:#f07d76;font-size:13px}
.tc .mw{position:relative;display:inline-block}
.tc .mchip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line2);background:var(--panel);color:var(--text);border-radius:999px;padding:2px 10px 2px 11px;font:inherit;font-size:11.5px;cursor:pointer;line-height:1.7;white-space:nowrap;flex:0 0 auto}
.tc .mchip:hover{border-color:var(--accent)}
.tc .mchip .mcl{color:var(--dim);font-size:10.5px}
.tc .mchip .mname{font-weight:600;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tc .mchip .caret{color:var(--dim);font-size:10px}
.tc .mmenu{position:absolute;top:calc(100% + 6px);right:0;z-index:10020;width:250px;background:#191d24;border:1px solid var(--line2);border-radius:10px;box-shadow:0 14px 40px rgba(0,0,0,.55);padding:6px;max-height:320px;overflow:auto}
.tc .msearch{width:100%;background:transparent;border:none;border-bottom:1px solid var(--line);outline:none;color:var(--text);font:inherit;font-size:12px;padding:4px 6px 6px;margin-bottom:4px}
.tc .msearch::placeholder{color:var(--dim)}
.tc .mg{font-size:10.5px;color:var(--dim);padding:6px 8px 2px}
.tc .mi{display:flex;align-items:center;justify-content:space-between;width:100%;border:none;background:transparent;color:var(--text);font:inherit;font-size:12.5px;text-align:left;padding:6px 9px;border-radius:7px;cursor:pointer}
.tc .mi:hover{background:rgba(255,255,255,.06)}
.tc .mi.on{background:rgba(255,255,255,.08)}
.tc .mi .mk{color:var(--accent);font-size:12px}
.tc .mempty{padding:8px;color:var(--dim);font-size:11.5px}
.tcpop-head .macts{margin-left:auto;display:flex;gap:8px;align-items:center}
.tcpop .trbtn{border-radius:8px;padding:3px 12px;font:inherit;font-size:12px;cursor:pointer;border:1px solid var(--line2);background:transparent;color:var(--muted);line-height:1.6}
.tcpop .trbtn:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}
.tcpop .trbtn:disabled{opacity:.45;cursor:default}
.tcpop .trbtn.on{border-color:var(--accent);color:var(--accent);background:var(--accent-soft)}
.tcpop .trbtn.primary{background:var(--accent);border-color:var(--accent);color:#fff}
.tcpop .trbtn.primary:hover:not(:disabled){filter:brightness(1.08);color:#fff}
.tcpop .trmeta{display:flex;gap:10px;align-items:center;margin-top:6px;font-size:11px;color:var(--dim);flex-wrap:wrap}
.tcpop .trbadge{border:1px solid var(--line);border-radius:999px;padding:0 8px;line-height:1.7}
.tcpop .trbadge.cached{color:#8fd19e;border-color:rgba(63,185,80,.35);background:var(--green-soft)}
.tcpop .trbadge.busy{color:#6ea8ff;border-color:rgba(76,141,255,.35);background:var(--accent-soft)}
.tcpop .trwarn{color:#e3b341}
.tcpop .trview{margin-left:auto;color:var(--muted);font-size:11px;white-space:nowrap}
.tcpop .tcpop-full.trbusy{color:var(--dim)}
`;

    // ---------- 国际化：跟随 DSH 界面语言（DSH 把语言写在 <html lang>） ----------
    const I18N = {
  "zh": {
    "title": "工具控制",
    "lede": "全局为默认配置；每个预设继承全局，并可单独覆盖。未配置的预设保持 DSH 自带行为。",
    "inheritTitle": "预设继承全局的默认状态",
    "fbTip": "遇到问题或有建议？",
    "fbBtn": "意见反馈",
    "fbTitle": "在 GitHub Issues 提交反馈（新窗口打开）",
    "global": "全局",
    "globalDesc": "所有预设的默认值",
    "presetDesc": "继承全局，可逐格覆盖",
    "export": "导出配置",
    "import": "导入配置",
    "exportTitle": "另存为：选择任意磁盘位置导出 JSON（记住上次目录）",
    "importTitle": "打开：选择任意位置的导出 JSON 导入（记住上次目录）；当前不存在的工具 / 预设 / 技能会被忽略",
    "exporting": "正在等待选择保存位置…",
    "exportCanceled": "已取消导出",
    "exported": "已导出到 {path}（全局 {global} 项，预设 {presets} 个）",
    "exportFailed": "导出失败：{err}",
    "importing": "正在等待选择导入文件…",
    "importCanceled": "已取消导入",
    "importFailed": "导入失败：{err}",
    "imported": "导入完成：应用 {applied} 项，忽略 {ignored} 项",
    "ignorePrefix": "（忽略：{list}）",
    "statEnabled": "启用",
    "statOndemand": "按需",
    "statDisabled": "禁用",
    "statSave": "预估节省 {k}k tokens / 会话",
    "hint1": "按需项不占工具声明与技能目录（说明与参数 schema 均不注入）；模型用 ",
    "hint2": " 检索、tool_call 调用或加载。两个入口常驻、",
    "hintEm": "不受三态控制",
    "hint3": "，也不在下方分组中。",
    "groupCount": "{n} 项",
    "groupNonEnabled": " · {n} 项非启用",
    "groupAllEnabled": " · 全部启用",
    "groupBulkTitle": "一键切换该类下所有工具的状态",
    "groupBulkCountTitle": "当前 {label} 的数量",
    "groupSys": "DSH 内置工具",
    "groupSkills": "技能 Skills",
    "tagOver": "覆盖",
    "tagInherit": "继承",
    "tagOverTitle": "此工具状态代替了全局的默认状态",
    "tagInheritTitle": "此工具状态继承自全局的默认状态",
    "tagRestore": "恢复继承（清除本预设对该项的覆盖）",
    "tagSrcTitle": "来源：{src}",
    "srcBundled": "内置",
    "srcCustom": "预设",
    "srcUser": "用户",
    "srcProject": "项目",
    "tagNativeHidden": "原生隐藏",
    "tagNativeHiddenTitle": "SKILL.md 声明了 disable-model-invocation：原生就不进模型目录，三态对它没有实际影响",
    "rowFallback": "{tool}：按需读取完整说明后调用",
    "rowDescTitle": "单击查看完整说明 / 自定义说明（此行仅展示）",
    "modalTitle": "{tool}",
    "modalFullLabel": "完整详细说明（只读 · 按需时在检索结果中展示，不截断）",
    "modalFullEmpty": "（该条目未提供说明）",
    "modalCustomLabel": "自定义说明（可选 · 留空 = 检索结果展示上方完整说明原文）",
    "modalPlaceholder": "留空即展示上方原文",
    "modalHint": "仅按需状态生效：留空则检索结果展示上方全文，填写则展示你的文本（供 tool_search 列表与详情使用）。启用状态仍走 DSH 原生定义，此处不影响。",
    "loading": "加载中…",
    "cancel": "取消",
    "save": "保存",
    "errNoRemote": "客户端缺少 ctx.remote.settings。",
    "errWriteFailed": "写入失败：{err}",
    "errNotFound": "未找到 tool-set 设置行。",
    "errNotFoundDetail": "未找到 tool-set 设置行。最后一次 describe 返回：{detail}",
    "trModel": "翻译模型",
    "trModelTip": "选择对工具描述进行翻译的模型",
    "trModelNone": "未选择",
    "trNoModels": "未获取到模型列表",
    "trSearchModel": "搜索模型…",
    "trTranslate": "翻译",
    "trBusy": "翻译中…",
    "trTranslated": "译文",
    "trOriginal": "原文",
    "trCached": "已缓存 · {time}",
    "trNotTranslated": "未翻译",
    "trLang": "目标语言：{lang} · 跟随 DSH",
    "trWarnIncomplete": "译文可能不完整，可再点“翻译”重试",
    "trFail": "翻译失败：{err}",
    "trNoModel": "请先选择翻译模型",
    "trViewOriginal": "当前为原文",
    "trViewTranslated": "当前为译文",
    "modeEnabled": "启用",
    "modeOndemand": "按需",
    "modeDisabled": "禁用",
    "syncToPrefix": "同步到",
    "syncFromPrefix": "同步自",
    "syncInherit": "继承全局",
    "syncOverrideCount": "覆盖 {n} 项",
    "syncOverrideTitle": "来源预设单独覆盖了 {n} 项",
    "syncInheritTitle": "来源预设没有覆盖，继承全局",
    "syncFoot": "只同步双方都挂载的工具；来源独有忽略，目标其余保持原样。点击选项立即同步，可撤销一次。",
    "syncUndo": "撤销",
    "syncUndoTitle": "恢复到同步之前的设置",
    "syncMenuAria": "展开 {target} 的同步菜单",
    "syncItemTitle": "将 {source} 的匹配工具状态同步到 {target}",
    "syncDone": "已从 {source} 同步：匹配 {matched} 项已更新；来源独有 {sourceOnly} 项忽略；目标独有 {targetOnly} 项保持原状",
    "syncNone": "已从 {source} 同步：没有匹配的工具（来源独有 {sourceOnly} 项已忽略），当前预设保持不变",
    "syncUndone": "已撤销：{target} 已恢复到从 {source} 同步前的设置"
  },
  "en": {
    "title": "Tool control",
    "lede": "Global is the default; each preset inherits it and can override per item. Unconfigured presets keep DSH native behavior.",
    "inheritTitle": "Presets inherit the Global defaults",
    "fbTip": "Found a problem or have a suggestion?",
    "fbBtn": "Feedback",
    "fbTitle": "Submit feedback on GitHub Issues (opens in a new window)",
    "global": "Global",
    "globalDesc": "Default for all presets",
    "presetDesc": "Inherits global; override per item",
    "export": "Export config",
    "import": "Import config",
    "exportTitle": "Save as: choose any location to export JSON (last folder remembered)",
    "importTitle": "Open: choose an exported JSON anywhere (last folder remembered); missing tools / presets / skills are ignored",
    "exporting": "Waiting for save location…",
    "exportCanceled": "Export canceled",
    "exported": "Exported to {path} (global {global}, presets {presets})",
    "exportFailed": "Export failed: {err}",
    "importing": "Waiting for import file…",
    "importCanceled": "Import canceled",
    "importFailed": "Import failed: {err}",
    "imported": "Imported: {applied} applied, {ignored} ignored",
    "ignorePrefix": " (ignored: {list})",
    "statEnabled": "Enabled",
    "statOndemand": "On demand",
    "statDisabled": "Disabled",
    "statSave": "Est. saving {k}k tokens / session",
    "hint1": "On-demand items take no space in tool declarations or the skill catalog (neither description nor schema is injected); the model finds them with ",
    "hint2": " and invokes or loads them with tool_call. Both entries are always available, ",
    "hintEm": "not controlled by the tri-state",
    "hint3": ", and are not listed in the groups below.",
    "groupCount": "{n} items",
    "groupNonEnabled": " · {n} not enabled",
    "groupAllEnabled": " · all enabled",
    "groupBulkTitle": "Set every item in this group at once",
    "groupBulkCountTitle": "Current {label} count",
    "groupSys": "DSH built-in tools",
    "groupSkills": "Skills",
    "tagOver": "Override",
    "tagInherit": "Inherited",
    "tagOverTitle": "This tool's state overrides the global default",
    "tagInheritTitle": "This tool's state inherits from the global default",
    "tagRestore": "Restore inheritance (clear this preset override)",
    "tagSrcTitle": "Source: {src}",
    "srcBundled": "bundled",
    "srcCustom": "preset",
    "srcUser": "user",
    "srcProject": "project",
    "tagNativeHidden": "native hidden",
    "tagNativeHiddenTitle": "SKILL.md declares disable-model-invocation: it is not in the model catalog natively; the tri-state has no effect on it",
    "rowFallback": "{tool}: read the full description on demand before calling",
    "rowDescTitle": "Click to view the full description / custom description (display only)",
    "modalTitle": "{tool}",
    "modalFullLabel": "Full description (read-only · shown in search results when on demand, not truncated)",
    "modalFullEmpty": "(no description for this item)",
    "modalCustomLabel": "Custom description (optional · empty = show the full description above in search results)",
    "modalPlaceholder": "Empty = show the text above",
    "modalHint": "Only applies to on-demand items: empty shows the full text above in search results, otherwise your text is shown (used by tool_search lists and details). Enabled items keep their native DSH definition.",
    "loading": "Loading…",
    "cancel": "Cancel",
    "save": "Save",
    "errNoRemote": "Client is missing ctx.remote.settings.",
    "errWriteFailed": "Write failed: {err}",
    "errNotFound": "tool-set settings row not found.",
    "errNotFoundDetail": "tool-set settings row not found. Last describe returned: {detail}",
    "trModel": "Translation model",
    "trModelTip": "Choose the model used to translate tool descriptions",
    "trModelNone": "Not selected",
    "trNoModels": "No models available",
    "trSearchModel": "Search models…",
    "trTranslate": "Translate",
    "trBusy": "Translating…",
    "trTranslated": "Translation",
    "trOriginal": "Original",
    "trCached": "Cached · {time}",
    "trNotTranslated": "Not translated",
    "trLang": "Target language: {lang} · follows DSH",
    "trWarnIncomplete": "Translation may be incomplete; click Translate again to retry",
    "trFail": "Translation failed: {err}",
    "trNoModel": "Select a translation model first",
    "trViewOriginal": "Currently showing original",
    "trViewTranslated": "Currently showing translation",
    "modeEnabled": "Enabled",
    "modeOndemand": "On demand",
    "modeDisabled": "Disabled",
    "syncToPrefix": "Sync to",
    "syncFromPrefix": "Sync from",
    "syncInherit": "Inherits global",
    "syncOverrideCount": "Overrides {n}",
    "syncOverrideTitle": "Source preset overrides {n} tool(s) individually",
    "syncInheritTitle": "Source preset has no overrides; inherits global",
    "syncFoot": "Only tools present in both presets are synced. Source-only tools are ignored; all other target tools stay unchanged. Click an option to sync immediately; undo is available once.",
    "syncUndo": "Undo",
    "syncUndoTitle": "Restore settings from before the sync",
    "syncMenuAria": "Open sync menu for {target}",
    "syncItemTitle": "Sync matching tool states from {source} to {target}",
    "syncDone": "Synced from {source}: {matched} matching tool(s) updated; {sourceOnly} source-only ignored; {targetOnly} target-only left unchanged",
    "syncNone": "Synced from {source}: no matching tools ({sourceOnly} source-only ignored); current preset stays unchanged",
    "syncUndone": "Undone: {target} restored to its settings from before syncing from {source}"
  },
  "ja": {
    "title": "ツール制御",
    "lede": "グローバルが既定値です。各プリセットはグローバルを継承し、項目ごとに上書きできます。未設定のプリセットは DSH 本来の動作を保ちます。",
    "inheritTitle": "プリセットはグローバル設定を継承します",
    "fbTip": "問題や提案がありますか？",
    "fbBtn": "フィードバック",
    "fbTitle": "GitHub Issues でフィードバックを送信（新しいウィンドウで開きます）",
    "global": "グローバル",
    "globalDesc": "すべてのプリセットの既定値",
    "presetDesc": "グローバルを継承、項目ごとに上書き可能",
    "export": "設定をエクスポート",
    "import": "設定をインポート",
    "exportTitle": "名前を付けて保存：任意の場所を選んで JSON をエクスポート（前回のフォルダを記憶）",
    "importTitle": "開く：任意の場所のエクスポート JSON をインポート（前回のフォルダを記憶）。存在しないツール / プリセット / スキルは無視されます",
    "exporting": "保存先を選択中…",
    "exportCanceled": "エクスポートをキャンセルしました",
    "exported": "{path} にエクスポートしました（グローバル {global} 件、プリセット {presets} 個）",
    "exportFailed": "エクスポート失敗：{err}",
    "importing": "インポートファイルを選択中…",
    "importCanceled": "インポートをキャンセルしました",
    "importFailed": "インポート失敗：{err}",
    "imported": "インポート完了：{applied} 件適用、{ignored} 件無視",
    "ignorePrefix": "（無視：{list}）",
    "statEnabled": "有効",
    "statOndemand": "オンデマンド",
    "statDisabled": "無効",
    "statSave": "推定節約 {k}k tokens / セッション",
    "hint1": "オンデマンド項目はツール定義やスキル一覧を占有しません（説明もパラメータ schema も注入されません）。モデルは ",
    "hint2": " で検索し、tool_call で呼び出すか読み込みます。この 2 つの入口は常時利用可能で、",
    "hintEm": "三態の制御対象外",
    "hint3": "、下のグループにも表示されません。",
    "groupCount": "{n} 件",
    "groupNonEnabled": " · {n} 件無効",
    "groupAllEnabled": " · すべて有効",
    "groupBulkTitle": "このグループの全項目を一括切替",
    "groupBulkCountTitle": "現在の {label} 件数",
    "groupSys": "DSH 組み込みツール",
    "groupSkills": "スキル",
    "tagOver": "上書き",
    "tagInherit": "継承",
    "tagOverTitle": "このツールの状態はグローバルの既定値を上書きしています",
    "tagInheritTitle": "このツールの状態はグローバルの既定値を継承しています",
    "tagRestore": "継承に戻す（このプリセットの上書きを解除）",
    "tagSrcTitle": "出所：{src}",
    "srcBundled": "内蔵",
    "srcCustom": "プリセット",
    "srcUser": "ユーザー",
    "srcProject": "プロジェクト",
    "tagNativeHidden": "ネイティブ非表示",
    "tagNativeHiddenTitle": "SKILL.md が disable-model-invocation を宣言：ネイティブではモデル一覧に出ず、三態の影響を受けません",
    "rowFallback": "{tool}：オンデマンドで完全な説明を読んでから呼び出す",
    "rowDescTitle": "クリックで完全な説明 / カスタム説明を表示（表示のみ）",
    "modalTitle": "{tool}",
    "modalFullLabel": "完全な説明（読み取り専用 · オンデマンド時は検索結果に表示、切り詰めなし）",
    "modalFullEmpty": "（この項目の説明はありません）",
    "modalCustomLabel": "カスタム説明（任意 · 空欄＝検索結果に上の完全な説明を表示）",
    "modalPlaceholder": "空欄なら上の本文を表示",
    "modalHint": "オンデマンド状態のみ有効：空欄なら検索結果に上の全文、入力すればそのテキストを表示（tool_search の一覧と詳細で使用）。有効状態は DSH 本来の定義のままです。",
    "loading": "読み込み中…",
    "cancel": "キャンセル",
    "save": "保存",
    "errNoRemote": "クライアントに ctx.remote.settings がありません。",
    "errWriteFailed": "書き込み失敗：{err}",
    "errNotFound": "tool-set の設定行が見つかりません。",
    "errNotFoundDetail": "tool-set の設定行が見つかりません。最後の describe 応答：{detail}",
    "trModel": "翻訳モデル",
    "trModelTip": "ツール説明の翻訳に使うモデルを選択",
    "trModelNone": "未選択",
    "trNoModels": "モデル一覧を取得できません",
    "trSearchModel": "モデルを検索…",
    "trTranslate": "翻訳",
    "trBusy": "翻訳中…",
    "trTranslated": "訳文",
    "trOriginal": "原文",
    "trCached": "キャッシュ済み · {time}",
    "trNotTranslated": "未翻訳",
    "trLang": "対象言語：{lang} · DSH に追従",
    "trWarnIncomplete": "訳文が不完全かもしれません。「翻訳」で再試行できます",
    "trFail": "翻訳に失敗：{err}",
    "trNoModel": "先に翻訳モデルを選択してください",
    "trViewOriginal": "現在は原文を表示",
    "trViewTranslated": "現在は訳文を表示",
    "modeEnabled": "有効",
    "modeOndemand": "オンデマンド",
    "modeDisabled": "無効",
    "syncToPrefix": "同期先",
    "syncFromPrefix": "同期元",
    "syncInherit": "グローバルを継承",
    "syncOverrideCount": "{n} 件を上書き",
    "syncOverrideTitle": "同期元プリセットは {n} 件を個別に上書き",
    "syncInheritTitle": "同期元は上書きせずグローバルを継承",
    "syncFoot": "両方のプリセットに登録されているツールだけを同期します。同期元固有のツールは無視し、同期先のその他のツールはそのまま残します。項目をクリックすると即時に同期され、一度だけ元に戻せます。",
    "syncUndo": "元に戻す",
    "syncUndoTitle": "同期前の設定に戻す",
    "syncMenuAria": "{target} の同期メニューを開く",
    "syncItemTitle": "{source} の一致するツール状態を {target} に同期",
    "syncDone": "{source} から同期：一致する {matched} 件を更新、同期元固有の {sourceOnly} 件を無視、同期先固有の {targetOnly} 件は変更なし",
    "syncNone": "{source} から同期：一致するツールはありません（同期元固有の {sourceOnly} 件を無視）、現在のプリセットは変更されません",
    "syncUndone": "元に戻しました：{target} を {source} から同期する前の設定に復元"
  },
  "es": {
    "title": "Control de herramientas",
    "lede": "Global es la configuración predeterminada; cada preajuste lo hereda y puede sobrescribir por elemento. Los preajustes sin configurar mantienen el comportamiento nativo de DSH.",
    "inheritTitle": "Los presets heredan la configuración global",
    "fbTip": "¿Encontraste un problema o tienes una sugerencia?",
    "fbBtn": "Comentarios",
    "fbTitle": "Enviar comentarios en GitHub Issues (se abre en una ventana nueva)",
    "global": "Global",
    "globalDesc": "Valor predeterminado para todos los preajustes",
    "presetDesc": "Hereda de global; sobrescribe por elemento",
    "export": "Exportar configuración",
    "import": "Importar configuración",
    "exportTitle": "Guardar como: elige cualquier ubicación para exportar JSON (recuerda la última carpeta)",
    "importTitle": "Abrir: elige un JSON exportado en cualquier ubicación (recuerda la última carpeta); las herramientas / preajustes / habilidades inexistentes se ignoran",
    "exporting": "Esperando ubicación de guardado…",
    "exportCanceled": "Exportación cancelada",
    "exported": "Exportado a {path} (global {global}, preajustes {presets})",
    "exportFailed": "Error al exportar: {err}",
    "importing": "Esperando archivo de importación…",
    "importCanceled": "Importación cancelada",
    "importFailed": "Error al importar: {err}",
    "imported": "Importado: {applied} aplicados, {ignored} ignorados",
    "ignorePrefix": " (ignorados: {list})",
    "statEnabled": "Activado",
    "statOndemand": "Bajo demanda",
    "statDisabled": "Desactivado",
    "statSave": "Ahorro estimado {k}k tokens / sesión",
    "hint1": "Los elementos bajo demanda no ocupan espacio en la lista de herramientas ni en el catálogo de habilidades (no se inyecta ni la descripción ni el esquema); el modelo los encuentra con ",
    "hint2": " y los invoca o carga con tool_call. Ambas entradas están siempre disponibles, ",
    "hintEm": "no las controla el tri-estado",
    "hint3": ", y no aparecen en los grupos de abajo.",
    "groupCount": "{n} elementos",
    "groupNonEnabled": " · {n} no activados",
    "groupAllEnabled": " · todos activados",
    "groupBulkTitle": "Cambiar el estado de todo el grupo a la vez",
    "groupBulkCountTitle": "Cantidad actual de {label}",
    "groupSys": "Herramientas integradas de DSH",
    "groupSkills": "Habilidades",
    "tagOver": "Sobrescrito",
    "tagInherit": "Heredado",
    "tagOverTitle": "El estado de esta herramienta reemplaza el valor predeterminado global",
    "tagInheritTitle": "El estado de esta herramienta hereda el valor predeterminado global",
    "tagRestore": "Restaurar herencia (borrar la sobrescritura de este preajuste)",
    "tagSrcTitle": "Origen: {src}",
    "srcBundled": "incluido",
    "srcCustom": "preajuste",
    "srcUser": "usuario",
    "srcProject": "proyecto",
    "tagNativeHidden": "oculto nativo",
    "tagNativeHiddenTitle": "SKILL.md declara disable-model-invocation: no entra en el catálogo del modelo de forma nativa; el tri-estado no le afecta",
    "rowFallback": "{tool}: lee la descripción completa bajo demanda antes de llamar",
    "rowDescTitle": "Clic para ver la descripción completa / descripción personalizada (solo visualización)",
    "modalTitle": "{tool}",
    "modalFullLabel": "Descripción completa (solo lectura · se muestra en los resultados de búsqueda bajo demanda, sin truncar)",
    "modalFullEmpty": "(este elemento no tiene descripción)",
    "modalCustomLabel": "Descripción personalizada (opcional · vacío = mostrar la descripción completa de arriba en los resultados)",
    "modalPlaceholder": "Vacío = mostrar el texto de arriba",
    "modalHint": "Solo aplica a elementos bajo demanda: vacío muestra el texto completo de arriba en los resultados, si escribes se muestra tu texto (usado por las listas y detalles de tool_search). Los elementos activados conservan su definición nativa de DSH.",
    "loading": "Cargando…",
    "cancel": "Cancelar",
    "save": "Guardar",
    "errNoRemote": "Al cliente le falta ctx.remote.settings.",
    "errWriteFailed": "Error de escritura: {err}",
    "errNotFound": "No se encontró la fila de ajustes de tool-set.",
    "errNotFoundDetail": "No se encontró la fila de ajustes de tool-set. Último describe: {detail}",
    "trModel": "Modelo de traducción",
    "trModelTip": "Elige el modelo que traducirá las descripciones",
    "trModelNone": "Sin seleccionar",
    "trNoModels": "No hay modelos disponibles",
    "trSearchModel": "Buscar modelos…",
    "trTranslate": "Traducir",
    "trBusy": "Traduciendo…",
    "trTranslated": "Traducción",
    "trOriginal": "Original",
    "trCached": "En caché · {time}",
    "trNotTranslated": "Sin traducir",
    "trLang": "Idioma destino: {lang} · sigue a DSH",
    "trWarnIncomplete": "La traducción puede estar incompleta; pulsa Traducir para reintentar",
    "trFail": "Error de traducción: {err}",
    "trNoModel": "Selecciona primero un modelo de traducción",
    "trViewOriginal": "Mostrando el original",
    "trViewTranslated": "Mostrando la traducción",
    "modeEnabled": "Activado",
    "modeOndemand": "Bajo demanda",
    "modeDisabled": "Desactivado",
    "syncToPrefix": "Sincronizar a",
    "syncFromPrefix": "Sincronizar desde",
    "syncInherit": "Hereda del global",
    "syncOverrideCount": "Sobrescribe {n}",
    "syncOverrideTitle": "El preajuste de origen sobrescribe {n} elemento(s)",
    "syncInheritTitle": "El preajuste de origen no tiene sobrescrituras; hereda del global",
    "syncFoot": "Solo se sincronizan las herramientas presentes en ambos preajustes. Las exclusivas del origen se ignoran; el resto del destino no cambia. Haz clic en una opción para sincronizar al instante; puedes deshacer una vez.",
    "syncUndo": "Deshacer",
    "syncUndoTitle": "Restaurar la configuración anterior a la sincronización",
    "syncMenuAria": "Abrir el menú de sincronización de {target}",
    "syncItemTitle": "Sincronizar los estados coincidentes de {source} en {target}",
    "syncDone": "Sincronizado desde {source}: {matched} coincidencia(s) actualizada(s); {sourceOnly} exclusiva(s) del origen ignorada(s); {targetOnly} exclusiva(s) del destino sin cambios",
    "syncNone": "Sincronizado desde {source}: no hay herramientas coincidentes ({sourceOnly} exclusiva(s) del origen ignorada(s)); el preajuste actual no cambia",
    "syncUndone": "Deshecho: {target} restaurado a su configuración anterior a sincronizar desde {source}"
  },
  "fr": {
    "title": "Contrôle des outils",
    "lede": "Global est la configuration par défaut ; chaque préréglage en hérite et peut la surcharger élément par élément. Les préréglages non configurés gardent le comportement natif de DSH.",
    "inheritTitle": "Les préréglages héritent des paramètres globaux",
    "fbTip": "Un problème ou une suggestion ?",
    "fbBtn": "Feedback",
    "fbTitle": "Envoyer un retour sur GitHub Issues (s'ouvre dans une nouvelle fenêtre)",
    "global": "Global",
    "globalDesc": "Valeur par défaut de tous les préréglages",
    "presetDesc": "Hérite du global, surcharge élément par élément",
    "export": "Exporter la configuration",
    "import": "Importer la configuration",
    "exportTitle": "Enregistrer sous : choisissez n’importe quel emplacement pour exporter le JSON (dernier dossier mémorisé)",
    "importTitle": "Ouvrir : choisissez un JSON exporté où vous voulez (dernier dossier mémorisé) ; les outils / préréglages / compétences inexistants sont ignorés",
    "exporting": "En attente de l’emplacement d’enregistrement…",
    "exportCanceled": "Export annulé",
    "exported": "Exporté vers {path} (global {global}, préréglages {presets})",
    "exportFailed": "Échec de l’export : {err}",
    "importing": "En attente du fichier d’import…",
    "importCanceled": "Import annulé",
    "importFailed": "Échec de l’import : {err}",
    "imported": "Import terminé : {applied} appliqués, {ignored} ignorés",
    "ignorePrefix": " (ignorés : {list})",
    "statEnabled": "Activé",
    "statOndemand": "À la demande",
    "statDisabled": "Désactivé",
    "statSave": "Économie estimée {k}k tokens / session",
    "hint1": "Les éléments à la demande n’occupent ni la liste des outils ni le catalogue des compétences (ni description ni schéma injectés) ; le modèle les trouve avec ",
    "hint2": " et les appelle ou les charge avec tool_call. Ces deux entrées sont toujours disponibles, ",
    "hintEm": "non contrôlées par le tri-état",
    "hint3": ", et n’apparaissent pas dans les groupes ci-dessous.",
    "groupCount": "{n} éléments",
    "groupNonEnabled": " · {n} non activés",
    "groupAllEnabled": " · tous activés",
    "groupBulkTitle": "Changer l’état de tout le groupe d’un coup",
    "groupBulkCountTitle": "Nombre actuel de {label}",
    "groupSys": "Outils intégrés DSH",
    "groupSkills": "Compétences",
    "tagOver": "Surchargé",
    "tagInherit": "Hérité",
    "tagOverTitle": "L’état de cet outil remplace la valeur par défaut globale",
    "tagInheritTitle": "L’état de cet outil hérite de la valeur par défaut globale",
    "tagRestore": "Rétablir l’héritage (effacer la surcharge de ce préréglage)",
    "tagSrcTitle": "Source : {src}",
    "srcBundled": "intégré",
    "srcCustom": "préréglage",
    "srcUser": "utilisateur",
    "srcProject": "projet",
    "tagNativeHidden": "masqué nativement",
    "tagNativeHiddenTitle": "SKILL.md déclare disable-model-invocation : absent du catalogue du modèle nativement ; le tri-état n’a aucun effet",
    "rowFallback": "{tool} : lire la description complète à la demande avant l’appel",
    "rowDescTitle": "Cliquer pour voir la description complète / description personnalisée (affichage seul)",
    "modalTitle": "{tool}",
    "modalFullLabel": "Description complète (lecture seule · affichée dans les résultats de recherche à la demande, sans troncature)",
    "modalFullEmpty": "(aucune description pour cet élément)",
    "modalCustomLabel": "Description personnalisée (facultatif · vide = afficher la description complète ci-dessus dans les résultats)",
    "modalPlaceholder": "Vide = afficher le texte ci-dessus",
    "modalHint": "S’applique seulement aux éléments à la demande : vide affiche le texte complet ci-dessus dans les résultats, sinon votre texte est affiché (utilisé par les listes et détails de tool_search). Les éléments activés gardent leur définition native DSH.",
    "loading": "Chargement…",
    "cancel": "Annuler",
    "save": "Enregistrer",
    "errNoRemote": "ctx.remote.settings manque côté client.",
    "errWriteFailed": "Échec d’écriture : {err}",
    "errNotFound": "Ligne de réglages tool-set introuvable.",
    "errNotFoundDetail": "Ligne de réglages tool-set introuvable. Dernier describe : {detail}",
    "trModel": "Modèle de traduction",
    "trModelTip": "Choisir le modèle qui traduit les descriptions",
    "trModelNone": "Non sélectionné",
    "trNoModels": "Aucun modèle disponible",
    "trSearchModel": "Rechercher des modèles…",
    "trTranslate": "Traduire",
    "trBusy": "Traduction…",
    "trTranslated": "Traduction",
    "trOriginal": "Original",
    "trCached": "En cache · {time}",
    "trNotTranslated": "Non traduit",
    "trLang": "Langue cible : {lang} · suit DSH",
    "trWarnIncomplete": "La traduction peut être incomplète ; cliquez sur Traduire pour réessayer",
    "trFail": "Échec de la traduction : {err}",
    "trNoModel": "Sélectionnez d’abord un modèle de traduction",
    "trViewOriginal": "Affichage de l’original",
    "trViewTranslated": "Affichage de la traduction",
    "modeEnabled": "Activé",
    "modeOndemand": "À la demande",
    "modeDisabled": "Désactivé",
    "syncToPrefix": "Synchroniser vers",
    "syncFromPrefix": "Synchroniser depuis",
    "syncInherit": "Hérite du global",
    "syncOverrideCount": "Remplace {n}",
    "syncOverrideTitle": "Le préréglage source remplace {n} élément(s)",
    "syncInheritTitle": "Le préréglage source ne remplace rien ; il hérite du global",
    "syncFoot": "Seuls les outils présents dans les deux préréglages sont synchronisés. Ceux propres à la source sont ignorés ; les autres outils de la cible restent inchangés. Cliquez sur une option pour synchroniser immédiatement ; annulation possible une fois.",
    "syncUndo": "Annuler",
    "syncUndoTitle": "Restaurer les réglages d’avant la synchronisation",
    "syncMenuAria": "Ouvrir le menu de synchronisation de {target}",
    "syncItemTitle": "Synchroniser les états correspondants de {source} vers {target}",
    "syncDone": "Synchronisé depuis {source} : {matched} correspondance(s) mise(s) à jour ; {sourceOnly} propre(s) à la source ignorée(s) ; {targetOnly} propre(s) à la cible inchangée(s)",
    "syncNone": "Synchronisé depuis {source} : aucun outil correspondant ({sourceOnly} propre(s) à la source ignoré(s)) ; le préréglage actuel reste inchangé",
    "syncUndone": "Annulé : {target} restauré dans l’état d’avant la synchronisation depuis {source}"
  },
  "de": {
    "title": "Werkzeugsteuerung",
    "lede": "Global ist die Voreinstellung; jedes Preset erbt sie und kann pro Eintrag überschreiben. Nicht konfigurierte Presets behalten das native DSH-Verhalten.",
    "inheritTitle": "Presets übernehmen die globalen Standardwerte",
    "fbTip": "Problem gefunden oder einen Vorschlag?",
    "fbBtn": "Feedback",
    "fbTitle": "Feedback auf GitHub Issues senden (öffnet in neuem Fenster)",
    "global": "Global",
    "globalDesc": "Standardwert für alle Presets",
    "presetDesc": "Erbt global, pro Eintrag überschreibbar",
    "export": "Konfiguration exportieren",
    "import": "Konfiguration importieren",
    "exportTitle": "Speichern unter: beliebigen Ort zum Exportieren von JSON wählen (letzter Ordner wird gemerkt)",
    "importTitle": "Öffnen: exportierte JSON an beliebigem Ort wählen (letzter Ordner wird gemerkt); fehlende Werkzeuge / Presets / Skills werden ignoriert",
    "exporting": "Warte auf Speicherort…",
    "exportCanceled": "Export abgebrochen",
    "exported": "Exportiert nach {path} (global {global}, Presets {presets})",
    "exportFailed": "Export fehlgeschlagen: {err}",
    "importing": "Warte auf Importdatei…",
    "importCanceled": "Import abgebrochen",
    "importFailed": "Import fehlgeschlagen: {err}",
    "imported": "Importiert: {applied} übernommen, {ignored} ignoriert",
    "ignorePrefix": " (ignoriert: {list})",
    "statEnabled": "Aktiviert",
    "statOndemand": "Bei Bedarf",
    "statDisabled": "Deaktiviert",
    "statSave": "Geschätzte Ersparnis {k}k Tokens / Sitzung",
    "hint1": "On-Demand-Einträge belegen weder Werkzeugdeklarationen noch den Skill-Katalog (weder Beschreibung noch Schema werden injiziert); das Modell findet sie mit ",
    "hint2": " und ruft sie mit tool_call auf oder lädt sie. Beide Einstiege sind immer verfügbar, ",
    "hintEm": "nicht vom Tri-State gesteuert",
    "hint3": ", und erscheinen nicht in den Gruppen unten.",
    "groupCount": "{n} Einträge",
    "groupNonEnabled": " · {n} nicht aktiviert",
    "groupAllEnabled": " · alle aktiviert",
    "groupBulkTitle": "Alle Einträge der Gruppe auf einmal umschalten",
    "groupBulkCountTitle": "Aktuelle Anzahl {label}",
    "groupSys": "DSH-integrierte Werkzeuge",
    "groupSkills": "Skills",
    "tagOver": "Überschrieben",
    "tagInherit": "Geerbt",
    "tagOverTitle": "Der Status dieses Werkzeugs ersetzt die globale Voreinstellung",
    "tagInheritTitle": "Der Status dieses Werkzeugs erbt von der globalen Voreinstellung",
    "tagRestore": "Vererbung wiederherstellen (Überschreibung dieses Presets löschen)",
    "tagSrcTitle": "Quelle: {src}",
    "srcBundled": "integriert",
    "srcCustom": "Preset",
    "srcUser": "Benutzer",
    "srcProject": "Projekt",
    "tagNativeHidden": "nativ verborgen",
    "tagNativeHiddenTitle": "SKILL.md deklariert disable-model-invocation: nativ nicht im Modellkatalog; die Dreizustandssteuerung hat keine Wirkung",
    "rowFallback": "{tool}: vollständige Beschreibung bei Bedarf lesen, dann aufrufen",
    "rowDescTitle": "Klicken für vollständige Beschreibung / benutzerdefinierte Beschreibung (nur Anzeige)",
    "modalTitle": "{tool}",
    "modalFullLabel": "Vollständige Beschreibung (schreibgeschützt · bei On-Demand in Suchergebnissen angezeigt, nicht gekürzt)",
    "modalFullEmpty": "(keine Beschreibung für diesen Eintrag)",
    "modalCustomLabel": "Benutzerdefinierte Beschreibung (optional · leer = vollständige Beschreibung oben in Suchergebnissen anzeigen)",
    "modalPlaceholder": "Leer = Text oben anzeigen",
    "modalHint": "Gilt nur für On-Demand-Einträge: leer zeigt den vollständigen Text oben in Suchergebnissen, sonst wird dein Text angezeigt (für tool_search-Listen und -Details). Aktivierte Einträge behalten ihre native DSH-Definition.",
    "loading": "Wird geladen…",
    "cancel": "Abbrechen",
    "save": "Speichern",
    "errNoRemote": "Client fehlt ctx.remote.settings.",
    "errWriteFailed": "Schreiben fehlgeschlagen: {err}",
    "errNotFound": "tool-set-Einstellungszeile nicht gefunden.",
    "errNotFoundDetail": "tool-set-Einstellungszeile nicht gefunden. Letztes describe: {detail}",
    "trModel": "Übersetzungsmodell",
    "trModelTip": "Modell wählen, das Werkzeugbeschreibungen übersetzt",
    "trModelNone": "Nicht ausgewählt",
    "trNoModels": "Keine Modelle verfügbar",
    "trSearchModel": "Modelle suchen…",
    "trTranslate": "Übersetzen",
    "trBusy": "Übersetze…",
    "trTranslated": "Übersetzung",
    "trOriginal": "Original",
    "trCached": "Zwischengespeichert · {time}",
    "trNotTranslated": "Nicht übersetzt",
    "trLang": "Zielsprache: {lang} · folgt DSH",
    "trWarnIncomplete": "Die Übersetzung ist möglicherweise unvollständig; erneut auf Übersetzen klicken",
    "trFail": "Übersetzung fehlgeschlagen: {err}",
    "trNoModel": "Zuerst ein Übersetzungsmodell wählen",
    "trViewOriginal": "Aktuell Original",
    "trViewTranslated": "Aktuell Übersetzung",
    "modeEnabled": "Aktiviert",
    "modeOndemand": "Bei Bedarf",
    "modeDisabled": "Deaktiviert",
    "syncToPrefix": "Synchronisieren nach",
    "syncFromPrefix": "Synchronisieren von",
    "syncInherit": "Erbt global",
    "syncOverrideCount": "Überschreibt {n}",
    "syncOverrideTitle": "Quellvorlage überschreibt {n} Element(e)",
    "syncInheritTitle": "Quellvorlage hat keine Überschreibungen; erbt global",
    "syncFoot": "Nur Tools, die in beiden Vorlagen vorhanden sind, werden synchronisiert. Nur in der Quelle vorhandene werden ignoriert; alle übrigen Tools des Ziels bleiben unverändert. Klicken Sie auf eine Option, um sofort zu synchronisieren; einmal rückgängig machbar.",
    "syncUndo": "Rückgängig",
    "syncUndoTitle": "Einstellungen vor der Synchronisierung wiederherstellen",
    "syncMenuAria": "Synchronisierungsmenü für {target} öffnen",
    "syncItemTitle": "Passende Tool-Zustände von {source} nach {target} synchronisieren",
    "syncDone": "Von {source} synchronisiert: {matched} passende Tools aktualisiert; {sourceOnly} nur in der Quelle vorhandene ignoriert; {targetOnly} nur im Ziel vorhandene unverändert",
    "syncNone": "Von {source} synchronisiert: keine passenden Tools ({sourceOnly} nur in der Quelle vorhandene ignoriert); aktuelle Vorlage bleibt unverändert",
    "syncUndone": "Rückgängig gemacht: {target} auf den Stand vor der Synchronisierung von {source} zurückgesetzt"
  },
  "ru": {
    "title": "Управление инструментами",
    "lede": "Глобальные настройки — по умолчанию; каждый пресет наследует их и может переопределять по элементу. Ненастроенные пресеты сохраняют нативное поведение DSH.",
    "inheritTitle": "Пресеты наследуют глобальные настройки",
    "fbTip": "Нашли проблему или есть предложение?",
    "fbBtn": "Отзыв",
    "fbTitle": "Отправить отзыв на GitHub Issues (откроется в новом окне)",
    "global": "Глобально",
    "globalDesc": "Значение по умолчанию для всех пресетов",
    "presetDesc": "Наследует глобальные, переопределяется по элементу",
    "export": "Экспорт конфигурации",
    "import": "Импорт конфигурации",
    "exportTitle": "Сохранить как: выбрать любое место для экспорта JSON (последняя папка запоминается)",
    "importTitle": "Открыть: выбрать экспортированный JSON в любом месте (последняя папка запоминается); отсутствующие инструменты / пресеты / навыки игнорируются",
    "exporting": "Ожидание места сохранения…",
    "exportCanceled": "Экспорт отменён",
    "exported": "Экспортировано в {path} (глобально {global}, пресетов {presets})",
    "exportFailed": "Ошибка экспорта: {err}",
    "importing": "Ожидание файла импорта…",
    "importCanceled": "Импорт отменён",
    "importFailed": "Ошибка импорта: {err}",
    "imported": "Импорт завершён: применено {applied}, пропущено {ignored}",
    "ignorePrefix": " (пропущено: {list})",
    "statEnabled": "Включено",
    "statOndemand": "По требованию",
    "statDisabled": "Отключено",
    "statSave": "Оценка экономии {k}k tokens / сессия",
    "hint1": "Элементы «по требованию» не занимают список инструментов и каталог навыков (ни описание, ни схема не внедряются); модель находит их через ",
    "hint2": ", а вызывает или загружает через tool_call. Оба входа доступны всегда, ",
    "hintEm": "не управляются трёхсостоянием",
    "hint3": " и не отображаются в группах ниже.",
    "groupCount": "{n} элем.",
    "groupNonEnabled": " · {n} не включено",
    "groupAllEnabled": " · все включены",
    "groupBulkTitle": "Переключить все элементы группы сразу",
    "groupBulkCountTitle": "Текущее количество «{label}»",
    "groupSys": "Встроенные инструменты DSH",
    "groupSkills": "Навыки",
    "tagOver": "Переопределено",
    "tagInherit": "Унаследовано",
    "tagOverTitle": "Состояние этого инструмента заменяет глобальное значение по умолчанию",
    "tagInheritTitle": "Состояние этого инструмента наследует глобальное значение по умолчанию",
    "tagRestore": "Вернуть наследование (снять переопределение пресета)",
    "tagSrcTitle": "Источник: {src}",
    "srcBundled": "встроено",
    "srcCustom": "пресет",
    "srcUser": "пользователь",
    "srcProject": "проект",
    "tagNativeHidden": "скрыто нативно",
    "tagNativeHiddenTitle": "SKILL.md объявляет disable-model-invocation: нативно не попадает в каталог модели; трёхсостояние на него не влияет",
    "rowFallback": "{tool}: прочитать полное описание по требованию, затем вызвать",
    "rowDescTitle": "Нажмите, чтобы увидеть полное описание / своё описание (только просмотр)",
    "modalTitle": "{tool}",
    "modalFullLabel": "Полное описание (только чтение · показывается в результатах поиска для «по требованию», без обрезки)",
    "modalFullEmpty": "(описание для этого элемента не указано)",
    "modalCustomLabel": "Своё описание (необязательно · пусто = показывать полное описание выше в результатах поиска)",
    "modalPlaceholder": "Пусто = показывать текст выше",
    "modalHint": "Действует только для «по требованию»: пусто — показывается текст выше в результатах поиска, иначе — ваш текст (используется в списках и деталях tool_search). Включённые элементы сохраняют родное определение DSH.",
    "loading": "Загрузка…",
    "cancel": "Отмена",
    "save": "Сохранить",
    "errNoRemote": "У клиента нет ctx.remote.settings.",
    "errWriteFailed": "Ошибка записи: {err}",
    "errNotFound": "Строка настроек tool-set не найдена.",
    "errNotFoundDetail": "Строка настроек tool-set не найдена. Последний describe: {detail}",
    "trModel": "Модель перевода",
    "trModelTip": "Выберите модель для перевода описаний",
    "trModelNone": "Не выбрана",
    "trNoModels": "Модели недоступны",
    "trSearchModel": "Поиск моделей…",
    "trTranslate": "Перевести",
    "trBusy": "Перевод…",
    "trTranslated": "Перевод",
    "trOriginal": "Оригинал",
    "trCached": "В кэше · {time}",
    "trNotTranslated": "Не переведено",
    "trLang": "Целевой язык: {lang} · как в DSH",
    "trWarnIncomplete": "Перевод может быть неполным; нажмите «Перевести» ещё раз",
    "trFail": "Ошибка перевода: {err}",
    "trNoModel": "Сначала выберите модель перевода",
    "trViewOriginal": "Сейчас показан оригинал",
    "trViewTranslated": "Сейчас показан перевод",
    "modeEnabled": "Включено",
    "modeOndemand": "По требованию",
    "modeDisabled": "Отключено",
    "syncToPrefix": "Синхронизировать в",
    "syncFromPrefix": "Синхронизировать из",
    "syncInherit": "Наследует глобальные",
    "syncOverrideCount": "Переопределяет {n}",
    "syncOverrideTitle": "Исходный пресет переопределяет {n}",
    "syncInheritTitle": "Исходный пресет не переопределяет параметры; наследует глобальные",
    "syncFoot": "Синхронизируются только инструменты, присутствующие в обоих пресетах. Уникальные для источника игнорируются; остальные инструменты целевого пресета не меняются. Нажмите на вариант для немедленной синхронизации; отмена доступна один раз.",
    "syncUndo": "Отменить",
    "syncUndoTitle": "Восстановить настройки до синхронизации",
    "syncMenuAria": "Открыть меню синхронизации для {target}",
    "syncItemTitle": "Синхронизировать совпадающие состояния инструментов из {source} в {target}",
    "syncDone": "Синхронизировано из {source}: обновлено совпадений: {matched}; уникальных для источника проигнорировано: {sourceOnly}; уникальные для цели без изменений: {targetOnly}",
    "syncNone": "Синхронизировано из {source}: совпадающих инструментов нет (уникальных для источника проигнорировано: {sourceOnly}); текущий пресет не изменён",
    "syncUndone": "Отменено: {target} восстановлен к настройкам до синхронизации из {source}"
  },
  "pt": {
    "title": "Controle de ferramentas",
    "lede": "Global é o padrão; cada predefinição herda e pode sobrescrever por item. Predefinições não configuradas mantêm o comportamento nativo do DSH.",
    "inheritTitle": "Predefinições herdam as configurações globais",
    "fbTip": "Encontrou um problema ou tem uma sugestão?",
    "fbBtn": "Feedback",
    "fbTitle": "Enviar feedback no GitHub Issues (abre em uma nova janela)",
    "global": "Global",
    "globalDesc": "Valor padrão de todas as predefinições",
    "presetDesc": "Herda o global; sobrescreve por item",
    "export": "Exportar configuração",
    "import": "Importar configuração",
    "exportTitle": "Salvar como: escolha qualquer local para exportar JSON (última pasta lembrada)",
    "importTitle": "Abrir: escolha um JSON exportado em qualquer local (última pasta lembrada); ferramentas / predefinições / habilidades inexistentes são ignoradas",
    "exporting": "Aguardando local de salvamento…",
    "exportCanceled": "Exportação cancelada",
    "exported": "Exportado para {path} (global {global}, predefinições {presets})",
    "exportFailed": "Falha ao exportar: {err}",
    "importing": "Aguardando arquivo de importação…",
    "importCanceled": "Importação cancelada",
    "importFailed": "Falha ao importar: {err}",
    "imported": "Importado: {applied} aplicados, {ignored} ignorados",
    "ignorePrefix": " (ignorados: {list})",
    "statEnabled": "Ativado",
    "statOndemand": "Sob demanda",
    "statDisabled": "Desativado",
    "statSave": "Economia estimada {k}k tokens / sessão",
    "hint1": "Itens sob demanda não ocupam a lista de ferramentas nem o catálogo de habilidades (nem descrição nem esquema são injetados); o modelo os encontra com ",
    "hint2": " e os chama ou carrega com tool_call. Ambas as entradas estão sempre disponíveis, ",
    "hintEm": "não controladas pelo tri-estado",
    "hint3": " e não aparecem nos grupos abaixo.",
    "groupCount": "{n} itens",
    "groupNonEnabled": " · {n} não ativados",
    "groupAllEnabled": " · todos ativados",
    "groupBulkTitle": "Alterar o estado de todo o grupo de uma vez",
    "groupBulkCountTitle": "Quantidade atual de {label}",
    "groupSys": "Ferramentas integradas do DSH",
    "groupSkills": "Habilidades",
    "tagOver": "Sobrescrito",
    "tagInherit": "Herdado",
    "tagOverTitle": "O estado desta ferramenta substitui o padrão global",
    "tagInheritTitle": "O estado desta ferramenta herda o padrão global",
    "tagRestore": "Restaurar herança (limpar a sobrescrita desta predefinição)",
    "tagSrcTitle": "Origem: {src}",
    "srcBundled": "integrado",
    "srcCustom": "predefinição",
    "srcUser": "usuário",
    "srcProject": "projeto",
    "tagNativeHidden": "oculto nativo",
    "tagNativeHiddenTitle": "SKILL.md declara disable-model-invocation: não entra no catálogo do modelo nativamente; o tri-estado não o afeta",
    "rowFallback": "{tool}: ler a descrição completa sob demanda antes de chamar",
    "rowDescTitle": "Clique para ver a descrição completa / descrição personalizada (apenas exibição)",
    "modalTitle": "{tool}",
    "modalFullLabel": "Descrição completa (somente leitura · exibida nos resultados da busca quando sob demanda, sem truncar)",
    "modalFullEmpty": "(este item não tem descrição)",
    "modalCustomLabel": "Descrição personalizada (opcional · vazio = exibir a descrição completa acima nos resultados)",
    "modalPlaceholder": "Vazio = exibir o texto acima",
    "modalHint": "Vale apenas para itens sob demanda: vazio exibe o texto completo acima nos resultados, caso contrário seu texto é exibido (usado nas listas e detalhes do tool_search). Itens ativados mantêm a definição nativa do DSH.",
    "loading": "Carregando…",
    "cancel": "Cancelar",
    "save": "Salvar",
    "errNoRemote": "O cliente não tem ctx.remote.settings.",
    "errWriteFailed": "Falha ao gravar: {err}",
    "errNotFound": "Linha de configurações do tool-set não encontrada.",
    "errNotFoundDetail": "Linha de configurações do tool-set não encontrada. Último describe: {detail}",
    "trModel": "Modelo de tradução",
    "trModelTip": "Escolha o modelo que traduz as descrições",
    "trModelNone": "Não selecionado",
    "trNoModels": "Nenhum modelo disponível",
    "trSearchModel": "Pesquisar modelos…",
    "trTranslate": "Traduzir",
    "trBusy": "Traduzindo…",
    "trTranslated": "Tradução",
    "trOriginal": "Original",
    "trCached": "Em cache · {time}",
    "trNotTranslated": "Não traduzido",
    "trLang": "Idioma de destino: {lang} · segue o DSH",
    "trWarnIncomplete": "A tradução pode estar incompleta; clique em Traduzir para tentar novamente",
    "trFail": "Falha na tradução: {err}",
    "trNoModel": "Selecione primeiro um modelo de tradução",
    "trViewOriginal": "Mostrando o original",
    "trViewTranslated": "Mostrando a tradução",
    "modeEnabled": "Ativado",
    "modeOndemand": "Sob demanda",
    "modeDisabled": "Desativado",
    "syncToPrefix": "Sincronizar para",
    "syncFromPrefix": "Sincronizar de",
    "syncInherit": "Herda do global",
    "syncOverrideCount": "Substitui {n}",
    "syncOverrideTitle": "O predefinição de origem substitui {n} item(ns)",
    "syncInheritTitle": "O predefinição de origem não tem substituições; herda do global",
    "syncFoot": "Apenas ferramentas disponíveis em ambas as predefinições são sincronizadas. As exclusivas da origem são ignoradas; as demais do destino permanecem iguais. Clique em uma opção para sincronizar imediatamente; é possível desfazer uma vez.",
    "syncUndo": "Desfazer",
    "syncUndoTitle": "Restaurar as configurações anteriores à sincronização",
    "syncMenuAria": "Abrir menu de sincronização de {target}",
    "syncItemTitle": "Sincronizar os estados correspondentes de {source} para {target}",
    "syncDone": "Sincronizado de {source}: {matched} correspondência(s) atualizada(s); {sourceOnly} exclusiva(s) da origem ignorada(s); {targetOnly} exclusiva(s) do destino inalterada(s)",
    "syncNone": "Sincronizado de {source}: nenhuma ferramenta correspondente ({sourceOnly} exclusiva(s) da origem ignorada(s)); a predefinição atual não foi alterada",
    "syncUndone": "Desfeito: {target} restaurado às configurações anteriores à sincronização de {source}"
  }
};
    const HOST_LANG = () => { try { return String((document.documentElement && document.documentElement.getAttribute('lang')) || '').toLowerCase(); } catch (e) { return ''; } };
    const pickLocale = (tag) => {
      const x = String(tag || '').toLowerCase().replace(/_/g, '-');
      if (I18N[x]) return x;
      const base = x.split('-')[0];
      if (base === 'zh') return 'zh';
      return I18N[base] ? base : 'en';
    };
    let curLang = pickLocale(HOST_LANG());
    const langSubs = new Set();
    const refreshLang = () => {
      const next = pickLocale(HOST_LANG());
      if (next === curLang) return;
      curLang = next;
      for (const fn of langSubs) { try { fn(); } catch (e) { /* ignore */ } }
    };
    if (typeof MutationObserver !== 'undefined') {
      try { new MutationObserver(refreshLang).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) { /* ignore */ }
    }
    let dshT = null;
    const tr = (key, vars) => {
      if (dshT) { try { const s = dshT(key, vars || {}); if (s !== key) return s; } catch (e) { /* fall back */ } }
      let s = (I18N[curLang] && I18N[curLang][key]) || I18N.en[key] || I18N.zh[key] || key;
      if (vars) for (const k in vars) s = s.split('{' + k + '}').join(String(vars[k]));
      return s;
    };
    const MODES = ['enabled', 'ondemand', 'disabled'];
    const FEEDBACK_URL = 'https://github.com/1010231693/dsh-tool-set/issues/new';
    const modeLabel = (m) => tr(m === 'enabled' ? 'modeEnabled' : m === 'ondemand' ? 'modeOndemand' : 'modeDisabled');
    const srcLabel = (s) => {
      if (s === 'bundled') return tr('srcBundled');
      if (s === 'custom') return tr('srcCustom');
      if (s === 'user-dsh' || s === 'user-agents') return tr('srcUser');
      if (s === 'project-dsh' || s === 'project-agents') return tr('srcProject');
      return s;
    };

    // 同步菜单挂在触发它的预设胶囊上（position:absolute，宽度 238）。
    // DSH 设置区位于可滚动/裁切容器内，不能只按 window.innerWidth 判断右边界；
    // 这里收集祖先真实可视范围：默认左对齐，右侧放不下改右对齐，仍放不下则夹在容器内。
    function syncMenuPlacement(box) {
      const viewportW = Number(window.innerWidth) > 0 ? Number(window.innerWidth) : 1200;
      const fallback = { left: 0, width: Math.min(238, Math.max(0, viewportW - 24)) };
      if (!box || typeof box.getBoundingClientRect !== 'function') return fallback;
      const r = box.getBoundingClientRect();
      if (!r || !Number.isFinite(r.left)) return fallback;
      const docEl = document.documentElement;
      const docW = docEl && Number(docEl.clientWidth) > 0 ? Number(docEl.clientWidth) : viewportW;
      let minLeft = 8;
      let maxRight = Math.min(viewportW, docW) - 8;
      let p = box.parentElement;
      const gcs = typeof window.getComputedStyle === 'function' ? window.getComputedStyle.bind(window) : null;
      while (p && p !== docEl && p !== document.body) {
        const cs = gcs ? gcs(p) : null;
        const clips = cs && ((cs.overflowX && cs.overflowX !== 'visible') || (cs.overflowY && cs.overflowY !== 'visible'));
        if (clips && typeof p.getBoundingClientRect === 'function') {
          const pr = p.getBoundingClientRect();
          if (pr && Number.isFinite(pr.left) && Number.isFinite(pr.right)) {
            const cl = Number(p.clientLeft) || 0;
            const cw = Number(p.clientWidth) || 0;
            const innerLeft = pr.left + cl;
            const innerRight = cw > 0 ? innerLeft + cw : pr.right - cl;
            minLeft = Math.max(minLeft, Math.ceil(innerLeft + 8));
            maxRight = Math.min(maxRight, Math.floor(innerRight - 8));
          }
        }
        p = p.parentElement;
      }
      const avail = maxRight - minLeft;
      if (!(avail > 0)) return fallback;
      const width = Math.min(238, avail, Math.max(1, viewportW - 24));
      const right = Number.isFinite(r.right) ? r.right : r.left + (Number.isFinite(r.width) ? r.width : 0);
      let desired = r.left + width > maxRight ? right - width : r.left;
      const maxLeft = Math.max(minLeft, maxRight - width);
      desired = Math.min(Math.max(desired, minLeft), maxLeft);
      return { left: Math.round(desired - r.left), width: Math.round(width) };
    }

    function ToolControlPanel() {
      const [row, setRow] = useState(null);
      const [err, setErr] = useState('');
      const [universeState, setUniverse] = useState({ groups: [], presets: [] });
      const [scope, setScope] = useState('global');
      // 每次进入面板：宇宙首次加载完成后，默认选中用户当前的默认预设（agentPresets.defaultId）；
      // 只在首次初始化时应用一次，之后手动切 tab / 写配置触发的 reload 不再重置选中项。
      const scopeInitRef = useRef(false);
      const [expanded, setExpanded] = useState(() => new Set());
      const [editing, setEditing] = useState(null); // {tool, value, full} | null
      // ---- 说明翻译（只服务面板展示，不参与系统提示词注入） ----
      const [models, setModels] = useState([]);
      const [modelsDefault, setModelsDefault] = useState(null);
      const [trModel, setTrModel] = useState(() => { try { return JSON.parse(localStorage.getItem('dsh-tool-set:tr-model') || 'null') || null; } catch (e) { return null; } });
      const [modelMenuOpen, setModelMenuOpen] = useState(false);
      const [modelQuery, setModelQuery] = useState('');
      const [trans, setTrans] = useState({ has: false, text: '', at: '', view: 'orig', busy: false, warning: '' });
      const activeLang = () => {
        try {
          const loc = CLIENT_CTX && CLIENT_CTX.locale;
          const snap = loc && typeof loc.getSnapshot === 'function' ? loc.getSnapshot() : null;
          const a = String((snap && snap.active) || curLang || 'zh').toLowerCase().replace(/_/g, '-');
          return a.split('-')[0] === 'zh' ? 'zh' : a.split('-')[0];
        } catch (e) { return 'zh'; }
      };
      const LANG_LABEL = { zh: '中文', en: 'English', ja: '日本語', es: 'Español', fr: 'Français', de: 'Deutsch', ru: 'Русский', pt: 'Português' };
      const fmtAt = (at) => { try { const d = new Date(at); if (isNaN(d.getTime())) return ''; return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); } catch (e) { return ''; } };
      const loadModels = useCallback(async () => {
        try {
          const res = await fetch('/tool-set/models', { cache: 'no-store' });
          const j = await res.json();
          if (j && j.ok && Array.isArray(j.groups)) {
            setModels(j.groups);
            setModelsDefault(j && j.default && j.default.provider ? j.default : null);
          }
        } catch (e) { /* ignore */ }
      }, []);
      const pickModel = (g, m) => {
        const v = { provider: g.id, id: m.id, name: m.name };
        setTrModel(v);
        try { localStorage.setItem('dsh-tool-set:tr-model', JSON.stringify(v)); } catch (e) { /* ignore */ }
        setModelMenuOpen(false);
      };
      useEffect(() => { loadModels(); }, [loadModels]);
      useEffect(() => {
        if (trModel || !models.length) return;
        if (modelsDefault) {
          for (const g of models) {
            if (g.id !== modelsDefault.provider) continue;
            const hit = (g.models || []).find((m) => m.id === modelsDefault.model);
            if (hit) { pickModel(g, hit); return; }
          }
        }
        for (const g of models) if (g.models && g.models.length) { pickModel(g, g.models[0]); return; }
      }, [models, modelsDefault, trModel]);
      useEffect(() => {
        if (!modelMenuOpen) return undefined;
        const close = () => setModelMenuOpen(false);
        document.addEventListener('click', close);
        return () => document.removeEventListener('click', close);
      }, [modelMenuOpen]);
      useEffect(() => {
        if (!editing) { setTrans({ has: false, text: '', at: '', view: 'orig', busy: false, warning: '' }); return undefined; }
        let alive = true;
        setTrans({ has: false, text: '', at: '', view: 'orig', busy: false, warning: '' });
        fetch('/tool-set/translate', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ meta: true, tool: editing.tool, lang: activeLang(), text: editing.full || '' }),
        }).then((r) => r.json()).then((j) => {
          if (!alive || !j || !j.ok || !j.cached) return;
          setTrans({ has: true, text: j.text, at: j.at, view: 'orig', busy: false, warning: j.incomplete ? 'incomplete' : '' });
        }).catch(() => {});
        return () => { alive = false; };
      }, [editing && editing.tool]);
      const toggleTrans = () => { if (!trans.has || trans.busy) return; setTrans((s) => ({ ...s, view: s.view === 'orig' ? 'trans' : 'orig' })); };
      const doTranslate = async () => {
        if (!editing || trans.busy) return;
        if (!trModel) { setNotice(tr('trNoModel')); return; }
        setTrans((s) => ({ ...s, busy: true, warning: '' }));
        try {
          const res = await fetch('/tool-set/translate', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ provider: trModel.provider, model: trModel.id, lang: activeLang(), tool: editing.tool, text: editing.full || '', force: true }),
          });
          const j = await res.json();
          if (!j || !j.ok) { setTrans((s) => ({ ...s, busy: false })); setNotice(tr('trFail', { err: String((j && j.error) || res.status) })); return; }
          setTrans({ has: true, text: j.text, at: j.at, view: 'trans', busy: false, warning: j.incomplete ? 'incomplete' : '' });
        } catch (e) {
          setTrans((s) => ({ ...s, busy: false }));
          setNotice(tr('trFail', { err: String((e && e.message) || e) }));
        }
      };
      const [notice, setNotice] = useState(''); // 导入结果等一次性提示
      // 预设同步菜单 / 结果提示 / 最近一次可撤销操作（只保留一次，其余编辑或切页签后失效）
      const [syncMenu, setSyncMenu] = useState(null);
      const [syncMenuPos, setSyncMenuPos] = useState({ left: 0, width: 238 });
      const [syncFeedback, setSyncFeedback] = useState(null); // { text, undo }
      const [lastSync, setLastSync] = useState(null); // { target, source, before }
      const syncCaretRefs = useRef({});
      const syncFocusOnOpen = useRef(false);
      const syncBusyRef = useRef(false);
      const [, setLangTick] = useState(0);
      useEffect(() => {
        const bump = () => setLangTick((x) => x + 1);
        langSubs.add(bump);
        refreshLang();
        let un = null;
        try {
          const loc = CLIENT_CTX && CLIENT_CTX.locale;
          if (loc && typeof loc.subscribe === 'function') un = loc.subscribe(bump);
        } catch (e) { /* ignore */ }
        return () => { langSubs.delete(bump); try { if (typeof un === 'function') un(); } catch (e) { /* ignore */ } };
      }, []);
      useEffect(() => {
        if (!syncMenu) return undefined;
        const closeOnClick = () => setSyncMenu(null);
        const onKey = (e) => {
          if (e.key === 'Escape' || e.key === 'Tab') {
            const target = syncMenu;
            setSyncMenu(null);
            if (e.key === 'Escape') {
              e.preventDefault();
              const caret = syncCaretRefs.current[target];
              if (caret && typeof caret.focus === 'function') caret.focus();
            }
          }
        };
        const reposition = () => {
          const caret = syncCaretRefs.current[syncMenu];
          const box = caret && typeof caret.closest === 'function' ? caret.closest('.pset') : null;
          if (box) setSyncMenuPos(syncMenuPlacement(box));
        };
        const win = typeof window.addEventListener === 'function' ? window : null;
        document.addEventListener('click', closeOnClick);
        document.addEventListener('keydown', onKey);
        if (win) win.addEventListener('resize', reposition);
        return () => {
          document.removeEventListener('click', closeOnClick);
          document.removeEventListener('keydown', onKey);
          if (win) win.removeEventListener('resize', reposition);
        };
      }, [syncMenu]);
      useEffect(() => {
        if (!syncMenu || !syncFocusOnOpen.current) return;
        syncFocusOnOpen.current = false;
        const menu = document.querySelector('.tc .pset .pmenu');
        const first = menu && menu.querySelector('.pm-item');
        if (first && typeof first.focus === 'function') first.focus();
      }, [syncMenu]);

      const load = useCallback(async () => {
        const r = CLIENT_CTX && CLIENT_CTX.remote;
        if (!r || !r.settings) { setErr(tr('errNoRemote')); setRow(null); return; }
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
                    if (u && Array.isArray(u.presets) && u.presets.length) {
                      if (!scopeInitRef.current) {
                        scopeInitRef.current = true;
                        const dp = u.defaultPreset;
                        if (typeof dp === 'string' && dp && u.presets.some((p) => p && p.id === dp)) setScope(dp);
                      }
                      setUniverse(u); break;
                    }
                  }
                  if (i < 2) await new Promise((r) => setTimeout(r, 1200));
                }
              } catch (e) { /* 保留上一次宇宙 */ }
              return;
            }
            if (rows.length) {
              setErr(tr('errNotFound') + ' rows=' + rows.length + ' keys=' + Object.keys(raw || {}).join(',') + ' first=' + JSON.stringify(rows[0]).slice(0, 220));
              setRow(null); return;
            }
          } catch (e) { last = { thrown: String(e && e.message || e) }; }
          await new Promise((res) => setTimeout(res, 900));
        }
        setErr(tr('errNotFoundDetail', { detail: JSON.stringify(last).slice(0, 400) }));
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

      const inheritedMode = (tool) => states.global[tool] ?? 'enabled';
      const modeOf = (tool) => scope === 'global'
        ? inheritedMode(tool)
        : (states.presets[scope]?.[tool] ?? inheritedMode(tool));
      // 只有生效态确实偏离继承值才算「覆盖」；历史遗留的与全局同值的显式键视为继承。
      const isOverride = (tool) => scope === 'global'
        ? inheritedMode(tool) !== 'enabled'
        : modeOf(tool) !== inheritedMode(tool);
      // 只统计面板上实际列出的条目（配置里指向未注册工具的幽灵状态不计入）。
      const overrideCount = (p) => {
        let n = 0;
        for (const g of universe.groups || []) for (const it of g.items || []) {
          if (p !== 'global' && it.visibility && it.visibility[p] === false) continue;
          const tool = it.full || it.name;
          const base = states.global[tool] ?? 'enabled';
          if (p === 'global') { if (base !== 'enabled') n += 1; continue; }
          const own = (states.presets[p] || {})[tool];
          if (own !== undefined && own !== base) n += 1;
        }
        return n;
      };
      // 与 DSH「上下文用量」同口径：dsh-token-meter 的 CHARS_PER_TOKEN = 4
      // （estimateToolsTokens = JSON(header.tools).length / 4）。面板数字才能和会话面板直接对照。
      const tok = (n) => Math.round(n / 4);
      const descChars = (it) => (it.descChars != null ? it.descChars : String(it.description || '').length);
      // 启用成本 ≈ 说明 + 参数 schema（完整注入）；按需 = 0（不进声明与目录，只在 tool_search 时取用）；禁用 = 0。
      const costTotal = (it) => Math.max(120, tok(descChars(it) + (it.schemaChars || 0)));
      const visibleItems = (g) => (g.items || []).filter((it) => (scope === 'global'
        ? Object.values(it.visibility || {}).some(Boolean)
        : (it.visibility ? it.visibility[scope] !== false : true)));
      const stats = (() => {
        let en = 0, od = 0, dis = 0, enT = 0, odT = 0, disT = 0, save = 0;
        for (const g of universe.groups || []) for (const it of visibleItems(g)) {
          const m = modeOf(it.full || it.name);
          const total = costTotal(it);
          if (m === 'enabled') { en++; enT += total; }
          else if (m === 'ondemand') { od++; save += total; }
          else { dis++; disT += total; save += total; }
        }
        return { en, od, dis, base: enT + odT + disT, enT, odT, disT, save };
      })();

      const write = useCallback(async (patch) => {
        const r = CLIENT_CTX && CLIENT_CTX.remote;
        if (!r || !row) return false;
        try {
          const res = await r.settings.update(row.ns, patch, row.revision);
          if (res && res.ok === false) {
            setErr(tr('errWriteFailed', { err: String(res.error && res.error.message || '') }));
            return false;
          }
          await load();
          return true;
        } catch (e) {
          setErr(tr('errWriteFailed', { err: String(e && e.message || e) }));
          return false;
        }
      }, [row, load]);

      const clearSync = () => {
        setSyncMenu(null);
        setSyncFeedback(null);
        setLastSync(null);
      };
      const syncVisibleIn = (it, p) => (it.visibility ? it.visibility[p] !== false : true);
      // 同步只改「目标 ∩ 来源」都挂载的工具：复制来源当前生效态；与全局继承同值时删键保持稀疏，
      // 目标独有键原样保留，来源独有工具直接忽略。返回统计，供结果条展示。
      const applySync = (next, target, source) => {
        const sourceTools = [];
        const targetTools = [];
        for (const g of universe.groups || []) for (const it of g.items || []) {
          const tool = it.full || it.name;
          if (syncVisibleIn(it, source)) sourceTools.push(tool);
          if (syncVisibleIn(it, target)) targetTools.push(tool);
        }
        const sourceSet = new Set(sourceTools);
        const targetSet = new Set(targetTools);
        const matched = targetTools.filter((t) => sourceSet.has(t));
        const sourceOnly = sourceTools.filter((t) => !targetSet.has(t));
        const targetOnly = targetTools.filter((t) => !sourceSet.has(t));
        if (matched.length) {
          next.presets[target] = next.presets[target] || {};
          for (const tool of matched) {
            const base = next.global[tool] ?? 'enabled';
            const own = next.presets[source] ? next.presets[source][tool] : undefined;
            const val = own !== undefined ? own : base;
            if (val === base) delete next.presets[target][tool];
            else next.presets[target][tool] = val;
          }
          if (!Object.keys(next.presets[target]).length) delete next.presets[target];
        }
        return { matched: matched.length, sourceOnly: sourceOnly.length, targetOnly: targetOnly.length };
      };
      const doSync = async (target, source) => {
        if (syncBusyRef.current || !target || !source || target === source) return;
        if (!presets.some((p) => p.id === source)) return;
        const result = applySync(JSON.parse(JSON.stringify(states)), target, source);
        const prevScope = scope;
        setSyncMenu(null);
        setNotice('');
        setLastSync(null);
        setScope(target);
        if (!result.matched) {
          setSyncFeedback({ text: tr('syncNone', { source, sourceOnly: result.sourceOnly }), undo: false });
          return;
        }
        syncBusyRef.current = true;
        try {
          const before = JSON.parse(JSON.stringify(states));
          const next = JSON.parse(JSON.stringify(states));
          applySync(next, target, source);
          const ok = await write({ statesJson: JSON.stringify(next) });
          if (!ok) {
            setScope(prevScope);
            setSyncFeedback(null);
            return;
          }
          setLastSync({ target, source, before });
          setSyncFeedback({
            text: tr('syncDone', { source, matched: result.matched, sourceOnly: result.sourceOnly, targetOnly: result.targetOnly }),
            undo: true,
          });
        } finally {
          syncBusyRef.current = false;
        }
      };
      const undoSync = async () => {
        if (syncBusyRef.current || !lastSync) return;
        const snap = lastSync;
        syncBusyRef.current = true;
        setLastSync(null);
        setSyncFeedback(null);
        try {
          const ok = await write({ statesJson: JSON.stringify(snap.before) });
          if (!ok) return;
          setScope(snap.target);
          setNotice('');
          setSyncFeedback({ text: tr('syncUndone', { target: snap.target, source: snap.source }), undo: false });
        } finally {
          syncBusyRef.current = false;
        }
      };
      const selectScope = (p) => {
        clearSync();
        setScope(p);
      };
      const toggleSyncMenu = (p, e) => {
        e.stopPropagation();
        if (syncMenu === p) { setSyncMenu(null); return; }
        const box = e.currentTarget && typeof e.currentTarget.closest === 'function' ? e.currentTarget.closest('.pset') : null;
        syncFocusOnOpen.current = e.detail === 0;
        setSyncMenuPos(syncMenuPlacement(box));
        setSyncMenu(p);
      };
      const onSyncMenuKey = (e) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        const items = Array.from(e.currentTarget.querySelectorAll('.pm-item'));
        if (!items.length) return;
        e.preventDefault();
        let i = items.indexOf(document.activeElement);
        if (e.key === 'Home') i = 0;
        else if (e.key === 'End') i = items.length - 1;
        else if (e.key === 'ArrowDown') i = (i + 1) % items.length;
        else i = i <= 0 ? items.length - 1 : i - 1;
        items[i].focus();
      };

      const setMode = (tool, m) => {
        clearSync();
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') {
          // 全局默认即启用：与原生基线同值不落键，保持稀疏存储。
          if (m === 'enabled') delete next.global[tool]; else next.global[tool] = m;
        } else {
          next.presets[scope] = next.presets[scope] || {};
          // 与继承值（全局层）相同则不落键并清掉旧键，只有真正偏离才记为覆盖。
          if (m === (next.global[tool] ?? 'enabled')) delete next.presets[scope][tool]; else next.presets[scope][tool] = m;
          if (!Object.keys(next.presets[scope]).length) delete next.presets[scope];
        }
        write({ statesJson: JSON.stringify(next) });
      };
      const restore = (tool) => {
        clearSync();
        const next = JSON.parse(JSON.stringify(states));
        if (scope === 'global') delete next.global[tool]; else if (next.presets[scope]) delete next.presets[scope][tool];
        write({ statesJson: JSON.stringify(next) });
      };
      const bulk = (g, m) => {
        clearSync();
        const next = JSON.parse(JSON.stringify(states));
        const names = visibleItems(g).map((it) => it.full || it.name);
        if (scope === 'global') {
          for (const n of names) { if (m === 'enabled') delete next.global[n]; else next.global[n] = m; }
        } else {
          next.presets[scope] = next.presets[scope] || {};
          for (const n of names) {
            if (m === (next.global[n] ?? 'enabled')) delete next.presets[scope][n]; else next.presets[scope][n] = m;
          }
          if (!Object.keys(next.presets[scope]).length) delete next.presets[scope];
        }
        write({ statesJson: JSON.stringify(next) });
      };
      const saveSummary = (tool, text) => {
        clearSync();
        const next = Object.assign({}, summaries);
        if (text) next[tool] = text; else delete next[tool];
        write({ summariesJson: JSON.stringify(next) });
        setEditing(null);
      };

      // 导出/导入都走 Host 的 HTTP 路由：导出由 Host 落盘（Electron 里 a[download] 不一定可用），
      // 导入由 Host 按当前宇宙过滤，缺的工具/预设/技能自动忽略。
      // 导出：弹原生「另存为」，用户可选任意磁盘位置；Host 记住上次目录。
      const exportCfg = async () => {
        try {
          clearSync();
          setNotice(tr('exporting'));
          const res = await fetch('/tool-set/pick-export', { method: 'POST' });
          const j = await res.json();
          if (j && j.canceled) { setNotice(tr('exportCanceled')); return; }
          if (j && j.ok) setNotice(tr('exported', { path: j.path, global: j.global, presets: j.presets }));
          else setNotice(tr('exportFailed', { err: String((j && j.error) || res.status) }));
        } catch (e) { setNotice(tr('exportFailed', { err: String((e && e.message) || e) })); }
      };

      // 导入：弹原生「打开」，用户可选任意位置的导出 JSON；Host 记住上次目录。
      const importCfg = async () => {
        try {
          clearSync();
          setNotice(tr('importing'));
          const res = await fetch('/tool-set/pick-import', { method: 'POST' });
          const j = await res.json();
          if (j && j.canceled) { setNotice(tr('importCanceled')); return; }
          if (!j || !j.ok) { setNotice(tr('importFailed', { err: String((j && j.error) || res.status) })); return; }
          await write({ statesJson: j.statesJson, summariesJson: j.summariesJson });
          const ig = (j.ignored && j.ignored.length) || 0;
          const tail = ig ? tr('ignorePrefix', { list: j.ignored.slice(0, 6).join(', ') + (ig > 6 ? '…' : '') }) : '';
          setNotice(tr('imported', { applied: j.applied, ignored: ig }) + tail);
        } catch (e) { setNotice(tr('importFailed', { err: String((e && e.message) || e) })); }
      };

      const seg = (tool, mini) => h('span', { className: 'seg segm', key: tool },
        MODES.map((m) => h('button', {
          key: m, className: modeOf(tool) === m ? 'on-' + m : '', title: modeLabel(m),
          onClick: (e) => { e.stopPropagation(); setMode(tool, m); },
        }, mini ? '' : modeLabel(m))));

      const rowEl = (g, it) => {
        const tool = it.full || it.name;
        const m = modeOf(tool);
        const sum = summaries[tool] || it.summary || tr('rowFallback', { tool });
        const ov = isOverride(tool);
        const tag = scope !== 'global'
          ? h('span', { className: 'tag ' + (ov ? 'override' : 'inherit'), title: tr(ov ? 'tagOverTitle' : 'tagInheritTitle') }, ov ? tr('tagOver') : tr('tagInherit'))
          : null;
        const srcTag = it.src
          ? h('span', { className: 'tag', title: tr('tagSrcTitle', { src: it.src }) }, srcLabel(it.src))
          : null;
        const nativeTag = it.modelInvocable === false
          ? h('span', { className: 'tag', title: tr('tagNativeHiddenTitle') }, tr('tagNativeHidden'))
          : null;
        return h('div', { className: 'row', key: tool + '-row' },
          h('span', { className: 'tname' }, it.name),
          h('span', {
            className: 'tdesc' + (m === 'ondemand' ? '' : ' dimmed'),
            title: tr('rowDescTitle'),
            onClick: () => setEditing({ tool, value: summaries[tool] || '', full: it.description || '' }),
          }, sum),
          srcTag,
          nativeTag,
          tag,
          h('span', { className: 'row-ops' },
            ov && scope !== 'global' ? h('button', { className: 'linkbtn', title: tr('tagRestore'), style: { fontSize: '13px', lineHeight: 1, padding: '0 2px' }, onClick: () => restore(tool) }, '↺') : null,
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
        const glabel = g.id === 'sys' ? tr('groupSys') : g.id === 'skills' ? tr('groupSkills') : g.label;
        return h('div', { className: 'group' + (open ? ' open' : ''), key: g.id },
          h('div', { className: 'group-head', role: 'button', tabIndex: 0, onClick: () => setExpanded((s) => { const n = new Set(s); if (n.has(g.id)) n.delete(g.id); else n.add(g.id); return n; }) },
            h('span', { className: 'chev' }, '▶'),
            h('span', { className: 'gl' }, glabel),
            h('span', { className: 'cnt' }, tr('groupCount', { n: items.length }) + (non ? tr('groupNonEnabled', { n: non }) : tr('groupAllEnabled'))),
            h('span', { className: 'sp' }),
            h('span', { className: 'seg', title: tr('groupBulkTitle') },
              MODES.map((m) => h('button', { key: m, className: uni === m ? 'on-' + m : '', onClick: (e) => { e.stopPropagation(); bulk(g, m); } },
                modeLabel(m),
                h('span', { className: 'n', title: tr('groupBulkCountTitle', { label: modeLabel(m) }) }, String(counts[m])))),
            ),
          ),
          open ? h('div', { className: 'group-body' }, items.map((it) => rowEl(g, it))) : null,
        );
      };

      const content = () => {
        if (err) return h('div', { className: 'err' }, err);
        if (!row) return h('div', { className: 'cnt' }, tr('loading'));
        const tabs = ['global'].concat(presets.map((p) => p.id));
        return h(React.Fragment, null,
          h('p', { className: 'lede' }, tr('lede')),
          h('div', { className: 'tabs' },
            tabs.map((p, i) => {
              const icon = i === 1
                ? h('span', { key: 'inherit-ic', className: 'inherit-ic', title: tr('inheritTitle'), 'aria-label': tr('inheritTitle') },
                  h('svg', { width: 24, height: 18, viewBox: '0 0 24 18', fill: 'none', xmlns: 'http://www.w3.org/2000/svg', 'aria-hidden': 'true' },
                    h('circle', { cx: 3.6, cy: 9, r: 2.3, fill: 'currentColor' }),
                    h('path', { d: 'M5.9 9H8.6C10.9 9 10.3 4.2 12.8 4.2H17.6M8.6 9C10.9 9 10.3 13.8 12.8 13.8H17.6', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round' }),
                    h('circle', { cx: 19.3, cy: 4.2, r: 1.9, fill: 'currentColor', opacity: 0.92 }),
                    h('circle', { cx: 19.3, cy: 13.8, r: 1.9, fill: 'currentColor', opacity: 0.92 })))
                : null;
              if (p === 'global') {
                return h(React.Fragment, { key: p },
                  icon,
                  h('button', { type: 'button', className: scope === p ? 'on' : '', 'aria-pressed': scope === p, onClick: () => selectScope(p) }, tr('global')));
              }
              const ov = overrideCount(p);
              const others = presets.filter((s) => s.id !== p);
              const open = syncMenu === p;
              return h(React.Fragment, { key: p },
                icon,
                h('span', { className: 'pset' + (scope === p ? ' on' : '') + (open ? ' open' : '') + (!others.length ? ' solo' : '') },
                  h('button', {
                    type: 'button', className: 'pname', 'aria-pressed': scope === p,
                    onClick: () => selectScope(p),
                  }, p, ov ? h('span', { className: 'ov', title: tr('syncOverrideTitle', { n: ov }) }, String(ov)) : null),
                  others.length ? h('button', {
                    type: 'button', className: 'pcar',
                    title: tr('syncMenuAria', { target: p }),
                    'aria-label': tr('syncMenuAria', { target: p }),
                    'aria-haspopup': 'menu', 'aria-expanded': open,
                    ref: (el) => { if (el) syncCaretRefs.current[p] = el; else delete syncCaretRefs.current[p]; },
                    onClick: (e) => toggleSyncMenu(p, e),
                  }, '▾') : null,
                  open ? h('div', {
                    className: 'pmenu', role: 'menu', 'aria-label': tr('syncMenuAria', { target: p }),
                    style: { left: syncMenuPos.left + 'px', width: syncMenuPos.width + 'px' },
                    onClick: (e) => e.stopPropagation(), onKeyDown: onSyncMenuKey,
                  },
                    h('div', { className: 'pm-head' }, h('span', null, tr('syncToPrefix')), h('b', null, p)),
                    others.map((s) => {
                      const n = overrideCount(s.id);
                      return h('button', {
                        key: s.id, type: 'button', role: 'menuitem', className: 'pm-item',
                        title: tr('syncItemTitle', { source: s.id, target: p }),
                        onClick: () => doSync(p, s.id),
                      },
                        h('span', { className: 'pm-label' }, h('span', null, tr('syncFromPrefix')), h('b', null, s.id)),
                        h('span', { className: 'pm-meta' + (n ? ' has' : ''), title: tr(n ? 'syncOverrideTitle' : 'syncInheritTitle', { n }) }, n ? tr('syncOverrideCount', { n }) : tr('syncInherit')),
                      );
                    }),
                    h('div', { className: 'pm-foot' }, tr('syncFoot')),
                  ) : null,
                ),
              );
            }),
          ),
          h('div', { className: 'card' },
            h('div', { className: 'scope-head' },
              h('span', { className: 'scope-title', title: (scope === 'global' ? tr('global') + ' ' + tr('globalDesc') : scope + ' ' + tr('presetDesc')) }, h('b', { className: scope === 'global' ? '' : 'l2' }, scope === 'global' ? tr('global') : scope), scope === 'global' ? ' ' + tr('globalDesc') : ' ' + tr('presetDesc')),
              h('span', { className: 'io' },
                h('span', { className: 'mw' },
                  h('button', {
                    className: 'mchip',
                    title: tr('trModelTip'),
                    onClick: (e) => { e.stopPropagation(); setModelMenuOpen((v) => !v); if (!modelMenuOpen) loadModels(); },
                  },
                    h('span', { className: 'mcl' }, tr('trModel')),
                    h('span', { className: 'mname' }, trModel ? trModel.name : tr('trModelNone')),
                    h('span', { className: 'caret' }, '▾')),
                  modelMenuOpen ? h('div', { className: 'mmenu', onClick: (e) => e.stopPropagation() },
                    h('input', { className: 'msearch', placeholder: tr('trSearchModel'), value: modelQuery, onChange: (e) => setModelQuery(e.target.value) }),
                    models.map((g) => {
                      const q = modelQuery.trim().toLowerCase();
                      const list = (g.models || []).filter((m) => !q || String(m.name).toLowerCase().includes(q));
                      if (!list.length) return null;
                      return h(React.Fragment, { key: 'mg-' + g.id },
                        h('div', { className: 'mg' }, g.label),
                        list.map((m) => h('button', {
                          key: g.id + '/' + m.id,
                          className: 'mi' + (trModel && trModel.provider === g.id && trModel.id === m.id ? ' on' : ''),
                          onClick: () => pickModel(g, m),
                        },
                          h('span', null, m.name),
                          trModel && trModel.provider === g.id && trModel.id === m.id ? h('span', { className: 'mk' }, '✓') : null)));
                    }),
                    !models.length ? h('div', { className: 'mempty' }, tr('trNoModels')) : null) : null),
                h('button', { className: 'iobtn', onClick: exportCfg, title: tr('exportTitle') }, tr('export')),
                h('button', { className: 'iobtn', onClick: importCfg, title: tr('importTitle') }, tr('import')),
              ),
            ),
            // 导出 / 导入结果单独占一行：点击即清除。
            notice ? h('div', { className: 'iomsg-row' },
              h('span', { className: 'iomsg', title: notice, onClick: () => setNotice('') }, notice)) : null,
            syncFeedback ? h('div', { className: 'iomsg-row' },
              h('span', {
                className: 'iomsg syncmsg', title: syncFeedback.text,
                onClick: () => { setSyncFeedback(null); setLastSync(null); },
              }, syncFeedback.text),
              syncFeedback.undo ? h('button', {
                type: 'button', className: 'undobtn', title: tr('syncUndoTitle'),
                onClick: (e) => { e.stopPropagation(); undoSync(); },
              }, '↺ ' + tr('syncUndo')) : null,
            ) : null,
            h('div', { className: 'stats' },
              h('span', null, h('b', { className: 'g' }, String(stats.en)), ' ' + tr('statEnabled')),
              h('span', null, h('b', { className: 'b' }, String(stats.od)), ' ' + tr('statOndemand')),
              h('span', null, h('b', { className: 'r' }, String(stats.dis)), ' ' + tr('statDisabled')),
              h('span', { className: 'sbar' },
                h('i', { className: 'sg', style: { width: (stats.enT / Math.max(1, stats.base) * 100) + '%' } }),
                h('i', { className: 'sb', style: { width: (stats.odT / Math.max(1, stats.base) * 100) + '%' } }),
                h('i', { className: 'sr', style: { width: (stats.disT / Math.max(1, stats.base) * 100) + '%' } }),
              ),
              h('span', { className: 'save' }, tr('statSave', { k: (stats.save / 1000).toFixed(1) })),
            ),
            (universe.groups || []).map(groupEl),
            h('div', { className: 'tc-hint' },
              h('span', { className: 'hi' }, 'ⓘ'),
              h('span', null,
                tr('hint1'),
                h('span', { className: 'k' }, 'tool_search / tool_call'),
                tr('hint2'),
                h('em', null, tr('hintEm')),
                tr('hint3')),
            ),
            h('div', { className: 'tc-foot' },
              h('span', { className: 'tc-foot-tip' }, tr('fbTip')),
              h('a', { className: 'tc-fb', href: FEEDBACK_URL, target: '_blank', rel: 'noopener noreferrer', title: tr('fbTitle') },
                h('svg', { width: 13, height: 13, viewBox: '0 0 16 16', fill: 'currentColor', xmlns: 'http://www.w3.org/2000/svg', 'aria-hidden': 'true' },
                  h('path', { d: 'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z' })),
                h('span', null, tr('fbBtn')),
                h('span', { className: 'ext' }, '↗')),
            ),
          ),
        );
      };

      const modalEl = editing ? h('div', { className: 'tc tcpop', onClick: (e) => { if (e.target === e.currentTarget) setEditing(null); } },
        h('div', { className: 'tcpop-box', onClick: (e) => e.stopPropagation() },
          h('div', { className: 'tcpop-head' },
            h('span', { className: 'tt' }, tr('modalTitle', { tool: editing.tool })),
            h('span', { className: 'macts' },
              h('button', {
                className: 'trbtn' + (trans.has && trans.view === 'trans' ? ' on' : ''),
                disabled: !trans.has || trans.busy,
                title: trans.has && trans.view === 'trans' ? tr('trOriginal') : tr('trTranslated'),
                onClick: toggleTrans,
              }, trans.has && trans.view === 'trans' ? tr('trOriginal') : tr('trTranslated')),
              h('button', {
                className: 'trbtn primary',
                disabled: trans.busy || !editing.full,
                title: !editing.full ? tr('modalFullEmpty') : (trModel ? tr('trTranslate') : tr('trNoModel')),
                onClick: doTranslate,
              }, trans.busy ? tr('trBusy') : tr('trTranslate'))),
            h('button', { className: 'x', onClick: () => setEditing(null) }, '✕'),
          ),
          h('label', null, tr('modalFullLabel')),
          h('div', { className: 'tcpop-full' + (trans.busy ? ' trbusy' : '') },
            trans.busy ? tr('trBusy') : (trans.has && trans.view === 'trans' ? trans.text : (editing.full || tr('modalFullEmpty')))),
          h('div', { className: 'trmeta' },
            h('span', { className: 'trbadge' + (trans.has ? ' cached' : '') + (trans.busy ? ' busy' : '') },
              trans.busy ? tr('trBusy') : (trans.has ? tr('trCached', { time: fmtAt(trans.at) }) : tr('trNotTranslated'))),
            h('span', null, tr('trLang', { lang: LANG_LABEL[activeLang()] || activeLang() })),
            trans.warning ? h('span', { className: 'trwarn' }, tr('trWarnIncomplete')) : null,
            h('span', { className: 'trview' },
              trans.has && trans.view === 'trans' ? tr('trViewTranslated') : tr('trViewOriginal'))),
          h('label', null, tr('modalCustomLabel')),
          h('textarea', {
            rows: 3, defaultValue: editing.value,
            placeholder: tr('modalPlaceholder'),
            onChange: (e) => { editing.value = e.target.value; },
          }),
          h('p', { className: 'tc-hint-pop' }, tr('modalHint')),
          h('div', { className: 'tcpop-actions' },
            h('button', { className: 'cancel', onClick: () => setEditing(null) }, tr('cancel')),
            h('button', { className: 'save', onClick: () => saveSummary(editing.tool, String(editing.value || '').trim()) }, tr('save')),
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
      inject: ['slots', 'remote', 'remote.settings', 'locale'],
      apply(ctx) {
        CLIENT_CTX = ctx;
        // 优先用 DSH 的 locale 服务：词典注册进 DSH，语言切换由宿主广播，label 也随语言变化。
        try {
          const loc = ctx.locale;
          if (loc && typeof loc.register === 'function' && typeof loc.bind === 'function') {
            ctx.effect(() => loc.register('tool-set', I18N));
            dshT = loc.bind('tool-set');
          }
        } catch (e) { /* 保留 <html lang> 本地兜底 */ }
        // 把当前 DSH 语言上报 Host：注入的系统提示词 / tool_search·tool_call 文案跟随语言。
        try {
          const reportLang = () => {
            try {
              let active = '';
              const loc = ctx.locale;
              if (loc && typeof loc.getSnapshot === 'function') {
                const snap = loc.getSnapshot();
                active = snap && snap.active ? String(snap.active) : '';
              }
              if (!active) active = curLang || '';
              if (active) {
                fetch('/tool-set/lang', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: active }) }).catch(() => {});
              }
            } catch (e) { /* ignore */ }
          };
          reportLang();
          langSubs.add(reportLang);
          const loc2 = ctx.locale;
          if (loc2 && typeof loc2.subscribe === 'function') ctx.effect(() => loc2.subscribe(reportLang));
        } catch (e) { /* ignore */ }
        ctx.slots.inject('settings.section', () => ctx.slots.register(
          { name: 'settings.section', id: 'tool-set', order: 90, label: () => tr('title') },
          ToolControlPanel,
        ));
      },
    };
  },
});