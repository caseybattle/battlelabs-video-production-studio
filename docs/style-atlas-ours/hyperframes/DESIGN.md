# Style Scenes: design contract

Composition: 1080x1920 portrait, 12.6 s, 30 fps. Three live 3D style pages from the kit play behind
Battle Labs typography. Any of the 37 kit styles can fill any scene (variables `style1` to `style3`).

## Style Prompt

The 3D style is the hero and owns the frame. Type sits in the open sky in the top third as clean
editorial overlay: one big condensed headline, one italic serif line, one small mono label naming the
style. Motion is confident and quick to settle; the 3D keeps moving underneath.

## Colors

- `#060e1a` ink navy: headlines
- `#e74c3c` coral: italic sub line and the CTA domain
- `#fffaf2` warm white: soft halo behind type so it reads over any sky
- `#060e1a` ink navy also for the mono style label

## Typography

- Headline: `League Gothic` (the renderer's embedded match for Bebas Neue), 400, 0.01em tracking, 240px
- Sub line: `Playfair Display`, italic 600, 64px
- Label: `JetBrains Mono`, 500, uppercase, 0.14em tracking, 26px

## Motion

- Headline enters by rising lines (`expo.out`), sub line slides from the left (`power3.out`),
  label fades in first (`power2.out`)
- Scene changes are 0.4 s crossfades; nothing exits before a crossfade
- The 3D page is seeked to the scene's local time on every frame, so preview and render match

## What NOT to Do

1. No em dashes in on-screen text
2. No boxed or blurred caption panels over the 3D; type stays naked with a soft halo
3. No faces, people, hands, real brands or logos
4. Do not cover the 3D subject: type stays in the top third
5. No dark styles unless the look needs it (see KIT.md for the deliberate dark ones)
