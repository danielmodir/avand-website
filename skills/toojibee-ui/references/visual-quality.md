# Owner's visual-quality requirements (2026-12-15)

Use the existing design system, not a new visual style. The 17-point checklist
is guidance for changes in Toojibee, not permission to redesign every surface.

- Reduce competing alignment lines: use the same token-based gutter for a
  form header and its content; reuse responsive grids and logical RTL properties.
  Preserve deliberate horizontal shelves, tab strips and desktop paging while
  preventing document overflow and wrapping long IDs/checksums.
- Public routes need complete static title/description, Open Graph and Twitter
  preview metadata with a real, accessible image. Keep the app noindex and use
  generic brand previews; never put private names, tasks, balances, tokens or
  invitation parameters in crawled metadata. Bump affected CSS/asset URLs.
- Keep motion smooth and consistent. Profile the real interaction path under
  a stated mobile/CPU setup, including initial blocking and frame gaps. Aim for
  at least 24fps but do not claim a universal device guarantee from a local run.
  Prefer transform/opacity, existing lite mode and reduced-motion behavior.
- Derive related shades and shadows from the selected palette. Preserve exact
  approved brand anchors, functional success/error colors and contrast; "same
  hue" does not mean making every semantic role the same color. Do not introduce
  arbitrary gradients. When an existing gradient needs refinement, soften its
  transition without adding an unrelated hue or decorative glow.
- Favor one-line short button labels when they fit. Let intrinsic sizing/wrapping
  preserve complete labels at large text sizes; do not shrink text or clip it to
  force a row. Small supporting text needs sufficient weight and contrast.
- Group overlapping graphics before fading, so internal intersections do not
  become darker through separate opacity layers. Existing capsule/toolbar parent
  fades are the reference; do not globally force compositing layers.
- Emphasize important actions with hierarchy and selected/pressed state as well
  as color. Describe real due dates/overdue status in words; never invent urgency.
- Keep a visible keyboard focus ring. A compound search control may put the ring
  on its enclosing capsule, but an outline reset must not leave it without focus
  indication. Check actual Tab navigation, not CSS source alone.
- Choose viewport units by behavior: stable full-screen landing/chooser uses svh;
  the app keeps dynamic dvh for browser chrome/keyboard changes with vh/svh
  fallbacks. Do not replace the input-viewport handling or disable zoom.
- Code/checksum blocks may use a local system monospace stack and the zero
  OpenType feature to distinguish 0/O. This is a code-only exception to the one
  brand-font rule; no external font request. Glyph support varies by available
  font. Ordinary interface text stays Baloo Bhaijaan 2.
- Hang quote punctuation only as a progressive typographic enhancement, leaving
  the original text/copy unchanged. Keep readable fallback in unsupported engines.

Verify fa/en, light/dark, 360/1280, large text and intended horizontal scrollers.
Keep raw QA evidence and separate fixes, already-covered and inapplicable items.
