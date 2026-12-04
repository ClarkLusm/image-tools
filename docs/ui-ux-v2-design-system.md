# Optimges V2 — Design System Foundation

Modern Minimal Utility SaaS. Preserve the brand, existing routes, translations, and image processing contracts. Light mode first. This is Phase 1, not the workspace migration.

## Tokens

| Role | Value |
| --- | --- |
| Primary / hover / soft | #006386 / #004e69 / #e6f4f8 |
| Brand accent (decorative) | #00b5d8 |
| Background / surface | #f8fafc / #ffffff |
| Heading / body / muted | #0f172a / #334155 / hsl(215.4 16.3% 40%) |
| Decorative border / control border | #e2e8f0 / #64748b |
| Success / warning / error / info text | #047857 / #92400e / #b91c1c / #1d4ed8 |

P1 accessibility hardening darkens muted text to maintain 4.5:1 contrast on muted and primary-soft surfaces; control border and brand colors remain unchanged. Use darker semantic text than the initial palette for readable status labels. Never rely only on color. Inter, default Tailwind spacing scale (4, 8, 12, 16, 24, 32, 48, 64px), UI radii 6/8/12/16px, controls 44px minimum, primary 48px, 160ms transitions. Use `max-w-ui` for new 1280px containers. Legacy token names and heading utility remain compatible; headings now use solid foreground. The existing Tailwind radius/spacing scales are deliberately not overridden.

## Primitives

Import from `@/app/components/ui/<file>`:
- button: Button, IconButton, buttonVariants (use the latter for navigation links).
- input: Input, Select; use native labels and aria-describedby for errors.
- slider: Slider (native range with keyboard support).
- card: Card.
- dialog / drawer: controlled native modal, title and translated closeLabel required. Keep mounted and control open state. Modal blocks background interaction; verify focus and Escape in browser.
- toast: mount ToastRegion once per owning workspace, supply messages and translated dismissLabel. Persistent messages are dismissed explicitly; do not replace inline validation with toast alone.

No added runtime dependency. Keep server components server-rendered where possible, and pass event callbacks only inside client components. New components do not call image APIs. Homepage primary/secondary CTA is the first adoption example.

## Verification

CI: pnpm lint, pnpm typecheck, pnpm i18n:check, pnpm test, pnpm build, pnpm test:e2e. Unit tests exercise static semantics only, not actual browser interactions.

Before merge, manually check desktop and mobile (320, 390, 768, 1024, 1440px): homepage buttons, text contrast, solid headings, focus indicators, keyboard navigation, reduced motion, language variants, and image tool regression. Exercise Dialog/Drawer/Toast in a client harness before broad adoption (focus restoration, Escape, open/close, dismiss, long text, screen-reader live announcements). No claim of WCAG conformance until audit.

## Deferred to Phase 2+

Uploader state, clipboard, shared workspace, per-tool UI migration, visual regression snapshots, full i18n and accessibility audit, dark mode and workflow chaining. Do not merge into production until CI and review pass.
