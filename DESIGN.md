# Design system

## 1. Design Philosophy & Principles

1. **Utility-First & High Legibility**: Clear, high-contrast visual hierarchy (WCAG 2.1 AA compliant). Crucial agronomic data (weather alerts, soil deficiency, pesticide dosages) must be legible in bright outdoor sunlight on entry-level mobile screens.
2. **No decorative noise**: No purple/cyan gradient overlays, floating animated mesh blobs, or arbitrary rounded corners. All geometry is bound to a strict 4-tier radius system and 8px spatial grid.
3. **Harmonious Agricultural Emerald Palette**: Grounded in natural emerald and foliage greens (`#15803D`, `#10B981`), backed by warm, calming green-grey neutrals (`#F6F7F4`, `#11181C`).
4. **Clean Iconography**: 100% `lucide-react` vector icons. Zero raw Unicode emojis (`🌾`, `🚜`, `🌧️`, `💬`, `⚡`, etc.) in buttons, navigation, table headers, or alerts. Emojis cause inconsistent platform rendering across Android/iOS/Windows.

---

## 2. Design Tokens Reference

### 2.1 Semantic Color Tokens (14 Standard Tokens)

```css
:root {
  /* Surface Tokens */
  --color-bg-canvas: #F6F7F4;        /* Warm green-grey: Main app background */
  --color-bg-surface: #FFFFFF;       /* Pure white: Cards, modals, sheets */
  --color-bg-subtle: #F1F5F0;        /* Table headers, hover states, muted chips */
  --color-bg-muted: #E2E8F0;         /* Dividers, disabled backgrounds */

  /* Primary Agricultural Emerald Tokens */
  --color-primary-50: #DCFCE7;       /* Mint tint: Light badges, active nav background */
  --color-primary-100: #BBF7D0;      /* Mint light: Border highlights, chip hover */
  --color-primary-500: #10B981;      /* Emerald vibrant: Success indicators, progress bars */
  --color-primary-600: #15803D;      /* Emerald primary: Buttons, key actions, brand marks */
  --color-primary-700: #166534;      /* Emerald dark: Button active/hover state */
  --color-primary-800: #14532D;      /* Emerald deepest: Dark hero panels, pressed states */

  /* Text & Typography Tokens */
  --color-text-primary: #11181C;     /* High-contrast headings and body text */
  --color-text-secondary: #435049;   /* Subtitles, helper text, table content */
  --color-text-muted: #64748B;       /* Placeholders, timestamps, captions */

  /* Border & Stroke Tokens */
  --color-border-subtle: #DCE2D8;    /* Card borders, table dividers */
  --color-border-strong: #CBD5E1;    /* Input borders, active element borders */

  /* Semantic Feedback Tokens */
  --color-success-bg: #DCFCE7;
  --color-success-text: #15803D;
  --color-success-border: #BBF7D0;

  --color-warning-bg: #FEF3C7;
  --color-warning-text: #92400e;
  --color-warning-border: #fde68a;

  --color-danger-bg: #fef2f2;
  --color-danger-text: #991b1b;
  --color-danger-border: #fecaca;

  --color-info-bg: #eff6ff;
  --color-info-text: #1e40af;
  --color-info-border: #bfdbfe;
}
```

---

### 2.2 Geometry & Border-Radius Tokens (4 Strict Tokens)

Every interactive or container element MUST bind to one of these 4 tokens:

| Token | Computed Value | Intended Usage |
| :--- | :--- | :--- |
| `--radius-sm` | `8px` | Small status badges, inline tags, small chips |
| `--radius-md` | `12px` | Buttons, text inputs, selects, dropdown menus, table rows |
| `--radius-lg` | `16px` | Content cards, dialogs, modals, floating action bars |
| `--radius-full` | `9999px` | Circular avatar holders, indicator dots, pill buttons |

---

### 2.3 Control Height Tokens (3 Strict Tokens)

| Token | Value | Primary Usage |
| :--- | :--- | :--- |
| `--control-h-sm` | `32px` | Compact table action buttons, inline filter chips |
| `--control-h-md` | `40px` | Standard inputs, standard action buttons, selects |
| `--control-h-lg` | `48px` | Touch-optimized mobile buttons, primary wizard CTAs |

---

### 2.4 Spatial Grid (8px Base System)

```css
:root {
  --space-1: 4px;   /* Micro spacing: icon-text gap */
  --space-2: 8px;   /* Standard compact padding */
  --space-3: 12px;  /* Intermediate padding */
  --space-4: 16px;  /* Standard container / card inner padding */
  --space-6: 24px;  /* Section spacing */
  --space-8: 32px;  /* Major block separation */
  --space-12: 48px; /* Page header / hero separation */
}
```

---

### 2.5 Typography Hierarchy

```css
:root {
  --font-sans: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

  --text-xs: 0.75rem;     /* 12px */
  --text-sm: 0.875rem;    /* 14px */
  --text-base: 1rem;      /* 16px */
  --text-lg: 1.125rem;    /* 18px */
  --text-xl: 1.25rem;     /* 20px */
  --text-2xl: 1.5rem;     /* 24px */
  --text-3xl: 1.875rem;   /* 30px */

  --font-normal: 400;
  --font-medium: 500;
  --font-semibold: 600;
  --font-bold: 700;
}
```

---

## 3. Component Architecture Guidelines

### Buttons (`.btn`)
- Height bound strictly to `--control-h-sm` (`32px`), `--control-h-md` (`40px`), or `--control-h-lg` (`48px`).
- Radius is strictly `--radius-md` (`12px`) or `--radius-full` (`9999px` for pill icons).
- Interactive states:
  - `:hover`: background shifts to darker tier (`--color-primary-700`).
  - `:focus-visible`: clear 2px outline with 2px offset (`outline: 2px solid var(--color-primary-600); outline-offset: 2px;`).
  - `:disabled`: opacity `0.6`, cursor `not-allowed`.
  - Loading states must display localized descriptive progress text (e.g. `"Deleting..."` / `"हटाया जा रहा है..."`), never raw generic dots.

### Inputs & Selects (`.input`, `.select`)
- Height strictly `--control-h-md` (`40px`).
- Border: `1px solid var(--color-border-strong)`.
- Radius: `--radius-md` (`12px`).
- Background: `var(--color-bg-surface)`.
- Focus ring: Emerald `#15803D` box-shadow and border color.

### Cards (`.card`)
- Background: `var(--color-bg-surface)`.
- Border: `1px solid var(--color-border-subtle)`.
- Radius: `--radius-lg` (`16px`).
- Padding: `--space-4` (`16px`) to `--space-6` (`24px`).
- Shadow: `0 1px 3px rgba(0, 0, 0, 0.05), 0 1px 2px rgba(0, 0, 0, 0.03)`.

### Badges (`.badge`)
- Height: `24px` to `28px`.
- Radius: `--radius-sm` (`8px`) or `--radius-full` (`9999px`).
- Variants: `default`, `success`, `warning`, `danger`, `info`.

### Modals & Dialogs (`.modal`)
- Overlay: `rgba(15, 23, 42, 0.55)` with `backdrop-filter: blur(4px)`.
- Card Radius: `--radius-lg` (`16px`).
- Max width: `540px` on desktop, `100%` on mobile with `16px` margin.

---

## 4. Mobile Responsiveness Standards (375px Viewport)

- **Touch Target Rule**: All touchable elements (buttons, inputs, farm select triggers, nav items) must have a minimum tap area of $44 \times 44$ pixels.
- **Header Layout**: On screens $< 768$px, the top navigation collapses the farm dropdown and language toggle into responsive chips or a clean action row, preventing `scrollWidth > innerWidth`.
- **Data Tables**: Wide tables (e.g. Mandi market prices) must either enable horizontal scroll with sticky primary column or refactor into stacked card layouts on viewports $< 640$px.
- **Bottom Navigation**: Sticky bottom navigation bar for mobile farmers (`--control-h-lg` icons + localized labels).
