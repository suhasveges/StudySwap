# Design skills: installed now vs. later

## Installed now
- **frontend-design** (official Claude plugin, already installed): guides distinctive, non-templated UI.
- **web-design-guidelines** (Vercel, in `.claude/skills/`): audits finished pages for accessibility, forms, focus states. Run it on a page after building it.
- **transitions-dev** (in `.claude/skills/`): ready-made CSS transitions. Used for the page cross-fade and the title reveal.

## Add later (all free)
- **Impeccable** for critique of the UI and an AI-pattern gallery:
  `npx impeccable install` (browse https://impeccable.style/slop first)
- **taste** (community skill; read its files before installing):
  `npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend`
- **pick-ui-library**: only if we adopt a UI library.

## Skip
- **Mobbin**: paid subscription, breaks our $0 rule.

## Rule
Read any skill's files before installing it. Community skills can steer Claude.
