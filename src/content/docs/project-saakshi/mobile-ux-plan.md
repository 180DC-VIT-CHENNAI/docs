---
title: "Mobile UX plan"
description: "Mobile UX plan"
---

# Mobile UX plan

Audience: NGO administrators planning and reviewing field work, applicants completing onboarding, and donors finding a camp. Preserve the established Saakshi identity and desktop workflow.

Assumptions for this pass: phone on 4G is the primary public-site device; HQ must also work on desktop broadband. Public pages remain static and SEO-dependent; HQ remains authenticated React. Target WCAG AA, with accessibility ownership retained by the Technical.vitc project team. Targets, not claims of field results: p75 LCP <= 2,500 ms, INP <= 200 ms, CLS <= 0.1; public-page JavaScript <= 30 KB gzip, HQ initial JavaScript <= 200 KB gzip and ordinary route chunks <= 80 KB gzip. Use Lighthouse accessibility 95 and performance 90 as regression goals; local emulation does not establish production p75 results.

## Tokens and hierarchy

- Forest `#123a32`: brand and high-emphasis surfaces.
- Action green `#14634f`: primary actions and active controls.
- Paper `#f7f5ee`: page background.
- Ink `#172f29`: readable text.
- Muted `#52665c`: supporting copy on light surfaces.
- Rule `#d9ded2`: quiet grouping boundaries.
- Georgia headings retain the existing identity; system UI text remains readable and avoids new font downloads.

## Layout decision

Keep desktop navigation in its existing horizontal row. On phones, replace the horizontally hidden link row with a native Menu disclosure. All links remain available without JavaScript. The expanded menu floats below the header, preserving the page position. Match mobile and desktop link sets with a regression check.

```text
Desktop: [Saakshi]                  [How it works] [Donors] [NGOs] [App] [HQ]
Phone:   [Saakshi]                                              [Menu]
                                                              [links]
         [Headline]
         [Primary action]
```

HQ keeps its existing desktop sidebar, tables and content widths. Mobile dialogs use smaller outer gutters, a viewport-aware height and comfortably sized touch controls. Dialog focus and background scrolling should stay controlled on both desktop and mobile.

## Review against the brief

This is a focused compatibility pass, not a visual rebrand. Keep green for actions and forest for brand hierarchy; add no decorative cards, new font families or automatic animations. Native disclosure removes the need to discover horizontal navigation by swiping. Desktop changes are limited to dialog keyboard behavior and are tested at wide widths.

## Verification

Check public pages at 315, 390, 768, 1280 and 1440 pixels. Compare desktop header links and layout before/after. Test mobile menu links, header height and overflow. Exercise real shared HQ modal/drawer components for focus containment, Escape, focus restoration and scrolling, including nested dialogs. Check narrow form controls and wide tables without changing native app source or building an APK.
