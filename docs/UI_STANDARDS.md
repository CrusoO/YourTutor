# UI standards

Applies to every student, teacher and parent screen. Developer pages (`/dev`) use the same tokens
but are exempt from the page-weight budget.

## Layout and devices

* Breakpoints: 360, 768, 1024, 1280, 1536 px. Phone and laptop are equal targets.
* 1280 and wider: sidebar, chat and workspace panel side by side. 1024 to 1279: sidebar and chat, the
  panel is an overlay. 768 to 1023: collapsible sidebar. Below 768: drawer sidebar, composer docked at
  the bottom above the keyboard, cards stacked or in a horizontal scroller.
* Reading width about 70ch. `dvh` units, safe-area insets, no horizontal page scroll at any width.
* One primary action per screen (per card). Everything else is secondary or a link.

## Look and feel

* Calm, focused, modern. One accent colour. Colours are CSS variables (tokens) with a light and a dark
  set; dark follows the system. Contrast in both: text 4.5:1, body and muted text 7:1, borders of inputs, focus rings and meaningful
  icons 3:1. Every pair is listed in `lib/contrast.ts` and checked by `tests/ui/tokens.test.ts` and, on
  the rendered screens, by `e2e/teen.spec.ts`.
* Status chips (solid, can do it, learning, review due, not started, coming soon) are always text plus
  colour (and an icon shape), never colour alone.
* Icons are never used without a text label (an accessible name counts only for decorative repeats).
* Motion is CSS only, short, and off under `prefers-reduced-motion`.
* Wrong answers: amber ("not quite") with a marker, words and a next step; right answers: quiet green
  with a check and words. Feedback is a `role="status"` region. No red flashes, no buzzers, no shaking.
  Red is for real errors only (a failed save, a network failure, invalid input).
* No confetti, streak threats, leaderboards, badges that shame, countdown pressure or rankings.
* Fonts: sans-serif (system stack with per-script fallbacks) for everything a student reads; the serif
  (Geist, self-hosted, OFL; Kalam for handwritten notes) only for the one-line greeting. Body 16 px minimum on phones; question and
  lesson text 18 px at line height 1.5; per-script line-height tokens (Latin 1.5, Devanagari and
  Bengali-Assamese 1.75). UI-6 (owner choice 2026-11-22) makes Easy-read the interface font: Atkinson
  Hyperlegible Next for Latin, Noto Sans Devanagari for Hindi and Nepali, Geist Mono for numbers. Clean (Geist)
  and Book (Source Serif 4 with Noto Serif Devanagari) are learner choices, loaded only when chosen. See
  "Design direction v2".

## Input and access

* Touch targets at least 48 px on touch screens (44 px is the floor for dense desktop controls). Hover is an enhancement only, never the only way to do something.
* Full keyboard navigation in a logical order with a visible focus ring (3:1 against its background).
  Enter checks an answer. Esc closes a panel or sheet and returns focus to where it came from.
* Screen readers: landmarks (nav, main, complementary), live regions for feedback and new chat
  messages, labelled controls, no focus traps outside dialogs.
* Text scales to 200% without loss. No text clipping in English or in an Indic locale.

## Performance

* Page weight budget: 152 KB transferred per screen, excluding audio (CI check; the lesson screen is
  the measured reference). Raised from 150 KB on 2026-11-24 for the reviewer desk's styles (about 0.7 KB of
  CSS shared by every page). Skeleton screens while loading. No third-party scripts, analytics or tracking.

## Testing

* Playwright projects at 360x800, 768x1024, 1280x800 and 1536x900 with screenshots. Fail on horizontal
  overflow, clipped text (English and one Indic locale) or a missing focus style. Light and dark are
  looked at once per screen.
* Stable `data-testid` attributes on key controls; tests never select by button text.

## Critique checklist (run on every screenshot)

1. Is there exactly one primary action? 2. Can it be done with keyboard only? 3. Is every chip text plus
colour? 4. Any icon without a label? 5. Contrast in light and dark? 6. Any overflow or clipping at 360
and 1280? 7. Is a wrong answer neutral with a next step? 8. Does the layout match the breakpoint rules?
9. Is anything typed shown, stored or logged that should not be? 10. Is the weight inside budget?

## Theme and comfort (UI-2b)

* Theme: Auto (follows the device), Light or Dark; stored on the device; applied before first paint by
  an inline script, so the wrong theme never flashes. A switch lives in the sidebar and in Settings.
* Comfort (Settings): text size (small 16 px, medium 17 px, large 19 px base), line spacing (normal or
  roomy), motion (follow the device or less motion). Stored on the device; applied without a reload.
* Page background is never pure black or pure white (`--c-bg`); white cards on the light page are fine.
  The one exception is the lesson and practice surface (`--c-lesson`): pure white in light and the dark
  background in dark (UI-4).
* Transitions 150 to 250 ms (`--dur`), off under reduced motion. No confetti.
* Home: no streak counter, no loss framing, no leaderboard or rank anywhere. The weekly row only shows
  the days active this week, read from dates kept on the device.

## Copy guide

Write for 15 to 18 year olds: direct, warm, short. Say what happened and what to do next. No baby talk, no
"Oops!", no exclamation marks, no fear words (test, fail, wrong, mistake) and no jargon (skill id,
mastery, ladder, diagnosis). Every wrong-answer message ends in something to do. Strings go through the
locale registry; a new string is English only until a human translates it.

| Before | After | Why |
|---|---|---|
| Not yet. Try again. | Not quite. Look at it once more, or tap Hint. | Gives a next step. |
| Could not load this page. Try again. | That didn't load. Check your connection and try again. | Says the likely cause. |
| Start diagnostic | Find where to start | No jargon. |
| Every try helps. Come back when you are ready. | Nothing new this time. Come back whenever you're ready. | No pep talk, no pressure. |
| Try a lesson | See a short lesson | Says what you get. |

## Plain paper and boards (UI-4)

* Lessons, practice and widget areas use plain surfaces from the tokens. No graph-paper or other texture
  behind text, ever; a test asserts `background-image: none` on every lesson surface.
* The earlier graph-paper look is reversed: it was visually irritating. A grid is opt-in: Settings >
  Comfort > Board paper, Plain (default) or Light grid. It affects only the grid lines of the graph
  widget, persists on the device (`yt.comfort`, `data-paper` on `<html>`) and never touches lesson text.
* Board (BOARD-1 amendment, not built yet). When the Excalidraw board is added it must: open with the
  grid off (`gridModeEnabled: false`) and `viewBackgroundColor: "#FFFFFF"` in light; take its `theme`
  prop from our Auto, Light and Dark choice, so dark mode shows its near-black canvas; start from the
  light and dark student templates (`lesson-board-integers-student.excalidraw` and `-dark.excalidraw`,
  generated by `make_lesson_board.py`); and snap to whole numbers from tick positions, never from the grid.

## Design direction v2 (UI-6, decided 2026-11-21, not built yet)

The decisions are in PLAN.md §2 ("Design direction v2" rows) and the build phases in PLAN.md UI-6. This
section is the checklist for screens built under UI-6.

* **Surfaces.** Light by default, dark as a choice. No glass, blur or gradient behind any reading text;
  glass only on navigation bars and sheets, if at all. Depth: two soft text-tinted shadows in light, a
  lighter surface plus a faint top highlight in dark.
* **Borders.** Decorative hairline (text colour at 8%) for cards and dividers only. Inputs, toggles, chips
  and anything a learner must find: a 3:1 border. Never rely on a faint border to show a control exists.
* **Shape.** Radius 6, 10, 14, 20, 28 and pill. An inner radius equals the outer radius minus the padding.
  Cards 14, hero cards and sheets 20 to 28, buttons pill, inputs 12, composer 24.
* **Controls.** Primary: pill, 48 to 52 px (56 for the one main action of a screen), faint top highlight.
  Secondary: pill with a visible border. Ghost: text only, 44 px tap area. Toggle track 52 x 32. Chip 36 px
  tall with a 44 px tap area. Focus: 2 px solid accent ring with a 2 px offset.
* **Chat.** Tutor message: card with a hairline border, a smaller corner next to the avatar, a listen
  button under it. Learner message: soft accent tint, no border, on the right. Checked cards carry a
  Checked or Not checked stamp. Composer: 56 px, radius 24, photo and hold-to-talk inside.
* **Type.** Lesson and chat text 17 px (18 optional), interface 16, captions 13 (14 Devanagari); long
  explanations at line height 1.7 (1.8 Devanagari); heading ratio 1.2 phone, 1.25 laptop; numbers in a
  mono face with tabular figures.
* **Teaching rules.** Concrete before abstract; never start with a definition; show the picture that
  explains it; no animation without a purpose.
* **Voice.** Listen button per tutor message, auto-read off, speeds 0.75, 1 and 1.25, sentence
  highlighting; captions on whenever a voice is beta or missing.
* **Language.** No language is the centre; screen, lesson, voice, script and digits are separate
  choices; respectful address by default, friendly by choice.
* **Test widths.** 320, 360, 600, 840, 1280 px, light and dark, at 200% text.
