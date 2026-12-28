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
- **On-demand**: kept out of the tool list and the skill catalog — neither description nor schema takes context space. The model searches with the always-available `tool_search` (results carry the full description, untruncated), inspects the schema with `tool_search({ id })`, then invokes the tool or loads the skill with `tool_call({ id, kind, args })`.
- **Disabled**: gone from the tool list, the system prompt, and the skill catalog; neither searchable nor callable.

Applies to DSH built-in tools, MCP tools, and skills. Set a global default, then override per preset as needed.

## Install

Requires DSH `0.3.0` or later (`engines.dsh: >=0.3.0`).

```bash
dsh plugin --profile web add dsh-tool-set
```

Then open **Settings → Tool Control**. Changes affect new requests; the current session is untouched.

## Usage

- **Two scopes**: "Global" is the default for all presets; each preset page inherits it and can override individual items. An amber number on a preset tab shows how many overrides it has.
- **Sync presets**: click the small arrow on a preset tab, then choose a source preset to sync the states of tools mounted in both presets to the current one. Source-only tools are ignored, all other target tools stay unchanged, and the sync can be undone once.
- **Group actions**: items are grouped by DSH built-in tools / each MCP server / skills, collapsed by default. The three buttons on a group header set the whole group to one state; the number on each button is the current count in that state.
- **Single item**: expand a group and click Enabled / On-demand / Disabled at the end of a row.
- **Custom description**: click a row's description to edit your custom text. When the item is on-demand, search results and details show your text first; leave it empty to show the full original description (untruncated).
- **Description translation**: pick a translation model in the panel header (the list is read live from DSH). In the description dialog, click Translate to translate the full description into the current UI language, and use Original / Translation to switch back and forth. Translations are only for reading in the panel; they never enter the system prompt.
- **Move configuration**: "Export" opens a native Save As dialog so you can save the state as JSON anywhere on disk; on another machine, "Import" opens a native Open dialog to pick the file. Both dialogs remember the last folder used. Tools, presets, or skills that don't exist on the target machine are ignored automatically — the import won't fail as a whole.

## Design documents

- `GLOSSARY.md`: terminology (three states, on-demand item, forwarded call, effective state, preset override, native baseline).
- `docs/adr/0001-on-demand-materialization.md`: why on-demand removes declarations and forwards calls.
- `docs/adr/0002-two-level-effective-scope.md`: the global + preset two-level design.
- `docs/DETAIL.md`: detail-page copy.

## Changelog

### v0.5.5

- Fixes on-demand skills such as `dsh-doc` being hard to find and missing their resource directory after loading, making skill files easier to discover and read correctly.

### v0.5.4

- Widens DSH compatibility: now supports DSH 0.3.0 and later.

### v0.5.3

- Adds one-click synchronization between presets: use the small arrow on a preset tab to sync the states of tools mounted in both presets from a source preset to the current one, with one-step undo.

### v0.5.2

- Marks each tool's required fields in tool_search results and switches the feedback button to the official GitHub icon.

## Known limitations

- On-demand and disabled items stay out of tool declarations and the skill catalog; the panel manages only tools and skills that are currently registered (tools an MCP server has not loaded yet are governed by the MCP server itself).
- Descriptions of on-demand items are returned in full from search results (never truncated); use the custom description field to shorten what the panel/search shows.
- If a disabled tool is called directly, DSH returns its native unknown-tool error; the wording is not customizable.
- Changes affect new requests (switching preset mid-session re-resolves the scope).

## License

[MIT](./LICENSE) © dsh-tool-set contributors
