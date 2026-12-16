# Playbook: UI Fix

Goal: Fix visual, layout, and interactive UI bugs by *looking at the actual
rendered UI*—never editing CSS/JSX blind.

## Steps
1. **Inspect the live UI first.**
   - Treat supplied screenshots and existing sibling components as hard design
     constraints.
   - Start or connect to the dev server and open the affected page using the
     harness browser tool:
     - **Claude Code:** `claude-in-chrome` (`navigate`, `computer` screenshot,
       `javascript_tool` for console/DOM checks).
     - **Pi:** `pi-browser-use` (`browser_new_page`, `browser_take_snapshot`,
       `browser_evaluate_script`, `browser_resize_page`).
     - **AGY / Codex:** browser tool if available, or Playwright/curl + DOM
       check.
2. **Check the failure modes.**
   - Console errors & React hydration mismatches.
   - Text clipping / modal overflow / z-index / pointer-events blocking clicks.
   - Broken icons/assets or mismatched button/card styles vs sibling views.
   - Responsive breakpoints (desktop + mobile width).
3. **Apply scoped fix (`narrow-diff`, `deslop`).**
   - Fix the layout/interaction cleanly using existing tokens/classes.
   - If the screen looks AI-sloppy and the user asked for polish, load `unslop`.
4. **Verify visually (`prove-it-works`).**
   - Reload in the browser tool, interact with the fixed control (click, type,
     submit, toggle), confirm zero console errors, and verify no overflow or
     visual regression on neighboring elements.
