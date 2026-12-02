# Design system

The interface uses layered surfaces, fine neutral borders, compact typography and restrained semantic color in both themes. Green means confirmed/healthy, amber means pending or attention required, red means failure, and neutral means inactive or unknown. The palette and shared layout tokens are in `src/styles.css` and `src/components/layout/theme.css`.

## Primitives

The shared button primitive in `src/components/ui/button.tsx` uses class-variance-authority and the `cn` utility configured for shadcn/ui-style component aliases. Global search and notification components live under `src/components/layout/`. The current route views also share `PageHeading`, `Panel`, `Stat`, `Badge`, `ServiceList`, `SubmissionTable`, `DetailDrawer`, `CopyField`, and queue/event rows in `src/app/App.tsx`. Icons use Lucide, charts use Recharts, and Framer Motion is limited to drawers and small global overlays. Sonner handles interaction feedback.

## Interaction and accessibility

Controls have visible keyboard focus, labels, semantic navigation, responsive filters and mobile navigation. Tables scroll horizontally on compact screens. Reduced-motion preferences are respected. Status color is always accompanied by text.

## Appearance

The topbar theme button changes the document color scheme. A same-origin startup script applies the stored browser preference before the app renders, or uses the operating-system preference and defaults to dark if that preference is unavailable. CSS surface, text, focus and chart tokens cover the shared components, drawers and operational pages. Sonner follows the selected theme. Compact toolbar layouts retain accessible control names and tables keep horizontal scrolling inside their own regions.

Material UI is not installed. The existing CSS tokens, Lucide icons, button primitive, Recharts, and Framer Motion can supply the requested appearance and interaction without a second global theme or added dependencies. The theme switch is a native button. Keyboard focus, skip navigation, Escape behavior, status text, motion preferences and viewport layouts are targeted verification areas. These checks do not constitute a full WCAG audit.
