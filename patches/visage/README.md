# Local patches for `_tools/visage`

APC pins Visage to upstream release `v1.0.0`, commit
`5754ff8184cd0ba47a6f0a54a5f4a71974301036` from
<https://github.com/VitalAudio/visage>. APC's compatibility result is recorded
against that exact commit in `schemas/apc-dependency-compatibility.json`.
The local changes below stay as a patch so a clean submodule checkout can
reproduce the tested source tree.

## Apply

The APC builder applies this patch automatically when the selected plugin uses
Visage. After `git submodule update --init _tools/visage`, run the usual build
command; the builder applies the patch to a clean checkout and recognizes an
already-patched worktree without applying it twice.

To apply it manually from the repository root:

```bash
git -C _tools/visage apply ../../patches/visage/0001-fix-resize-leaks-and-dpi-clip.patch
```

Check first with `git -C _tools/visage apply --check ...`. If that check fails,
`git -C _tools/visage apply --reverse --check ...` distinguishes an already
applied patch from source drift or a partial application.

## What the patch keeps

| File | APC fix | Upstream status at v1.0.0 |
|---|---|---|
| `visage_graphics/canvas.cpp`, `canvas.h` | Avoid rebuilding windowless buffers at unchanged dimensions; use device-pixel clamp bounds without applying DPI scale twice. | Fixes retained; absent upstream. |
| `visage_graphics/layer.h` | Avoid needless windowless render buffer work at unchanged dimensions. | Fix retained; absent upstream. |
| `visage_ui/frame.h` | Re-bake the root frame when its DPI scale changes. | Fix retained; upstream only re-bakes child frames. |

Visage v1.0.0 already includes APC's earlier framebuffer read-back texture
cleanup, so that obsolete patch hunk was removed. The root adapter in
`common/VisageJuceHost.h` supports both the prior two-argument and v1.0.0
three-argument `Renderer::initialize` APIs.

The exact pin plus patch was built with APC's standard Windows x64 workflow
for Gnarly3 VST3 and Standalone targets, then passed Pluginval strictness 5.
These results verify the recorded commit; another upstream commit is
unverified until APC rebuilds and validates it.
