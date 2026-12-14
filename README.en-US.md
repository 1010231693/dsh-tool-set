# dsh-tool-set · Tool Control

English · [简体中文](./README.md)

A DeepSeek Harness plugin that manages tools and skills with three states — **Enabled / On-demand / Disabled** — across two scopes (global and per-preset). Unused tool definitions are kept out of the context, cutting token usage on every session. Anything you don't configure keeps DSH's native behavior, so installing it changes nothing by default.

<p align="center">
  <img src="./assets/screenshot-settings-en.png" alt="Tool Control panel" width="60%">
</p>

<p align="center">
  <img src="./assets/screenshot-detail-en.png" alt="Description dialog" width="60%">
</p>

## What it solves

DSH puts every available tool's definition and parameter schema into the context on each request. The more tools you have, the larger the bill — even for tools you never use. This plugin lets you decide per item:

- **Enabled**: native behavior. Full description and parameters present; always callable.
- **On-demand**: the tool definition keeps an `[on-demand]` tag plus its full description, the parameter schema is not injected; how to use it is stated once in the system prompt. The model calls `tool_info(name)` to fetch parameters, then the item becomes callable for the rest of the session.
- **Disabled**: gone from the tool list, the system prompt, and the skill catalog. The model can neither see nor call it.

Applies to DSH built-in tools, MCP tools, and skills. Set a global default, then override per preset as needed.

## Install

```bash
dsh plugin --profile web add dsh-tool-set
```

Then open **Settings → Tool Control**. Changes affect new requests; the current session is untouched.

## Usage

- **Two scopes**: "Global" is the default for all presets; each preset page inherits it and can override individual items. An amber number on a preset tab shows how many overrides it has.
- **Group actions**: items are grouped by DSH built-in tools / each MCP server / skills, collapsed by default. The three buttons on a group header set the whole group to one state; the number on each button is the current count in that state.
- **Single item**: expand a group and click Enabled / On-demand / Disabled at the end of a row.
- **Custom summary**: click a row's description to edit its on-demand summary. Leave it empty to fall back to the first sentence of the full description.
- **Description translation**: pick a translation model in the panel header (the list is read live from DSH). In the description dialog, click Translate to translate the full description into the current UI language, and use Original / Translation to switch back and forth. Translations are only for reading in the panel; they never enter the system prompt.
- **Move configuration**: "Export" opens a native Save As dialog so you can save the state as JSON anywhere on disk; on another machine, "Import" opens a native Open dialog to pick the file. Both dialogs remember the last folder used. Tools, presets, or skills that don't exist on the target machine are ignored automatically — the import won't fail as a whole.

## Design documents

- `GLOSSARY.md`: terminology (three states, on-demand catalog, materialization, effective state, preset override, native baseline).
- `docs/adr/0001-on-demand-materialization.md`: why on-demand uses materialization.
- `docs/adr/0002-two-level-effective-scope.md`: the global + preset two-level design.
- `docs/DETAIL.md`: detail-page copy.

## Changelog

### v0.3.0

- Adds localization support; fixes preset switching not applying tool settings.

### v0.2.0

- Adds configuration import and export, and description translation for tools.

### v0.1.0

- Initial release. Three-state control for tools / MCP / skills, global and per-preset overrides, on-demand materialization via `tool_info`, system-prompt cleanup, and configuration export/import.

## Known limitations

- On-demand items still keep their tool declaration (only the parameter schema is saved); their full definition cannot be removed from the context.
- If a disabled tool is called directly, DSH returns its native unknown-tool error; the wording is not customizable.
- Changes affect new requests; already-materialized items stay callable for the current session.
