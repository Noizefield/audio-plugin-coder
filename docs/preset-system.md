# APC Preset System

APC 2 treats presets as structured, portable assets instead of unnamed blobs of parameter values. The system gives plugins a shared file contract, a consistent vocabulary for browsing, explicit rules for storage and recall, and tools for validating factory content before it ships.

The framework defines the format and the workflow. A generated plugin still needs to implement and connect its browser, save/load behavior, and product-specific parameters. The APC Hub's preset browser is a safe mock demonstration; it does not inspect or change installed plugins' real preset folders.

## The three layers

Preset behavior is described by three related but separate layers:

1. **Preset assets** use `apc-preset/1.0`, defined in `schemas/apc-preset.schema.json`. It describes the asset kind, stable ID, name, metadata, parameters and any references to other assets.
2. **PMX/1** is the shared taxonomy in `schemas/pmx1-vocabulary.json`. It provides the words that a browser can use to categorize and filter content.
3. **APC standards** in `schemas/apc-standards.json` record choices that vary by product, such as a typed or flat layout, file extensions, storage location, export mode and factory-pack installation.

The APC package version and preset format version are different things. APC can release new tools while existing preset assets remain `apc-preset/1.0`. A format change can be versioned separately when the asset contract itself needs to change.

## Asset kinds and layouts

The shared schema supports five kinds: `sound`, `kit`, `sequence`, `patch` and `preset`. A plugin chooses its hierarchy during planning:

- **Typed layout** stores distinct asset types in `sounds/`, `kits/`, `sequences/`, `patches/` and `samples/`. This lets products reuse or update parts independently. For example, several kits can refer to the same sound, and a patch can refer to kits and sequences.
- **Flat layout** stores one complete preset file at the top of a pack, with any required samples alongside it. This is useful for effects and simpler instruments that do not need shared building blocks.

A pack uses one layout consistently. The selected layout controls the browser tree and how references, import/export and validation work. Each plugin selects its own file extensions; APC does not force one product's suffixes onto every other plugin.

An asset has a stable, UUID-style ID such as `snd_...` or `kit_...`. Its ID survives a rename or move, so references, ratings and favorites do not depend on the display name or path. Names are for people; IDs are for relationships and durable user data.

## A small example

This excerpt illustrates a sound asset. Parameter IDs and values must match the plugin that owns it; a production asset is validated against that plugin's schema and parameter manifest.

```json
{
  "schema": "apc-preset/1.0",
  "kind": "sound",
  "id": "snd_12345678-1234-4234-8234-123456789abc",
  "name": "Afterglow Reese",
  "author": "APC Demo",
  "meta": {
    "category": "bass",
    "subcategory": "reese",
    "axes": {
      "bri": "dark",
      "war": "warm",
      "agg": "firm",
      "wid": "wide",
      "dep": "deep",
      "mov": "evolving"
    },
    "moods": ["mysterious"],
    "genre": ["cinematic"],
    "tags": ["after-hours", "layered"],
    "desc": "A wide, slowly shifting low-end layer."
  },
  "params": {
    "cutoff_hz": 180.0,
    "resonance_pct": 22.0
  }
}
```

This makes the sound searchable without guessing what its controls mean. It stores parameter values in real-world units, and its tags are stable vocabulary slugs rather than display labels or menu indexes.

## PMX/1: searchable sound and content metadata

PMX/1 is shared across products so users and tools can find related content in a consistent way. In the current vocabulary version 1.1.0 it contains 20 categories, 10 sound-character axes, 18 moods, 15 genres and 6 articulations. The categories include instrument sounds and effect families such as reverb, delay, modulation, dynamics, EQ/filter, distortion, pitch, utility and creative effects.

Values are stored as lowercase slugs. Display labels can be reworded or translated without rewriting asset files. The vocabulary is append-only: entries may be added, but existing values are not renamed, removed or reordered. Axis word lists have an intentional order that communicates intensity; presets store the word itself, not its position.

The six core factory axes are:

| Key | Axis | What it describes |
|---|---|---|
| `bri` | Brightness | Spectral tilt, from dark to brilliant |
| `war` | Warmth | Low-mid richness, from cold to hot |
| `agg` | Aggression | Drive and bite, from gentle to brutal |
| `wid` | Width | Stereo image, from mono to ultra-wide |
| `dep` | Depth | Sub weight, from thin to sub-heavy |
| `mov` | Movement | Modulation activity, from static to chaotic |

Four optional axes describe roughness, space, metallic character and density. A product can hide categories it does not use, and can extend genres, subcategories and tags where appropriate. Factory content must use valid closed-list values; unsupported extensions are reported as lint warnings where the standard permits them.

Factory sounds and presets need a category, all six core axes, one or two moods and a description. Patches require a category, moods and a description; kits require a category and description; sequences require a description. The taxonomy allows up to eight free-form tags. An `INIT` asset is the declared-default state and is exempt from factory metadata completeness.

## Parameters, references and portability

The `params` object maps immutable parameter IDs to values. APC's rules favor lowercase `snake_case` IDs that remain stable across releases. Values are stored in real-world units (for example `180.0` Hz or `-1.5` dB). Choice controls store their label string, not an index into a menu. A parameter manifest can be checked against the previously released manifest so deleting or changing a released parameter does not silently break old content.

Typed assets can reference other assets by path and ID. References are relative, use forward slashes and cannot escape the pack. IDs provide a way to resolve moved assets; validation catches missing or ambiguous dependencies. Filenames are sanitized display names, while IDs remain the identity of the asset.

Samples use content hashes. A reference records a relative path and SHA-256 digest so the plugin can verify the bytes it found. Restore can then look up matching content or use an embedded copy when the export or host chunk includes one. If a sample cannot be resolved, the plugin should show a visible missing-sample state instead of failing silently. Self-contained exports can embed referenced assets; pack archives can keep references and remain smaller, but require the corresponding pack to be available.

## Preset files and DAW project state

The host state chunk uses the same document shape as a preset, with `state_version` and `app_version` added at the root. The host can therefore save a project with a complete parameter snapshot and restore it using the same structured model.

Sound-affecting Engine/Quality settings such as oversampling or voice count can be saved with a project when the product selects `engine.state_scope=chunk`. This helps a project recall the same sound on another machine. With `machine` scope those settings stay machine-wide and are not written into the project chunk. Interface preferences such as theme and scale are machine settings, not DAW project state.

Restore is defaults-first: start with the current plugin's declared defaults, apply the values present in the stored asset or chunk, and keep unknown stored values available for a later save. That makes additive plugin changes more tolerant of older preset files and avoids leaving newly introduced parameters in an undefined state.

File access and parsing must never happen on the audio thread. If the plugin exposes presets to the host's program list, the host may request a program change from a real-time context; the product needs a deferred-apply path so loading stays safe. A restored project chunk takes precedence over any program selection that was still waiting to apply.

## Storage, packs and user data

The default preset data root is per-user application data, which is writable without administrator access. APC resolves the platform location and supports `APC_PRESET_ROOT` as an override. A plugin's standards may instead select machine-wide storage, with the permissions that entails. Presets should not be written into protected application-install directories such as Program Files or `/Applications`.

A typical typed tree is:

```text
presets/
  Factory/
    pack.json
    sounds/
    kits/
    sequences/
    patches/
    samples/
  _wip/
  User/
cache/
  _index.json
user-data.json
settings.json
```

The exact file extension and plugin name are product-specific. `_wip` is the authoring area. `Factory` is validated content intended to ship. `User` is user-authored material. The browser index is a rebuildable cache; it can always be regenerated by scanning the actual packs. `user-data.json` is separate and durable: ratings, favorites and use counts are keyed by stable asset ID, so a rescan or pack update does not erase them.

Factory delivery and installation are also product choices. APC standards include hybrid delivery (compiled `INIT` plus an editable factory pack), files-only and compiled-only options. Installers can place the pack in the installing user's folder or use a shared read-only seed that each account can copy on first run. With a per-user install, an elevated installer may resolve the administrator's profile; other accounts on that machine may need a "Restore Factory Layout" action or a shared seed.

## Authoring and promotion workflow

The CLI keeps pack creation and promotion repeatable:

```sh
apc standards plan --plugin <Name>
apc presets init --plugin <Name>
apc presets validate <Plugin>/Assets/presets/_wip --factory --plugin <Name>
apc presets promote --from <Plugin>/Assets/presets/_wip --to <Plugin>/Assets/presets/Factory --dry-run
apc presets promote --from <Plugin>/Assets/presets/_wip --to <Plugin>/Assets/presets/Factory
```

`standards plan` records the product's preset architecture and other per-plugin choices in its `status.json`. `init` creates the selected pack layout with a declared-default `INIT` asset and an empty work-in-progress area. Authors can then add assets by hand or generate them with a tool.

`validate` checks schema shape, metadata, IDs, parameters, vocabulary and references. Work-in-progress and user content can have incomplete factory descriptions, but invalid values and broken references remain errors. Factory validation enforces the full metadata contract. `promote` validates selected assets and any assets they depend on before writing. It copies in dependency order, uses temporary files and rollback handling, updates the pack changelog and regenerates the index. A validation failure leaves the destination untouched. A dry run previews what would be promoted.

The CLI also supports `apc presets paths`, `apc presets index` and `apc presets check-manifest`. Run `apc presets --help` for the installed command's exact syntax. `index` is mainly useful when inspecting a cache; promotion regenerates it.

## Save, import and error behavior

The reference helpers in `common/apc/` provide standard-library-only building blocks for atomic writes, path layout, no-clobber imports and defaults-first restore. They do not depend on JUCE types; plugin code converts between the helper values and its own parameter tree at the boundary.

The safety rules are deliberate:

- Write through a temporary file and rename it into place; optionally keep one backup for explicit overwrites.
- Imports must not silently replace a user's existing file. Choose a free filename such as `Name 2` instead.
- Report save, load and import failures clearly, including the path involved.
- Take a complete parameter snapshot when saving; do not save only parameters that happened to change.
- Do not scan packs, parse JSON or access the filesystem from the audio thread.
- Preserve unknown values during restore/save so a plugin can retain data introduced by a newer version.

## Browser behavior and the Hub demo

The APC Hub's KIT preset-browser demo shows the intended interaction model using generated mock entries. It demonstrates Factory, User and other pack scopes; text search; taxonomy filters; sorting; favorites and ratings; dirty-state/revert; Init and A/B comparison; Save/Save As; and mock import/export. Within a filter group, matching values are alternatives; separate filter groups narrow the result together.

The demo does not connect to a real plugin and does not touch machine-local preset data. For implementation work, use the preset schemas, APC standards, CLI and C++ reference helpers as the contract, then connect a plugin's browser and I/O to its chosen pack layout.

Open **09d PRESETS** in APC Hub for the visual overview, live vocabulary counts and product-standard defaults. This article is listed under **10 DOCUMENTATION** in the Hub's Help/Documentation menu.
