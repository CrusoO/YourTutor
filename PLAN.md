# PLAN — Pedagogy-First AI Tutor (v2)

A curriculum-matched, multilingual AI tutor for school maths (science later). A deterministic orchestrator decides WHAT to do next, the selected textbook decides WHAT is true, and the LLM only decides HOW to phrase it.

v2 is region-neutral. The first curriculum, languages and pilot site are deployment choices made in config and content, not in code.

**Where things are now (2026-11-10):** the release roadmap, version targets and gates are in [docs/ROADMAP.md](docs/ROADMAP.md); what has merged is in [CHANGELOG.md](CHANGELOG.md). This file is the pedagogy milestone list (M0 onwards) and its dated sections below are a record of that work, not the current release plan.

This file is the working milestone list. After each milestone: run tests, tick checkboxes, summarise, and stop for review.

---

## 1. Review of v1 and why v2 changes it

v1 (M0–M5.5) built a strong, verified practice engine. The review against learning-science evidence and the product goals found these gaps:


| #   | Gap in v1                                                    | Why it matters                                                                                                              | v2 change                                                    | Arch ref  |
| --- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------- |
| 1   | Country-specific enums (board, locales, time zones, hosting) | Every new market would need code changes                                                                                    | Curriculum, locale, grade-band and jurisdiction registries   | §6, §19   |
| 2   | Wrong answers go straight to a hint                          | Strong evidence: diagnose the cause before correcting; slips, misconceptions and prerequisite gaps need different responses | Diagnosis engine + R30–R33                                   | §10       |
| 3   | No "ask before telling" on help requests                     | Tutors who find where the student is stuck give smaller, better help                                                        | Stuck-point picker (deterministic)                           | §9.2      |
| 4   | No stop rule for repeated failure across items               | Wheel-spinning: after ~10 attempts, more practice barely helps the remaining third of students                              | R34 wheel-spinning stop + prerequisite probe + teacher alert | §8.1      |
| 5   | Mastery = `p_known ≥ 0.95` + 3 unhinted                      | Correct answers are not understanding; retention and transfer are untested                                                  | 7-level mastery ladder with item roles and delayed recall    | §11.2     |
| 6   | One teaching path for every new skill                        | Worked examples help novices; problem-first works when prerequisites are solid (expertise reversal)                         | R38 lesson path chooses order                                | §8.1, §16 |
| 7   | No challenge or skip-ahead                                   | Over-scaffolding capable students hurts engagement and learning                                                             | R37 challenge, §9.7 test-out                                 | §9        |
| 8   | No frustration or disengagement handling                     | Unresolved confusion → frustration → boredom                                                                                | R35, R36, R40                                                | §8.1      |
| 9   | Praise and tone not governed                                 | Person-praise and filler praise add little; process feedback helps                                                          | Feedback rules + tone post-checks                            | §9.3, §14 |
| 10  | Same copy and caps for every age                             | Language, autonomy and session length should vary by age                                                                    | Grade-band style profiles                                    | §15       |
| 11  | No textbook grounding or citations                           | Trust requires visible, correct sources                                                                                     | Grounding Layers A–D, passages with licences                 | §12       |
| 12  | No visual/interactive teaching                               | Interactive explore + explain beats engage and build understanding                                                          | Lessons, whiteboard scenes, widget registry                  | §16       |
| 13  | Registration required staff/guardian first                   | Self-serve students need a low-friction, data-minimal start                                                                 | Guest mode with upgrade to family/school                     | §18       |
| 14  | Research machinery in the core path                          | Adds complexity to every deployment                                                                                         | Optional research module behind a flag                       | §4        |
| 15  | Today screen is a list of buttons                            | Students think in chapters                                                                                                  | Chapter map + skill path with mastery-derived status         | §5        |


Kept unchanged because they are correct: pure policy, LLM-as-phrasing, allowlist verifier, hint 1–2 retry / hint 3 reveal lead-in, one BKT update per item, FSRS warm-up, active-time caps, content approval gates, offline contract fixtures, consent-gated LLM use, no PII to the model.

---

## 2. Decisions


| Topic            | Choice                                                                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Region           | No country, board, language or time zone in code. Registries in `config/` and `content/curricula/`.                                                                                 |
| First curriculum | One sample curriculum (`sample_board`) with the existing Class 9 linear-equations chapter, until the curriculum lead picks the launch curriculum.                                   |
| Languages        | Locale registry with fallback chains. Default locale `en`. Existing placeholder locales become ordinary registry entries.                                                           |
| Digits           | Unicode-generic normalisation (`unicodedata.decimal`), plus curriculum notation profile.                                                                                            |
| Account modes    | `guest` (no PII), `family` (guardian OTP), `school` (site code). Guest upgrades without data loss.                                                                                  |
| Legal rules      | Jurisdiction profile YAML; `default_strict` when unset. Legal review before enabling any profile.                                                                                   |
| Orchestrator     | Pure state machine. v1 rules R01–R22 kept; v2 rules R30–R40 added.                                                                                                                  |
| BKT-F (shadow)   | `learner/bktf.py`: pure BKT with forgetting toward a floor, and rapid-guess and hinted attempt handling. Not wired into the runtime, so "one BKT update per item" stays with `bkt.py`. `learner/bktf_shadow.py` replays an event log through both models and compares log-loss; promotion needs that comparison on real logged attempts with timestamps (`LearnerEvent.at`). |
| Diagnosis        | Pure `classify()`; classes: misconception, slip, prerequisite_gap, incomplete_procedure, disengagement, generic.                                                                    |
| Help             | Stuck-point picker before first hint; hint ladder 1–2 retry, 3 = reveal lead-in; similar item after reveal.                                                                         |
| Mastery          | 7-level ladder (§11.2 Arch). T uses level 4. Statuses: Not started, Learning, Can do it, Solid, Review due.                                                                         |
| Item roles       | recall, explain, procedure, apply, transfer. Live skills need ≥ 1 explain, apply, transfer.                                                                                         |
| BKT              | Exactly one update per item, at first answer or first help request. Lesson beats never update BKT.                                                                                  |
| FSRS             | Warm-up updates immediately; others one rating at session end.                                                                                                                      |
| Thresholds       | Starting values: 3 consecutive wrong first attempts or 10 items without level 4 → wheel-spinning; 3 fast answers → disengagement; 3 unhinted correct → challenge. Tune after pilot. |
| Lessons          | One per skill: predict, (explore), explain scene, worked example, faded example, check.                                                                                             |
| Scenes           | JSON scene scripts rendered client-side; ≤ 50 KB/min excluding audio; captions always on.                                                                                           |
| Widgets          | Registry with TS + Python predicate mirrors; first two: `balance_scale`, `function_graph`.                                                                                          |
| Grounding        | Layer A (structured lookup) everywhere; Ask (Layers B–D) behind `ASK_ENABLED`, `ai_processing`, profile. No web fallback.                                                           |
| Content sources  | Authored notes by default. Textbook text only with written permission; loader refuses unknown licences.                                                                             |
| LLM              | Claude gateway (Anthropic SDK; Claude is the only provider since 2026-11-11); fast model for hints/encouragement; strong model for explain-back and grounded answers. Works with no key.                                                         |
| Content drafting | LLM `draft_content` is an authoring tool only; output is draft until validator + teacher approval.                                                                                  |
| Grade bands      | A (1–5), B (6–8), C (9–10), D (11–12): word limits, caps, default first move.                                                                                                       |
| Research         | `RESEARCH_MODULE=off` by default. Checkpoints, participants, tokens, analytics export live there.                                                                                   |
| Diagnostic       | Offered on first run ("quick warm-up"), never forced, never blocks practice.                                                                                                        |
| Session clock    | `active_ms = Σ min(latency_ms, 5 min)`; caps from grade band; 10 min idle auto-end; resumable.                                                                                      |
| Translations     | Fallback along chain; never empty strings or unreviewed machine translation marked approved.                                                                                        |
| Local run        | Docker Desktop + WSL2; repo on WSL filesystem; LF line endings.                                                                                                                     |
| Parent reports | Email now. WhatsApp Business API as a pluggable stub. |
| Auth | Email OTP now, behind `OtpSender` (phone/WhatsApp later). Students: PIN under parent. See role matrix in ARCHITECTURE.md §17.1. |
| Verifier | Never `sympify` raw input. Allowlist parser, length cap, timeout, digit/sign normalisation. |
| Explain-back | If `ai_processing` + API key: formative LLM grade. Else store student text, show authored model explanation, **no grade**. Never changes mastery or FSRS. |
| Offline / sync | Packs = numeric/exact/accept-list only. TS BKT + `ts-fsrs`. Server **re-verifies every answer** from stored `response` and **ignores client `correct`**. Reject/flag illegal sequences. |
| Checkpoints | Forms A/B. Score never updates mastery/FSRS. Hard min **10** items/form (validator **warning below 15**). Trials: **15–20**. Comparison: `study_participants` + expiring single-form token after consent. |
| Consent scopes | `tutoring`, `teacher_share`, `research_pseudonymised`, `ai_processing`. Teachers only see `teacher_share`. |
| Content gate | Production: `status=approved` only. `ALLOW_DRAFT_CONTENT=true` for dev/demo. **Live chapter:** ≥5 approved practice and ≥2 approved diagnostic items **per skill**; forms A and B with ≥10 checkpoint items each. |
| Line endings | `.gitattributes` forces LF. |
| Primary skill | Each item has a **primary skill** = first `skill_ids` entry. BKT updates that skill only. Validator requires `skill_ids` length ≥ 1. |
| Lesson path (R38) | Pure `lesson_path(prerequisite_levels, beat_kinds)` in `app/lessons/path.py`, shared fixture `packages/shared/fixtures/lesson_path/cases.json`. Ready (every prerequisite at ladder level 4+, or none) gets every authored beat; anyone else skips the explore and scene beats that come before the first worked example. The prerequisite levels are recorded on the session when the `predict` action is emitted, so a resumed session serves the same path. The served lesson names its `order`. |
| Faded example | A lesson beat `faded_example` (worked steps, then a typed last step), after a worked example. The server checks the answer with the verifier on a `faded_answer` event (payload `faded` = ordinal among the lesson's faded examples, `response`); it is formative, never writes BKT or FSRS, and the client flag is ignored. The reply carries `lesson_correct`. It is a beat, not a separate action type: actions stay `predict` and `worked_example` carrying the lesson. |
| Approved sources | `content/sources/*.yaml` lists approved source ids with a licence (`authored`, `open`, `permission_on_file`). `content validate` and `content load` refuse a lesson or scene `source_ref` that is not listed or whose licence is not approved. Items do not carry `source_ref` yet. |
| LLM gateway | `app/llm/`: pure prompt builder (constitution excerpt quoted verbatim from `docs/TUTOR_CONSTITUTION.md`, grade-band style and word limit, authored source, glossary, forbidden answer; student text wrapped as data), pure post-checks in order (schema, leak, grounding/citation, length, tone, moderation, language), then a gateway that regenerates once and falls back to the authored text. The model is behind a small provider interface (`AnthropicProvider`, plus a fake for tests and evals). No call in diagnostic or checkpoint sessions, without `ai_processing`, or without `ANTHROPIC_API_KEY`. Personalising happens once after the policy decides, is stored on the action, and never touches BKT or FSRS. Wired for ladder hints 1 and 2, the explain-back reply and encouragement; `adapt_explanation` has a prompt and checks but no session uses it yet; `answer_doubt` is a stub for G7. |
| LLM call log | `llm_calls` holds metadata only (purpose, prompt version, model, band, outcome, attempts, failure codes, latency, tokens). The reply text is kept only for calls sampled for review (`LLM_REVIEW_SAMPLE_RATE`, default 100% for the first pilot week), and the student's own words are never stored. Skipped calls are not logged. |
| LLM word lists | Tone and moderation word lists are in `config/llm_rules.yaml`; person-praise words reuse the encouragement-copy list. Moderation is a local whole-word list, not a provider moderation call. |
| Guest | A guest is a student owned by a hidden user (role `guest`, unusable `.invalid` address), not a nullable `parent_id`; no personal field is accepted; its scopes are `tutoring` only. Chosen so every foreign key and cascading delete keeps working; the G6 upgrade re-parents it. |
| First run | No session is created at login or guest start. `today.offer` is `first_run` (warm-up or start from the beginning) and, once, `warmup_reoffer` after the second finished practice session; "not now" is final. Answers live in `students.onboarding`. |
| Upgrade | `POST /guest/{id}/upgrade` needs the guardian's login (OTP bearer) and the guest's own token in the body, so possession of the guest session is the proof; scopes are validated before anything changes. The student row stays and only `parent_id` changes, so events and ladder state are untouched; the hidden guest owner is deleted. |
| Consent scopes | `consent_scopes` and `guest_retention_days` live in the jurisdiction profile (default_strict: all five scopes, 90 days). Grants outside the list are refused; a scope the profile later withdraws stops being active. The student's curriculum names the profile. `free_text` exists as a scope but no feature consumes it before G7. |
| School mode | `site_id` is an opaque code (letters, digits, `_`, `-`, up to 40) on staff users and students, set only by staff (admin any; teacher only their own site). Guests cannot have one and staff do not enrol guests in classes. `POST /classes/{id}/site-members` enrols the teacher's site; seeing progress still needs `teacher_share`. `POST /students` now rejects unknown fields (school, surname, phone, address). |
| Class curriculum | `classes.board` was renamed `curriculum_id` (migration 0022); the request still accepts `board` as a deprecated alias. |
| Ask retrieval | Passages are keyed by chapter and section; the context key (curriculum, book, chapter) and language filter candidates before scoring. Score = weighted keyword coverage (rare words weigh more; first sentence and adjacent word pairs count) plus hashing-embedding cosine. Thresholds are data in `config/ask.yaml`. Authoring note: a passage's first sentence is its topic for ranking. |
| Ask gating | Typing a question needs the `free_text` scope; the model rewording needs `ai_processing` as well, and without it (or a key) the student gets the approved passage. This relaxes ARCHITECTURE 12.3, which lists `ai_processing` for all of Ask, because nothing leaves the server on the passage-only path. Guests are refused unless `ASK_GUESTS_ENABLED`. |
| Ask safety lists | Injection, distress, solve-intent and meaning-term lists are per language in `config/ask.yaml`; a language without a list uses English (known gap). Distress gets an authored reply; flagging a guardian or teacher is not built. |
| Test scope | From G7 each milestone runs targeted tests (the changed code and its dependents) plus lint, types and the region check; the full suite and the random-seed passes run once at the end of the whole run. V2_GAP_AUDIT.md keeps the last full baseline (through G6) until then. G7 ticks therefore show targeted counts. |
| Approval hashes | Lessons (with their scenes and widgets) and passages carry `reviewed_by` plus a hash of their English content; items and templates already did. Approved content whose hash no longer matches, or that has no reviewer, is reset to draft by `content validate` / `content load` and the file is rewritten. Other languages are left out of the hash, so translating never resets the English approval. |
| Review sheet | Every row has a `content_hash`; a row whose object changed since export is reported as stale and not approved, and a sheet without the column is refused. Lessons and passages are rows (a lesson row carries its scene and widget text). Items and templates are approved in one validation pass, falling back to one by one only if it fails. |
| Locale review | Per-language approval lives in `content/locale_review.yaml`, keyed by file and path and tied to the hash of the English sentence. Only rows with `origin: human`, a real translation and an allowlisted reviewer are written; machine drafts, blanks and placeholders are refused. |
| Going live | `python -m app.author go-live` flips the overlay only when `status` shows no blocker (thresholds, approved lesson, approved passage per skill, checkpoint forms, no unchecked items) and the reviewer is allowlisted; it rolls back if validation then fails. Items and templates of other chapters are untouched. |
| Offline replay | Sync replays the whole offline session through the server policy against the offline catalog, so correctness, hint levels, reveals and picker rules are decided on the server; a client verdict is stored for audit only. The offline catalog keeps only items the browser can judge (multiple choice, plain number or fraction answers). Sessions are identified by `uuid5(student, client_session_id)`; a batch is at most 500 events. |
| Policy clock | `_maybe_bkt` now passes `FixedClock(session.now)` to the mastery service, so warm-up review cards use the session's time, not the wall clock. Without it the policy was not a pure function and could not be recorded as a golden fixture. |
| Offline FSRS | ts-fsrs and py-fsrs agree on due times but not on 8-decimal rounding of stability; the byte-for-byte guarantee covers BKT and the ladder, and the server's cards replace the local ones after sync. |
| Views | A "week" is the last seven days. What was learned is the ladder level at the end minus the level at the start, recomputed from events, so a report always agrees with the log. The teacher's heatmap lists students alphabetically and shows levels, never an average or an order of merit. The review queue is the sampled AI replies; `ReviewQueueRow` stays unused. |
| Staff sign-in | Guardians and teachers sign in with an email code (`/staff/login`); a dev-only `POST /dev/staff-token` gives the preview pages a token without email. The student's token is kept separately. |
| Distress | A distress phrase in Ask or an explain-back ends the open session (`paused_distress`), writes a `safety_flags` row (migration 0025), alerts the teacher only with `teacher_share`, shows on the guardian page, and blocks new sessions (409) until the guardian acknowledges or 24 hours pass. The words are not stored. The guardian page shows a notice for every child with an open flag (`GET /parents/me/safety-notices`), with helplines and an acknowledge button, and the guardian gets one short email (or SMS) with no words in it. The Ask page, which screens on the device, sends one bare signal (`POST /safety/device-signal`: abuse or other, no text) so the same flow runs; the explain routes record a worrying message even when AI answers are switched off. A flag from an abuse disclosure is held back from the guardian, who may be the person the child is afraid of, and so is the flag of a learner recorded as an adult; neither gets an email, and the guardian's data download leaves the abuse flag out. Email and phone numbers are stripped from explain-back text before it is stored. |
| School list | The context picker has no curated school list: it would put a school on the student, which the G6 rules forbid. Revisit with the G6 `site_id` design. |
| Page weight | The lesson-screen budget (200 KB over the wire, 150 KB script) is checked by a Playwright spec against a production build, not by Lighthouse. Measured 130 KB. |
| `draft_content` | `python -m app.llm draft_content` writes `status: draft` items only, with reviewer placeholders in place of translations, after schema, solver, verifier and leak checks. It refuses when `APP_ENV=production` or without a key. |
| Similar item | After reveal, `SIMILAR_ITEM` is a **different** approved practice item on the **same primary skill and tier**. Never the same item. |
| Consent revoke | If consent is revoked mid-session, the session **ends on the next event** and **no further LLM calls** are made. |
| Removed content | Removed content is retired, not deleted; hard prune is dev-only or guarded. |
| Hint API naming (`request_help`) | Defer to **G2**; keep `request_hint` / `can_request_hint` until alias pass. |
| Quiet hours | **G0:** read start/end from jurisdiction profile (`default_strict` = 21:00–07:00); behaviour unchanged. |
| Web i18n | **G0:** keep `lib/messages.ts`; locale list + fallbacks from `config/locales.yaml` → generated JSON. No `next-intl`. |
| Research routes | **G0:** `RESEARCH_MODULE` off → study/checkpoint/analytics (and admin paper entry) return **404**. |
| Context picker UI | **G5**; **G0** data migration sets each student’s `context_key` so implicit chapter still works. |
| Curricula seed | **G0:** one registry entry per legacy board under `content/curricula/`; `sample_board` stays generic; no merge into sample. |
| FSRS timing | Warm-up item outcomes update that skill's card **immediately**. Other skills: **one** FSRS rating at **session end**, from that session's unhinted-correct rate on the skill. |
| Time zone | Student override → curriculum `default_timezone` → device (client-sent; see G5) → UTC. Quiet hours start/end come from the jurisdiction profile (`default_strict` = 21:00–07:00). |
| v1 current-chapter target | v1: first overlay skill with `p_known < 0.95`, item tiers from `p_known`. Kept until G1 switches T to ladder level < 4. |
| `board` deprecation | G0 keeps `students.board` / `classes.board` and the read-only `board` field in API responses. Overlay YAML `board:` → `curriculum_id` in **G1**; `classes.board` → `curriculum_id` in **G6**; client `device_timezone` in **G5**. |
| Test isolation | Tests that mutate the global `settings` are undone by an autouse snapshot/restore fixture in `tests/conftest.py`; `pytest-randomly` is a dev dependency and the suite must pass in random order. |
| Jurisdiction profile | `JURISDICTION_PROFILE` (default `default_strict`) selects the deployment's profile; it is the one quiet hours read. An unknown id, or a curriculum naming an unknown profile, stops API startup. The per-curriculum `jurisdiction_profile` field stays as data and is validated, but no longer drives behaviour. Containers set `CONFIG_DIR=/config` and `CONTENT_DIR=/content` (mounted in compose). |
| Sections | Section id = `{chapter_id}.{key}`; `overlays.section_map` is keyed by the local `key` (an overlay can serve several chapters). Validator fails on unresolved keys/skills. Seed sections are draft placeholders; the content loader also syncs registry rows from YAML. |
| Alembic target | `migrations/env.py` honours `cfg.attributes["database_url"]` (else app settings) and keeps existing loggers alive (`disable_existing_loggers=False`). |
| Lint and types | `ruff` line length **100** (already set in `apps/api/pyproject.toml`), `ruff format` for wrapping, long strings split with implicit concatenation; `types-PyYAML` in `requirements-dev.txt`; mypy fixed without `# type: ignore` where possible. Lint/type cleanups must not change behaviour (AST-checked). |
| Ladder levels 1–4 | Levels 1–4 are earned independently; 5–7 chain (5 after 4, 6 after 5, 7 needs 6). Level = highest achieved. Diagnostic, checkpoint and explain-back never reach the ladder; only practice and warm-up events do. Events dated after `now` are ignored. |
| Level 1 evidence | Until lessons exist (G3): the PREDICT → WORKED_EXAMPLE flow completed for the skill **and** a correct answer (hints allowed) on the first practice item afterwards. One function, `lesson_level1_reached`, holds this rule; G3 swaps it for lesson completion. |
| Level 2 evidence | Only an unhinted-correct first attempt on an `explain` item. Explain-back grades stay formative and never count. |
| Level 4 evidence | `p_known ≥ 0.95` **and** 3 consecutive unhinted-correct first attempts spanning ≥ 2 distinct stem-structure signatures (M4.5 `structure_signature`). Only `procedure`, `apply` and `transfer` items count: `recall` / `explain` items neither extend nor break the streak. Hinted answers never count. |
| Levels 5–7 evidence | 5: unhinted-correct first attempt on an `apply` item after level 4. 6: same for `transfer` after level 5. 7: a warm-up review answered correctly (unhinted, first attempt) ≥ 7 days after the last practice on the skill, then another ≥ 21 days after the last practice; an incorrect or hinted review resets retention and drops 7 → 6. Injectable clocks in tests. |
| T and selection | T = first overlay skill with ladder level < 4 (replaces `p_known < 0.95`). Role-aware selection: level 4 → `apply`, level 5 → `transfer`, otherwise `procedure` with `recall` / `explain` mixed in (every 2nd and 4th item of the skill) until level 2; a missing role falls back to any eligible role and logs `content_gap` (`reason: role_missing`). Warm-ups use the same role by level; a similar item keeps the missed item's role. |
| Extension practice | T is by definition below level 4, so levels 5–6 would never be earned. With no skill below level 4 the policy serves `apply` (level 4) then `transfer` (level 5) items on the first such skill before `chapter_complete`; with no item of that role it logs the gap and completes the chapter. |
| Ladder storage | `mastery.ladder_level`, `ladder_evidence` (level → client event ids), `flags`, plus `ladder_memory` (incremental state; not in the original plan). Recompute from the event log uses practice-session events only, with the verified `correct` now stored on `events` and client event ids as evidence ids; `events.created_at` is the policy's own time. Diagnostic seeding of `p_known` is not an event, so it is outside the recompute. |
| FSRS session end | Other practised skills get one FSRS rating when a practice session ends (not on consent revoke), from the session's unhinted-correct rate; per-session counts use the DB session id and are cleared after rating. This was specified in M3 but not wired, so no card existed in the live flow. |
| Item roles in content | `role` is required on every item and template. Seed backfill: word problems `apply`, everything else `procedure`; 36 new draft items (one `explain`, `apply`, `transfer` per skill). Four reason-choice `explain` items need teacher sign-off (not machine-verifiable). The live threshold needs ≥ 1 approved item of each of those roles per skill. |
| Overlay curriculum | Overlay YAML uses `curriculum_id`; the schema rejects a leftover `board:` and the validator rejects unknown curricula. `overlays.board` was renamed (migration 0015). Student and class `board` stay until G5 / G6. |
| Vertical slice first | Build a visible vertical slice (S1) before G2, to get real feedback early. A human pilot check follows S1b, before G2. |
| UI preview data | Preview students come from `python -m app.dev seed_scenarios`, which replays events through the real engine (never writes mastery rows) with the clock set in the past. It uses its own database (`yourtutor_preview`) so normal dev data is untouched. |
| Dev tools gating | `/dev` web pages need `NEXT_PUBLIC_DEV_TOOLS=true`; API `/dev/*` routes are a 404 unless `DEV_TOOLS` **and** `ALLOW_DRAFT_CONTENT` are on. Only `app.dev.clock.frozen` may pin the clock, and it refuses unless `ALLOW_DRAFT_CONTENT=true`. LAN preview uses explicit `CORS_EXTRA_ORIGINS` / `NEXT_ALLOWED_DEV_ORIGINS` (wildcards refused). |
| Content load safety | `python -m app.content load` refuses a missing or empty content root: an empty bundle would retire (or, in dev, hard-delete) everything already loaded. |
| Help events | `request_help` is the canonical event, `request_hint` a deprecated alias (stored as `request_help`). Actions carry `can_request_help` and the deprecated `can_request_hint`; OpenAPI says so. New events `stuck_choice` (`payload.choice`) and `stuck_step` (`payload.index`). |
| Stuck-point picker | Offered once per item, only before any attempt or help on it; a repeat request goes to the hint ladder. The request is the item's one BKT update. Choices: start (hint 1), step (numbered steps, then that step's hint), restate (authored paraphrase), might be right (prompt to submit, or Check your work after a wrong answer). Step hints and the restated question use no ladder level; per-item flags reset when the item is finished. |
| Step picker shows numbers | ARCHITECTURE 9.2 says "show the item's authored step list"; showing the steps would reveal the solution before hint 3, so the picker shows Step 1..n and the tap returns that step's hint. |
| Slip and diagnosis | `classify` is pure and first-match (misconception, slip, prerequisite gap, incomplete procedure, disengagement, generic). A slip needs ladder level 4 or more, a first attempt, and an authored pattern (sign flip, off by up to N, listed values); it returns `check_your_work` without using a hint level, and the second wrong answer goes to the ladder. The result is stored as `payload.diagnosis`. Disengagement is classified from counters (fast answers, help without an attempt) but its response (`break_or_switch`) is P7. A misconception answer gets the authored misconception explanation as hint 1 (falls back to the item hint if it would leak). |
| Draft diagnosis fields | `scripts/write_g2_item_fields.py` and `app/content/diagnosis_fields.py` derive drafts from solution steps. Step hints contain no numbers. Items stay `draft`; the approval hash now includes step hints and the restated question. |
| Stretch slot | When the ladder reaches level 4 or 5 it records `stretch_after_<level>` one day later. A due skill gets an apply (level 4) or transfer (level 5) item before the next new skill, after the warm-up: at most 2 per session, once per skill per session, practice sessions only, and no content gap when no item of that role exists. |
| Resume until midnight | A session whose last activity was on an earlier local day is ended as `day_rollover` and is never resumed; progress lives in the student model. Seeded preview sessions are stamped as used a few minutes ago. |
| Help on hint screens | Help is offered on hint screens while fewer than two ladder hints have been shown, so a restated question or step hint can be followed by more help. The Hint button is now Help and is no longer delayed. |
| Chapter titles | `chapters.titles` (JSON, locale -> text) and `chapters.position` come from `curriculum.yaml` (migration 0016); titles use the locale fallback chain. A chapter is *live* when its overlay has skills and is `live: true`, or drafts are allowed. Anything else is `coming_soon` and `POST /sessions` with its `chapter_id` answers 409 `chapter_coming_soon`. The seed book has a placeholder `Quadratic equations` chapter with no overlay so the map always shows one Coming soon card. |
| Recommended chapter | The first live chapter that is not Solid (a review-due chapter counts as not Solid); when every live chapter is Solid, the first live one. Always exactly one, or none when nothing is live. |
| Starting a skill | The chapter page starts a normal practice session for the chapter (`chapter_id` in the plan). The existing policy already opens a new skill with its lesson and a known skill with practice, so no policy change was needed. |
| Skip ahead | Its own session type `test_out`, outside the policy: 2 hard practice items (one `apply` or `transfer`), no hints, answers verified by the server and logged, never BKT or FSRS events. A pass writes one `test_out_passed` event: ladder level 4 with `evidence=test_out`, and `p_known` is raised to at least 0.95 so the policy does not treat the skill as a weak prerequisite. A miss writes nothing and shows no penalty wording. `ladder_log` recompute reproduces it. |
| Done summary | `end_session` actions carry `extras.summary`: skills moved forward this session (levels at start are kept in the session plan), skills practised, every skill status, next skill, minutes left, chapter and the recommended chapter. No streaks, ranks or scores. |
| Resume | Reopening an idle-ended session (Resume on Today, or `GET /sessions/{id}`) reopens it with `reopen_idle`, shared with starting a session; a session that ended for another reason still shows the Done screen. Skip-ahead sessions are never offered as Resume. |
| Lessons as files | Lessons are validated YAML in `content/lessons/` (one per skill, checked by `app.content validate`); DB tables come with G3. Python Pydantic models are the schema source of truth, JSON Schemas are generated (drift test), the TS validator is hand-written and checked against shared fixtures. |
| Lesson events | A lesson is attached to the session's `predict` / `worked_example` actions. `interactive_result` and `scene_answer` events bypass the policy, are checked server-side, are stored in `events` with `payload._verdict`, and never touch BKT/FSRS. The check item is the first practice item after the lesson, so it writes BKT exactly once. |
| Widget trust | The server recomputes the goal predicate from `final_state`; a result that misses the goal or names another widget is rejected (`widget_goal_not_met`, `widget_id_mismatch`, `widget_result_malformed`). The client predicate is for instant feedback only. |
| Scene budget | Scenes are limited to 50 KB per minute, estimated from action bytes and durations (`app/lessons/budget.py`); the validator fails a lesson over budget. |
| Lesson copy | Player chrome strings (Continue, Checked by the server, ...) are English constants in `LessonPlayer.tsx` until S1b moves them into the locale registry. |
| Consent scopes on the server | One pure function (`scope_error`, `app/auth/scopes.py`) judges every grant: unknown scopes are refused, a guest can grant `tutoring` only, and everything else (`teacher_share`, `ai_processing`, `free_text`, `uploads`, `research_pseudonymised`) is guardian-only and must also be in the jurisdiction profile. It runs on the normal consent path, the guest-upgrade path (judged as the guardian) and the admin pilot-onboarding path. `uploads` is in `default_strict` as guardian-only. (harden-1) |
| Maths text and dynamic execution | `parse_expr` runs with `__builtins__` emptied and an explicit local dict, and input with words of two or more letters or `.name` access is refused. `eval`, `exec`, `sympify`, `parse_expr` and `compile` may appear in `app/` only where an allowlist in `tests/meta/test_no_dynamic_eval.py` names them with the guard that protects them; today that is `app/content/math_parse.py` only. (harden-1) |
| Production startup | With `APP_ENV=production` the API refuses to start if `ALLOW_DRAFT_CONTENT`, `RESEARCH_MODULE`, `DEV_TOOLS` or `NEXT_PUBLIC_DEV_TOOLS` is on, and says which. The compose file no longer defaults draft content on, and `.env.example` marks these as local-development switches. (harden-1) |
| Responsive widths | The app shell widens at 768, 1024 and 1280 px (760, 980 and 1120 px columns), lists become card grids, the lesson stage and the practice screen sit in a 640 px column, and phone layout at 360 px is unchanged. This is a width fix only, not the chat-style redesign (UI-1), which still needs its own audit and standards. (ui-responsive) |
| Chat shell | The front door `/` is a chat-style shell (UI-1): sidebar, greeting, composer, three suggestion cards, a workspace panel. assistant-ui primitives run on an external-store runtime with no model calls; what is typed is matched locally and never added to the thread. The conversation (welcome, context, identity, home) is a pure state machine in `lib/chat/machine.ts`. |
| Workspace panel | The existing screens run unchanged in a frame named `yt-embed` (side panel from 1280 px, right overlay from 1024 px, full-screen sheet below). The address carries the panel (`/?w=/path`), and the framed screens report their page and the end of a session to the chat by `postMessage`. Old routes keep working. Browser Back inside the frame is only approximate. |
| Design system | Tailwind runs utilities-only (no preflight) and the legacy stylesheet sits in a lower CSS layer, so old screens are untouched. Components are shadcn-style on Radix; tokens (light and dark) are in `app/tokens.css`; headings Geist and handwritten notes Kalam (both OFL, self-hosted, latin subset). Added dependencies are MIT, Apache-2.0 (class-variance-authority) or OFL. |
| Topic finder | Deterministic and local. The browser fetches `GET /context/finder-rules` (PII patterns, distress terms, blocked terms, all from config) and cleans, screens and matches typed text on the device; the text is never sent, stored or logged (API and database tests prove it). Distress words get an authored gentle message. No generated answers; Ask stays off. |
| Setup steps | Class, state, board, medium, subject come from `GET /context/options` (plus every known grade from the grade-band config, so empty classes say "coming soon"). The registry has no states and no display titles yet, so the state step is skipped and boards show a readable id until a curriculum adds `titles`. |
| Create account | Student = family code and PIN, or "ask a grown-up" (the guardian email-code card); parent = email code; teacher = email code. The existing auth has no school-code input (staff link a teacher to a school code in admin), so the card says so instead of asking for one. A guest-to-family upgrade has an API but no screen yet. |
| One role per device | Signing in as a student clears any guardian or teacher sign-in and the other way round, so the home always follows one role. |
| Page weight of the home | Home `/` loads about 280 KB (gzip JS, CSS and font): React and Next are 103 KB before any code, assistant-ui is about 100 KB, the design system and font the rest. The 150 KB budget holds for the other screens and is enforced in CI by `npm run check:weight`; `/` has its own documented limit until the owner decides between a larger budget and a lighter chat list and composer. |
| UI-2b naming | The teen polish prompt asked to be added as "UI-2", but UI-2 was already the refinement round, so it is filed as UI-2b. |
| UI-2b palette | The pasted palette is applied as tokens. Light muted text is `#464E6B` instead of `#4A5270` so muted text on the raised surface reaches 7:1 (6.76 before). White cards on the light page are kept ("no pure white" applies to page backgrounds). Info is blue, teal is its own token. See docs/UI_CONTRAST.md. |
| UI-2b comfort | Theme and Comfort settings live in one shared store on the device (localStorage key `yt.comfort`); an inline script sets them before first paint. Weekly activity is dates on the device only (`yt.days`), no streak, no server data. |
| UI-2b home weight | The conversation view (setup chips, sign-in forms), the Today strip and the Settings dialog load on demand. The home is 262.5 KB and its limit is lowered from 275 to 265 KB. |
| Plain paper (UI-4) | Lessons and boards use plain surfaces; the earlier graph-paper decision is reversed because it was visually irritating; grid is an opt-in setting. The lesson surface is white in light and the dark background in dark (`--c-lesson`). Settings > Comfort > Board paper (Plain by default, or Light grid) only affects the graph widget's grid lines, never lesson text. This is the one place pure white is used as a background, by explicit decision; pages elsewhere keep `--c-bg`. |
| UI tests | The 12 existing specs that began at `/dev` then `/subjects` now begin at `/`, open their workflow through a home card or sidebar item (`e2e/shell.ts`) and continue on the screen the panel opened; assertions are unchanged. New specs at 360, 768, 1280 and 1536 px are in `e2e/shell.spec.ts`. |
| Design direction v2 (2026-11-21) | Owner asked for the best calls to be made; recorded here and built as milestone UI-6. Mocks: https://claude.ai/artifact/PPj76j13stdtWgsMBnYWz4 (private). Research reports were kept outside the repo. Every item below is a direction to build and test, not a shipped change. |
| Practice loop slice 1 (2026-11-22) | First slice of the checked practice loop, Class 10 quadratics. (1) Every practice question shows a Checked stamp (solid border, tick) only when the item's vrec/1 record is calculation-checked, intact and bound to the current content (`player.runtime.check_state`, sent as `item.check`); anything else, including a missing field, shows Not checked (dashed border) with "No rule could check this answer. Compare it with your book or teacher." (2) `app/verifier/steps.py`: a pure step checker (allowlist parser plus sympy, no eval). Each line is ok, wrong_step, unreadable or skipped. Unreadable costs nothing and blocks later claims (they come back skipped). A wrong line is not the new baseline, so a corrected line is judged against the last good one. The final verdict reads the last line alone with `verify_response`. Slice 1 has rational roots and "no real roots" only (the parser has no square roots). The sign-flip hint key is the existing `MC.QUAD.FACTOR_SIGN_READ` (no new content); no other misconception is named. (3) `POST /practice/check-steps` behind `STEP_CHECK_ENABLED` (default off), same gates, per-student window and IP group as /doubt/solve (`/practice` group in config/limits.yaml), maths-only schema, no storage, log holds a salted hash and the outcome only. (4) Web "Show your working" panel behind `NEXT_PUBLIC_STEP_ENTRY` (default off), lazy-loaded, offered only for a quadratics skill whose stem holds exactly one equation in x. Text is sent only when the student taps Check step. No marks and no hint ladder yet. Targeted tests (2026-11-22): API 89 passed (steps 34, route 29, originality file 26 incl. the new check_state test), web 23 passed (step entry and keypad 16, item labels 7), ruff and format clean; tsc was clean before the last style and copy edits and was not re-run (low memory). Browser walk at 390 px light and dark and 1280 px dark; 1280 px light not walked. Decisions taken: 30 checks an hour is the doubt limit and may be tight for step work (owner to review); the engine currently serves only "Rearrange" items (two equals signs) in the quadratic chapter session, so step entry is not offered there until root-check or solve items are served. |
| Mistake notebook slice 1 (2026-11-23) | API only, off by default (`MISTAKE_NOTEBOOK_ENABLED`). (1) An entry is made when a learner's FIRST answer to an item is wrong (a plain wrong answer, not a hinted-right, skip or unreadable one; an earlier answer event for the item, or an existing entry, blocks it). It holds ids and times only (learner, item, skill, misconception when diagnosed, stage, state, anchor, due): never the typed expression or any free text (ADR 0005). Table `notebook_entries`, migration 0038, unique per learner and item, cascades with the learner and is in the export and delete. (2) Returns come 2, 6 and 15 days after the miss (`config/notebook.yaml`, with the per-call limit of 5). Pure scheduling in `app/learner/notebook.py`: right at stage k goes to k+1 (counted from the miss, never in the past), right at the last stage settles it; wrong goes back one stage (not below the first) and the days are counted again from that return, so it is never back before day 2. (3) New form: `GET /notebook/due` picks a different servable practice item of the same skill (never the same id or stem, closest difficulty, ties by id) and falls back to the same item with `same_item: true` when nothing else exists. There is no sibling or variant mechanism in the player yet, so this is skill-level, not blueprint-level. (4) Routes `GET /notebook/due`, `POST /notebook/{id}/result` (body `{outcome: right|wrong}` only, taken from the existing verifier outcome; 409 when not due), `GET /notebook` (counts per return and settled, no score). Flag off is 404 `notebook_disabled`. Gate: signed-in non-guest student with the tutoring consent and not paused; no new age-gate logic. No streak or loss wording, no probability. Decisions: UTC instants, no time-zone literals; the outcome is trusted from the client because no server-side retest session exists yet. |
| Class 12 physics lane (2026-11-26) | New lane `physics_c12` in `apps/api/app/factory/lanes/physics_c12/` (reuses the Class 10 physics `Model` and `Variant` classes; own build, methods, units, constants table, content and fault set). 35 item models in 14 chapters (electric fields and Coulomb force, dipole torque, potential, capacitors, drift current, cells with internal resistance, metre bridge, Lorentz force and circular paths, fields of currents, force and torque on conductors, galvanometer conversion, magnetic materials, induced emf, inductors, reactance, LCR circuits, resonance, transformers, electromagnetic wave relations, lens maker's formula, spherical surface refraction, telescope, double slit, Malus's law, photoelectric effect, de Broglie wavelength, Bohr model, half-life, binding energy, truth tables, transistor gain). Methods: exact-fraction closed form with its own unit table, SymPy laws with dimension check, and the kernel exact linear check. 35 certificates, 1026 items (30 per model; EM waves 29, Bohr 23, gates 14 where the box is small), all tier A, `status: draft`, overlays not live, no chapter sections, English only, not human-reviewed. Skipped (diagrams, graphs, derivations, free text, or not exactly computable): Gauss's law surfaces and field lines, potentiometer and Kirchhoff loops, ray diagrams and image nature, prisms and critical angle, microscope, single slit and polarisation by reflection, Rutherford scattering, energy bands, rectifier waveforms, logic circuits with several gates. Decisions: constants the kernel table lacks live in `physics_c12/consts.py` (hash pinned by a test), not in the kernel; no pi or square root of a non-square appears (angular frequency is given, answers are exact); variants (diagnostic, checkpoint, explain) not generated. |
| Class 12 maths lane (2026-11-26) | New lane `maths_c12` in `apps/api/app/factory/lanes/maths_c12/`: 26 item models over 26 skills `MATH.C12.*` (plus 8 earlier-grade stubs and 151 `MC.C12.*` misconception ids) in all 13 Class 12 chapters: counting functions and relations, composition, principal values and ratios of inverse trigonometric values, matrix product, symmetric and skew-symmetric unknowns, determinants, adjoint, 2 by 2 inverse, solving systems, continuity constants, derivatives by chain, product, quotient and implicit rules at a point, tangent and normal, cubic extrema, definite integrals, areas, order and degree, particular solutions, dot, cross and triple products, point-to-plane distance, a linear programme, Bayes, binomial and mean or variance. Every item has two or three independent methods that read only the structured model (hand exact arithmetic, SymPy, brute-force enumeration, exact extrapolation, float numerics, or a text parse); the kernel only checks that the stored answer satisfies the stored relation, so the methods are the real check. 26 certificates (exhaustive boxes), 780 items stamped (30 per model) with `--no-reference-index`, all tier A `calculation-checked`, `status: draft`, overlays not live, English only, not human-reviewed. Curriculum book `cbse.12.maths` appended (bundled copy synced). Misconception titles and explanations are generated from the ids and need a reviewer's wording pass. Skipped (not exactly computable or need a diagram, graph or free text): proofs, graph sketching, monotonic intervals, equations of lines and planes (not unique), irrational answers (surds, logs, exponentials), definite integrals needing substitution tricks, and differential equations by separation. |
| Pair of linear equations lane (2026-11-24) | New Class 10 maths chapter in the content factory, chapter ref `cbse.10.maths.ch03`, 10 skills `MATH.ALG.PAIR.*`, 19 item models in `lanes/maths/` (`lin2.py`, `lin2_k.py`, `lin2_word.py`, `catalog_lin2.py`, `lin2_core.py`, `reference/lin2.py`, `misconceptions_pair.py`): graph reading from computed points, solution type, finding k, substitution, elimination, the ratio formula, five word problems (ages, a fraction, upstream and downstream, costs, a rectangle) and two reciprocal-substitution models. Original wording and numbers; no model call; no book text. Numbers are chosen backwards from integer solutions. Every item has three independent methods (a technique-specific closed form, SymPy, and a grid search or row reduction) that read only the structured model; a tuple is thrown away when they disagree (none were) or when it cannot give three distinct named wrong options. 49 `MC.PAIR.*` misconception ids tag every wrong option (sign slip when eliminating, adding instead of subtracting, one variable only, x and y swapped, dividing one term, mis-set word-problem relations, and others). Boxes are small (54 to 256 tuples) so each template certifies in minutes on the build machine. 19 certificates, 228 base items stamped through `stamp.py` with `--no-reference-index` (originality compared against nothing, as for every existing chapter). Decisions: no edit to the kernel, constants, schema, gate or loader; the chapter overlay `cbse.10.maths.ch03` is not live and the curriculum file has no chapter entry for it yet (shared file, left for its owner); the lane uses the existing prerequisite stub `MATH.ALG.LIN2.SOLVE_PAIR`; English only. Not done: review, Hindi and Nepali, diagrams, graph images, most diagnostic, checkpoint and explain variants (the `variants` command is resumable and was slow on the build machine). Targeted tests: `test_lin2.py` 59, `test_catalog.py`, `test_faults.py` (100 percent kill) and `test_reference.py` 91, `test_certify_small.py` all 19 templates; ruff, format, mypy and the region check clean. |
| Class 10 chemistry lane (2026-11-25) | New factory lane `chemistry` (`apps/api/app/factory/lanes/chemistry/`), branch `feat/factory-chemistry-c10`. 23 item models over four chapters (reactions and equations, acids bases and salts, metals and non-metals, carbon compounds), only the computable or rule-decidable parts. Balance and mass items go to the kernel stoichiometry verifier; the rest are exact linear relations in the kernel plus two independent methods each (own Fraction elimination vs SymPy, exponent bookkeeping vs Decimal log10, series rank vs electrode potentials, naming algorithm vs hand-written table, tree enumeration vs Otter counting). Reviewed data tables are in `tables.py` and marked unreviewed. Pairs where the school reactivity series and the electrode-potential cross-check disagree (Na/Ca, Hg/Ag) are never used. Items are tier A `calculation-checked`, `status: draft`, overlays not live; no person has reviewed any of them. Content in `content/cbse/10/chemistry`, curriculum entry appended to `content/curricula/cbse/curriculum.yaml`. Skipped: diagrams, free text, facts without two checks (see the PR). |
| Class 10 biology lane (2026-11-25, branch `feat/factory-biology-c10`) | Computed models first (owner-approved policy): `apps/api/app/factory/lanes/biology/`, 18 item models in four chapters (`cbse.10.biology.heredity` 9, `.environment` 4, `.reproduction` 3, `.life_processes` 2), skills `BIO.*`, misconceptions `BIO.MC.*`, content under `content/cbse/10/biology/`, curriculum block appended at the end of `curriculum.yaml`. Genetics items use the kernel's `genetics` checker (Punnett enumeration against the multiplication rule); the rest use the `algebra` checker. Every template has two further methods in their own independence groups (Punnett grid against allele shares, closed form against step-by-step simulation, listing every sequence, atom-balance search) and a seeded fault set (15 classes, 100% kill). All 18 templates certified exhaustively; 448 items stamped, tier A `calculation-checked`, `status: draft`, overlays not live, none reviewed by a person. Multiple choice only: no free text, no assertion-reason, no recall, no diagrams. Facts that need two independent sources (organ functions, enzyme names, normal ranges, ATP counts, named species facts) are held out for a later fact-graph step. Invented traits only in the genetics stems. | Reviewer approval; the fact-graph lane for held-out biology facts; diagnostic, checkpoint and explain variants (`python -m app.factory variants`); more items per template (stamp more) |
| Reviewer desk slice 9 (2026-11-25) | Reviewers-only mode, behind `REVIEWERS_ONLY` (default off; needs `REVIEWER_DESK_ENABLED`, else the API refuses to start). ASGI middleware `ReviewersOnlyMiddleware` in `app/main.py` answers 404 `{"detail":"not available"}` outside an allowlist (`/health`, `/ready`, `/staff/review` and below, `/auth/me`, `/auth/options`, `/auth/verify-otp`, `/agreements/me`, `/agreements/reviewer`); `/auth/request-otp`, docs and OpenAPI are closed. `production_config_errors` skips exactly SMTP_HOST, LLM_DAILY_CAP and HELPLINES in this mode; all other production checks stay. `app.operator check` marks email not needed. Learner-safety guards unchanged in normal mode; helplines must still be verified before any learner launch. No route or schema change. |
| Reviewer desk slice 8 (2026-11-25) | Reviewer terms acceptance, behind `REVIEWER_DESK_ENABLED` and `NEXT_PUBLIC_REVIEWER_DESK`. A `reviewer` role in the existing agreement catalog (one required item, own version `REVIEWER_VERSION` in `auth/agreements.py`; wording in `lib/agreement-copy.ts` `reviewerTerms`, draft). `optional_actor` refuses every `/staff/review` route for a reviewer without the current terms (403 `terms_not_accepted`); `REVIEWER_PATHS` gained only `/agreements/me` and `/agreements/reviewer`; the withdraw route is closed to reviewers. Login and `/staff/review` send a reviewer with pending terms to `/agreement`; the admin list shows `terms_accepted`. No acceptance IP or user agent is kept, because the agreement table does not record them. Targeted tests only. |
| Reviewer desk slice 7 (2026-11-25) | Template-level approval, records and queue only, behind `REVIEW_TEMPLATE_APPROVAL_ENABLED` (needs `REVIEWER_DESK_ENABLED`). Template version = (template_id, template_hash, generator_version) over draft items. Samples = easiest, middle (index n // 2), hardest by (difficulty, id); all when n < 3. A reviewer's template approval is derived: a standing approve on every sample at its current content hash whose `template_key` (server-set sha256 of template_id|template_hash|generator_version, `content_reviews.template_key`, migration 0041, nullable) equals the version's current key, so a template_hash or generator_version change voids earlier approvals and blocks; rows with a NULL or old key count only at item level. Required: 1, or 2 for template ids under `TPL2.PHY`, `TPL2.CHEM`, `TPL2.BIO`, `TPL2.HEALTH` and for 15% of the rest (`int(sha256(template_hash)[:8], 16) % 100 < 15`). A standing fix or reject on a sample blocks the version and puts all its items in `todo` (state escalated; blocked when the samples are all the items). Admin summary and detail routes; web card line, picker count and admin counts. One nullable column, no new table, no item hash or snapshot change. Not done, by decision: serving approved templates to students and writing `approved` into the YAML (a later, owner-reviewed step after the first pilot results). |
| Reviewer desk slice 6 (2026-11-25) | Two follow-ups, still behind the desk flags. (1) The card's `wrong_options` gained `explanation` (the misconception `explanation.en`, joined with a space when two rules name the same answer, "" when missing); the snapshot (version 2, `explanations` beside `labels`) and the YAML path build it the same way, a version 1 file is stale, and no item content hash changes (checked against the previous snapshot, 1,646 items). (2) `status=todo` on the review list: undecided on the current hash for the caller (withdraw makes it undecided, skip does not count), blind, 422 with the desk off; `/chapters` counts the same way; the web desk asks for the next up-to-10 todo items and drops ones already on screen (a skipped question still comes back), so there is no offset. |
| Reviewer desk slice 5 (2026-11-25) | Simple screen for brand-new reviewers, behind `REVIEWER_DESK_ENABLED` and `NEXT_PUBLIC_REVIEWER_DESK`. (1) API rule change: new decisions take three answers (`checks` length 3, fix-note `question_index` 0 to 2) and reason codes "1" to "6" (1 hard to understand, 2 wrong or doubtful answer, 3 wrong steps or method, 4 a choice or hint is wrong, 5 too hard or too easy, 6 something else); approve needs all three true; fix and reject need a reason, a severity and a fix note of at least 8 non-space characters per answer marked false (or a general note). Rows already stored (five answers, codes 0 to 9) are only read, never migrated. `REQUIRED_APPROVALS` stays 2. (2) Web: three questions with per-question "?" help, "Details for the team", "Other choices" section, one-line computer box (amber wording kept when not checked), Fix asks Must fix or Small fix and Reject sets blocker, Undo (Backspace, `withdraw`), time today meter, chapter picker, first-time tour (localStorage, every access guarded), admin page loads the real reviewer list. Not built: template-level approval. (Slice 6 added the student-facing sentence under each wrong choice.) |
| Reviewer sign-in codes (2026-11-25) | Free pilot without an email service, behind `REVIEWER_DESK_ENABLED` (web `NEXT_PUBLIC_REVIEWER_DESK`), default off. (1) `POST /staff/review/reviewers/{id}/sign-in-code` (admin only, reviewer accounts only, 409 suspended, 429 after 5 an hour) makes a one-time code through the same `otp_challenges` rows and verify path as an emailed code, returns it once, stores only the hash; audit table `reviewer_code_issues` (migration 0040) keeps issuer, reviewer and times, never the code. (2) `python -m app.auth.bootstrap admin-code EMAIL` makes the first admin (nothing else could, with no email). (3) A failed email send now removes its unsent challenge so it cannot shadow an issued code. (4) Web: "Create sign-in code" per reviewer (shown once, copy button, WhatsApp note) and "I already have a code from the admin" on `/staff/login`. (5) `docs/OPERATOR.md` section 11. Not covered: reviewer agreement acceptance, quality multiplier, template-level approval. Not tested against Neon or Vercel. |
| Reviewer desk slice 4 (2026-11-24) | API only, still behind `REVIEWER_DESK_ENABLED`. (1) Cold start: `content_review/snapshot.py` and `scripts/write_review_snapshot.py` write `content_review/review_snapshot.json.gz` (items, misconception titles, Hindi strings, chapter map; sorted, no timestamps; 0.4 MB) inside `apps/api`, so it ships with the Vercel API service. Rule: desk on, snapshot used when the content folder is absent, or present with a content signature (relative path plus SHA-256 of line-ending-normalised text) equal to the one recorded; otherwise the YAML is parsed as before (PR 120 cache kept). A test loads every item both ways and proves identical `item_content_hash`; another fails when the committed file is stale. (2) `GET /staff/review/chapters` and `class`, `subject`, `chapter` list filters from overlays plus the curriculum registry; chapters without a curriculum entry (maths ch03, ch09, ch10, physics) are reported and named from the overlay; pending counts use the list rule so they never show others' votes. (3) `GET /staff/review/pay-statement` (admin, JSON or CSV): standing approve, fix or reject per reviewer, item and hash, paid once, dated by the first paid decision; amount = count x rate (`REVIEW_RATE_PER_DECISION_INR` 30, `rate` overrides per request), `REVIEW_MONTHLY_CAP_INR` 4000 on the month of `to`; no quality multiplier; no payment data stored. Vercel findings are in `docs/OPERATOR.md` section 10. |
| Reviewer desk slice 1 (2026-11-24) | API only, off by default (`REVIEWER_DESK_ENABLED`). (1) Blind: until a reviewer has a standing decision on the current hash, the card hides approvals, blocked, notes and other reviewers; afterwards others show as "Reviewer N" (order of first decision), never an email; the list filter treats an undecided item as pending so ready and flagged cannot leak votes. (2) Append-only: one row per decision; a reviewer's standing decision is their latest non-skip row; a skip is kept (for time) but neither counts nor withdraws a decision; with the flag off a decision still replaces the row in place. Two distinct standing approvals per item and hash stay the rule; template-level approval comes later. (3) Server rules mirror the design mock (severity blocker, must_fix, nice_to_fix; reason code "0" to "9"; active seconds 0 to 7200). (4) Role: `reviewer` in `users.role` (roles are plain strings, so no enum change), made only by an admin invite; `optional_actor` refuses a reviewer on every path except `/staff/review` and the sign-in basics; `users.suspended_at` blocks any token at once. An invited reviewer is not subject to `REVIEWER_ALLOWLIST` (the invite is the approval); teachers and admins still are. (5) Pay export, admin only, pseudonymous labels. Not done: web screen, template-level approval, source links, video review, claim ledger. |
| Reviewer desk slice 3 (2026-11-24) | API only, still behind `REVIEWER_DESK_ENABLED`. (1) Speed: the slow part was parsing about 2,000 YAML files with the pure-Python loader on every call (about 18 to 21 s); `service.load_items` now caches the loaded items per process, keyed by a fingerprint of every YAML path, size and mtime under the content folder, under a lock, with `clear_items_cache()` for tests; hashing and validation are unchanged and the list reads all reviews in a few queries instead of one per item. (2) Undo: decision `withdraw` is a new append-only row; it ends the reviewer's standing decision on that hash (they must have one, else 409), so approvals and blocks stop counting and the two-approval rule is unchanged. The card is blind again for them, but a later decision by someone who had already decided is marked `changed_after_seeing` (worked out from the history, shown in `my_history` and counted in the export), so a changed vote after seeing others' notes is always visible. (3) `GET /staff/review/reviewers` (admin) and (4) `GET /staff/review/me/today` with `REVIEWER_DAILY_CAP_SECONDS` (default 12600, shown not enforced). No migration: the decision column is a plain string. Web changes for these are the next slice. |
| Reviewer desk slice 2 (2026-11-24) | Web screen, off by default (`NEXT_PUBLIC_REVIEWER_DESK`; the API needs `REVIEWER_DESK_ENABLED`). Replaces the list at `/staff/review` with the queue and one-question flow from the design mock; rules mirror the server (all five yes to approve, 8 non-space characters of fix note per needs-a-fix answer, reason and severity for Fix and Reject, skip and moving on blocked while a note is empty) and the server's 422 text is shown beside the field. Blind: approvals and others render only when the API sends them. Time: visible, unpaused seconds per question, clamped to 0 to 7200. Reviewer sign-in lands on `/staff/review`; admin page `/staff/review/reviewers`. Not built, by decision: Undo (no withdraw endpoint; the API is a separate slice), a reviewers list (no list route, so the admin page lists only accounts handled in the visit), the daily time cap in the mock (no API for it). Walked in a real browser as admin and two reviewers on a throwaway SQLite database. |
| Product shape | Each learner gets one personal Brownie chat. The chat hands out **checked cards** (quiz, step-entry practice, lesson scene, engine clip, notebook retest, listen button). There is no "just give me the answer" mode: code decides right or wrong, hints come first and always end in a full answer. Reason: plain chat lowered unassisted exam scores in a 2025 randomised trial (Bastani et al., PNAS), and a tutor kept beside the content went largely unused (Khanmigo trial, 2026). |
| Audiences | One age-neutral promise: "Your personal tutor for maths and science". Two doors: learner, and parent or teacher. Goals are asked inside the product (school Class 9 to 12, exam or job prep, maths for work and life, just curious). Everyone gets under-18 defaults until their age is known. No board name is shown to learners. |
| Languages | No language is the centre. The learner picks the language first (native names, the same sample sentence in each). Screen language, lesson language, voice, script and digits are separate settings. Hinglish is Hindi in Latin script (`hi-Latn`), a script choice, not a language; this replaces the earlier "Hinglish by default" decision. Nepali missing strings fall back to English with a label, never to Hindi. New Hindi and Nepali text stays draft until a native reviewer approves it. |
| Address form | Respectful by default: Hindi "aap", Nepali "tapai"; the friendly form ("tum", "timi") is a learner choice. Each register is its own hand-written string set, never rewritten at run time. |
| Fonts | **Owner choice (2026-11-22): Easy-read is the interface font.** Latin: Atkinson Hyperlegible Next (OFL, one variable file of about 33 KB covers all weights, against about 62 KB for the five Geist weights shipped today). Hindi and Nepali: Atkinson has no Devanagari, so the Devanagari stays Noto Sans Devanagari (already self-hosted, loaded only when Devanagari is drawn); Latin words and maths inside Hindi and Nepali text use Atkinson. Numbers stay in Geist Mono. Comfort offers two other choices, loaded only when chosen: Clean (today's Geist) and Book (Source Serif 4 with Noto Serif Devanagari). Google Sans is no longer a candidate. Still to do in P0: native Hindi and Nepali readers check how the Atkinson Latin and the Noto Devanagari sit together (specimen option D against A); if the pairing looks mismatched the Devanagari companion is chosen from the readers' answer, not guessed. Reason: Atkinson was designed for legibility, an easy-to-read default suits a wide audience, and studies show a reader's best font can be about 35% faster than their worst, so the choices stay. |
| Colour | The existing palette stays. Light is the default (dark text on light reads slightly better), dark is a choice. No glass, blur or gradient behind any reading text (extends UI-4 from lessons to chat and cards). Proposed dark refinements, to be checked by `tests/ui/tokens.test.ts` before use: text `#e6e9ef`, muted `#b8c0ce`, accent `#6cc4ff` with label `#021626`. Light link text `#0a5fbd`. Re-check white on `#0b6bd3` (computed 5.2:1; the token comment says 6.6:1). Colours are chosen for contrast and meaning only; "colour psychology" claims did not replicate. |
| Components | Radius scale 6, 10, 14, 20, 28 and pill; inner radius = outer radius minus padding. Hairline borders (text colour at 8%) only for cards and dividers; inputs, toggles and chips that must be found get a 3:1 border. Depth: two soft text-tinted shadows in light; a lighter surface and a faint top highlight in dark. Primary button is a pill, 48 to 52 px, with a faint top highlight; secondary has a visible border. Focus ring: 2 px solid accent, 2 px offset, never semi-transparent. Composer 56 px, radius 24, round send button inside. Tutor message: card with a hairline border; learner message: soft accent tint, no border. Motion 120 ms press, 200 ms small changes, fade only under reduced motion. |
| Type and controls | Lesson and chat text 17 px (18 optional), interface 16, captions 13 (14 in Devanagari); line height 1.5 Latin, 1.7 to 1.8 Devanagari, 1.7 for long explanations; heading ratio 1.2 on phones, 1.25 on laptops. Targets 48 px (44 floor on dense desktop controls), main action 52 to 56, gaps 8. Test at 320, 360, 600 and 840 px and at 200% text. |
| Teaching rules (from 3Blue1Brown) | Concrete before abstract; never start with a definition; ask which picture explains the idea; no animation without a purpose. They apply to lessons, chat cards and engine clips. |
| Voice | Kokoro stays the voice engine. English: `af_heart`, clips made on the server and cached (no large in-browser model by default). Hindi: a Kokoro Hindi voice only after a native listening test, fed Devanagari text only (romanised Hinglish scored poorly). Nepali: captions only until a free voice (Piper or Indic Parler-TTS) passes a native listening test; a paid voice needs the owner's approval. Maths is turned into words before speaking. A listen button on each tutor message, auto-read off, speeds 0.75, 1 and 1.25, sentence highlighting. |
| Typed text in chat | The 2026-11-04 rule stands: typed text is matched on the device for routing and commands. It is sent to a model only when the learner taps an explicit "Ask Brownie" action with a visible notice, educational questions only, and for under-18s only inside the consent scope. |
| Tutor that grows | Free progression, never a paid tier. Brownie first learns the learner from checked answers, then changes only teaching moves (pacing, hint depth, worked-example fading, what to practise next) and opens tools in turn. Name, voice and tone never change. Every change is one line with Keep and Undo. No learner labels, no learning styles, counts only, behind the existing flags (off by default), compared with a fixed-rule control before it is trusted. |
| Study rooms | Small closed rooms joined by code from a WhatsApp invite, one task at a time (find the mistake, compare two methods, a checked live quiz); Brownie checks the maths and never solves for the group. No private messages, no strangers, no photos at first, no ranking. Under-18s use tap-only messages until a parent agrees. Tutor-run rooms come after friend rooms. Needs the age gate first. |
| Dynamic explainer stories (2026-11-22) | Autonomous slice, decisions made without the owner. `app/explain/story_templates.py` builds an engine `story` by code, with no model, for six families: sign flip of `x - a = 0` and `x + a = 0`, quadratics with rational roots, linear `ax + b = c` with a whole-number answer, whole-number sums on a number line (within 20), circle area or circumference, Pythagoras with a whole-number side. Numbers are read with a strict parser (no `eval`) and every value and step is recomputed with the allowlist parser or sympy; a story is returned only if it passes the same role, hand-off and QA checks as a model story (fail closed), and `checked` goes only on code-verified values. Matching is most specific first (sign flip, quadratic, linear, Pythagoras, circle, number line); a question with two equations, two unknowns, a decimal, a number of four digits or more, an irrational or complex root, a non-whole answer or a missing parameter returns None (never guess), and the caller falls back to the model story or the plain "not available yet" message. Flags, both off by default: `STORY_TEMPLATES_ENABLED` (template first, no model call; the same safety screen, consent gate and English-only rule apply) and `EXPLAIN_VIDEO_STYLE=animated` (sends `options.style` on story jobs only). No new place where typed text leaves the device or is logged. Narration is English, authored in code, draft until a person reviews it; no translation. |
| Guided tutor, "Jarvis" (2026-11-30) | Owner ask (broad autonomy): a learner of any age anywhere types any problem on a blank screen and Brownie finds where they go wrong, then teaches with voice, drawings and figures they can move. Built **on the device**: `apps/web/lib/jarvis/` reads the text, routes it (greeting, safety, solve, concept, ambiguous, unsure), solves and verifies it in code (formula table by dimensions, equations via `lib/doubt`, mirrors and lenses), and plays a pure reducer lesson; typed text is never sent, stored or logged (the 2026-11-04 rule stands). Only skill scores and mistake ids are kept, on the device, with a Forget button. **Master switch `NEXT_PUBLIC_JARVIS_ENABLED`**: `false` hides the route (404) and every entry point at once; off in production unless exactly `true`, on by default only in `next dev`. Sub-switches: voice (on with the master, browser voice), listen (off; browser speech recognition may send audio to its maker, so it needs consent first), model (off; reserved, no model call exists). Global by design: no country, board or class-level wording; units are SI in code; text lives in copy tables so other languages can be added. Figures are code-drawn and code-checked; a figure is labelled checked only when its checks pass. Photos, a worded-by-model explanation route and server-side event sync are not built. |
| Guided tutor: idea questions (2026-11-30) | A question about an idea ("what is organic chemistry") that the device cannot solve is answered by Brownie's model only when the learner taps "Ask Brownie" beside a visible notice (the "Typed text in chat" rule). It uses the existing `POST /explain/chat` route with its consent, safety screen and limits, so no new server route. The answer is words only, labelled plainly as written by AI and not checked by the device; drawings and numbers still come from the device. Off by default: needs `NEXT_PUBLIC_JARVIS_MODEL=true`, API `EXPLAIN_ENABLED`, and the learner's `ai_processing` consent. |
| Guided tutor: any-topic scenes and voice (2026-11-30) | Owner approved "anything that makes the product best end to end": build the no-model steps now, the live planner in principle, and homework photos in principle. (1) **Scene Spec** (`apps/web/lib/jarvis/scene/`): one closed-vocabulary description for every drawn explanation (concept types decide the picture, not the subject; renderers for structure, process or cycle, comparison and timeline). Authors fill slots with words only; code does layout (no overlaps, tested), timing (one cue per beat) and style. A checker (`validateScene`) refuses anything outside the vocabulary or the limits. Scenes play through the existing lesson machinery (family `scene`), so voice, captions, tap-to-ask and the lesson tracker work unchanged. (2) **Guide cursor and staged drawing**: a small spark flies to each part as it appears and fades after pointing; lines draw in; reduced motion is honoured. (3) **Eight authored scenes** across maths, physics, chemistry, biology and general science, all marked `unreviewed`: the screen says a subject reviewer has not checked them, and nothing may be marked `reviewed` or `computed` without that approval (a test enforces it). No reviewer is assigned yet. (4) **Speaking any topic**: `speakable` now reads chemical formulas and ions, fractions, powers, Greek letters and maths signs; an English acronym lexicon spells out terms like DNA and pH; the browser's best installed voice is chosen; replies are spoken sentence by sentence. `/ask/voice` lists the voices in the browser with the pick and the reason. (5) **Not built, approved in principle**: the live planner (a model fills scene slots for an uncached question; needs its own key, daily cap and consent for under 18, one call per uncached question, claims labelled model-written until checked) and homework photos (to be read on the device only, no upload, until a decision on storage). (6) **Licences checked on the model cards (2026-11-30, not a legal opinion)**: Kokoro-82M weights and code are Apache-2.0, no gate, trained on permissive data; Indic Parler-TTS is Apache-2.0 but gated behind accepting conditions, lists Hindi and Nepali, and its training data includes CC BY 4.0 sets that need attribution; the earlier MIT listing was a third-party page. Neither is wired in yet. |
| Guided tutor: live planner, natural voice, 3D parts (2026-11-30) | Owner: do all three, skip the reviewer queue. (1) **Live planner ("Draw it for me")**: `POST /explain/scene` (`app/explain/service_scene.py`). A model picks one of four flat diagram kinds (process or cycle, structure, comparison, timeline) and writes short words; the server checks every field against fixed limits (title 40, label 26, cell 34, date 14, meaning 240, beat 220 characters; counts per kind), assigns the ids, writes the beats, refuses markup, links and control characters, and retries once; the web app checks the result again with the scene checker before drawing. A model never supplies coordinates, code or 3D geometry. Same gates as the lesson route: consent (`ai_processing`), safety screen, budget (`LLM_DAILY_CAP`), `/explain` rate limit, 24-hour shared cache keyed by the question; plus its own switch `EXPLAIN_SCENE_ENABLED` (default off). The button needs `NEXT_PUBLIC_JARVIS_MODEL=true`, appears only for an idea question and sends nothing until tapped beside the notice. The scene is always labelled "Brownie's AI wrote this" (provenance `model`); nothing checks its facts. Tested with fake models only: no live model call was made. (2) **Natural voice**: Kokoro-82M (Apache-2.0) through `kokoro-js`, run in a Web Worker so the page never freezes, English only, one-time download of about 90 MB (from the Hugging Face hub, cached by the browser). Offered once after the conversation starts, only on capable desktops (cross-origin isolated, 6 or more cores, memory, no data saver, no coarse pointer); after loading, a speed check (warm second sentence) decides: slower than 0.9x real time means it is not used and the browser voice stays. Measured on the dev laptop: 4.5x slower than real time without threads, 2.3x with threads, so it stays off there; it is expected to pass on faster machines and is untested with WebGPU. Needs `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` on `/ask` and on `/_next/static` (next.config.ts) for WebAssembly threads. Switch `NEXT_PUBLIC_JARVIS_NEURAL_VOICE` (on in dev, exactly `true` in production). (3) **3D parts**: Three.js (MIT) loaded only when a 3D scene starts; objects are built only from boxes, cylinders, spheres, cones and tori in named parts (`scene/objects.ts`): a circuit, a plant cell and a jet engine, each unreviewed. Parts grow in with the beats, labels pin to parts, the spark guides, tap-to-ask and drag-to-turn work, "Cut it open" clips the object; without WebGL the same parts show as the flat labelled diagram. Verified in headless Chromium with software WebGL. Not built: WebGPU, pre-rendered narration for library scenes, phones for the natural voice. |
| Guided tutor: more 3D objects and recorded narration (2026-11-30) | Owner: more 3D objects and the voice. (1) **Seven more 3D objects** in the part library (`scene/objects-more.ts`), all built from simple shapes, all `unreviewed`: layers of the Earth (nested spheres with a wedge taken out), a carbon atom (6 protons, 6 neutrons, shells of 2 and 4), a water molecule (bent at about 104.5 degrees), a flower, Earth, Moon and Sun (not to scale, 23.5 degree tilt), a lever, and a DNA double helix (made by a loop). Ten 3D scenes in all. Objects are now centred before framing, so tall ones (a flower, DNA) are not cut off. (2) **Recorded narration**: the 99 authored lines (the hello, the scene intro, each scene's beats and recap) are recorded once, offline, with Kokoro-82M (Apache-2.0, voice af_heart, fp32) by `npm run narration` (needs ffmpeg with MP3 support named in `FFMPEG`; model downloaded once), and shipped as 99 small MP3 files plus a manifest in `public/narration/en` (about 3 MB, 7 minutes of speech). A line is found by a hash of its exact text; an unrecorded line is spoken live as before, and a recording that cannot play falls back to live speech. English only. A test fails if a scene sentence changes without re-recording, or if a recording is left for words that no longer exist. Order of preference in the speaker: recording, then the on-device natural voice if loaded, then the browser voice. Works on every device, including phones, with no model to download. Checked acoustically only (loudness spread 5 dB, no clipping, no silent file); a transcription check was blocked by the machine's application-control policy, so intelligibility has not been measured by machine. (3) **Bug fixed**: each beat advanced after a fixed 3 seconds, so a long sentence was cut off when the next beat's speech began (all lessons, mirrors included). A beat now lasts at least its own time (scene beats get about 62 ms per character, 2.6 to 14 seconds) and never ends while Brownie is still talking (30 second cap). |
| Open answers (2026-12-23) | Owner decisions recorded in `docs/adr/0006-open-answers.md`: Anthropic Haiku 5.5 only, Class 9-12 maths and science for everyone, caps 20 a day per learner and 5,000 a day, sign-up is the consent, no AI or unchecked tags, ask before telling, number check before anything is shown, machine-checked content served without a person. Open: DPDP s.9(1) guardian verification needs counsel. |


If something else is ambiguous and not blocking, pick the simplest option, add a row here, and continue.

---

## 3. Open questions (non-blocking unless marked)

- **Blocking before public launch:** legal review of guest mode, guardian consent and free-text input for the chosen jurisdiction.
- Which curriculum and book edition launch first; which section → skill map the curriculum lead signs off.
- Written permission to index textbook text, or authored notes only.
- Native-speaker reviewers per medium locale; TTS quality per locale (recorded audio may be needed).
- Diagnosis thresholds (fast-answer ms per item type, wheel-spinning counts) — tune from pilot logs.
- Eval-set sizes: start with ≥ 50 LLM phrasing turns, ≥ 100 grounding questions (incl. 30 out-of-scope, 20 injection), ≥ 30 per locale.

---

## 4. Out of scope (keep the design open)

Notes/notebook photo explanations, voice, native mobile app, chat channels, learned teaching policy, payments, subjects beyond maths, curricula beyond the first, open-ended chat.

---

## 5. Guardrails (do not weaken)

Enforced in code + tests. Full list in [ARCHITECTURE.md](http://ARCHITECTURE.md) and `.cursor/rules/project.mdc`.

- Orchestrator owns pedagogy; LLM only phrases; diagnosis is deterministic.
- Every wrong answer is classified before a response is chosen.
- Help escalates one level at a time; retry hints 1–2 and step hints never leak; hint 3 is only the reveal lead-in.
- Reveal only after the retry following hint 2 is wrong, or `show_solution` after 2 hints; then a different similar item.
- Exactly one BKT update per item. Lesson beats, explain-back grades and checkpoint scores never update BKT/FSRS.
- Correctness from the verifier (incl. widget predicates re-checked on the server), never the LLM or client.
- Mastery ladder levels require their evidence; "Solid" requires delayed recall.
- Wheel-spinning stops drilling; never end a session on a failure.
- Study Mode statements cite approved passages or say "not in your book"; no web fallback.
- Unknown-licence content is never indexed.
- Production serves approved, live content only, unless `ALLOW_DRAFT_CONTENT=true`.
- No PII to the LLM; consent and profile gate AI features; no dark patterns, ranks or streak threats.
- No country/board/language constants in code.

---

## 6. Milestone protocol

After each milestone:

1. Run the tests required for that milestone.
2. Update checkboxes in this file.
3. Summarise what changed (and any new Decisions).
4. Stop for review. Do not start the next milestone until told.

---

## 7. Completed (v1)


| Milestone                                  | Status                                                                |
| ------------------------------------------ | --------------------------------------------------------------------- |
| M0 Plan & scaffold                         | Met 2026-10-02                                                        |
| M1 Content pipeline                        | Met 2026-10-02                                                        |
| M2 Accounts & consent                      | Met 2026-10-02                                                        |
| M3 Learner model (BKT + FSRS)              | Met 2026-10-02                                                        |
| M4 Orchestrator + verifier (no LLM)        | Met 2026-10-02                                                        |
| M4.5 Content / policy / observability pass | Met 2026-10-02                                                        |
| M5 Diagnostic & checkpoint                 | Met 2026-10-02 (checkpoint parts move into the research module in G0) |
| M5.5 Content templates                     | Met 2026-10-02                                                        |
| M6 LLM gateway                             | Not started → becomes G4                                              |
| M7a Online student player                  | In progress → completed parts are kept; remaining scope folds into G5 |
| M7b Offline + sync                         | Not started → becomes G9                                              |
| M8 Parent & teacher views                  | Not started → becomes G10                                             |
| M9 Hardening                               | Not started → becomes G11                                             |

### v1 Met notes (from the v1 plan)

**M0 — Plan & scaffold**

**Accept:** `docker compose up` runs api + web + db + redis; CI skeleton green. **Met 2026-10-02:** compose stack healthy; `/health` and `/api/health` return ok; local ruff/mypy/pytest and tsc/vitest passed.

**M1 — Content pipeline**

**Accept:** validator catches broken refs, cycles, missing hints, checkpoint leakage, solution/answer mismatch, leak in hint 1–2, and failed live-chapter counts; seed loads; drafts hidden unless the env flag is set. **Met 2026-10-02:** 23 pytest passed; seed validates (12 skills, 8 misconceptions, 120 items = 60/30/30, forms A/B 15 each); SQLite load succeeded; overlays warn not-live because every item is draft.

**M2 — Accounts & consent**

**Accept:** no session without `tutoring`; teachers cannot see students without `teacher_share`; PIN locks after 5 failures; OTP rate-limited; parent export/delete works. **Met 2026-10-02:** 106 pytest passed on docker-compose Postgres (105 + loader on SQLite; postgres loader included when `TEST_DATABASE_URL` is set). Alembic `0001_m2` applies on Postgres (`scopes text[]`). OTP logs to console when SMTP is unset. Mid-session consent revoke ends the session with `ended_reason=consent_revoked` and `llm_called=false`.

**M3 — Learner model**

**Accept:** all tests above green. **Met 2026-10-02.**

**M4 — Orchestrator + verifier (no LLM)**

**Accept:** all tests above green with authored content only (no LLM). **Met 2026-10-02:** seed 126 items (60/36/30), 0 needs_teacher_check, validator + loader + 162 pytest green on Postgres; pure `policy()` + allowlist verifier; sync_guardrails fixtures cover ignore-client-correct, illegal reveal, hint-3-not-retry, SIMILAR_ITEM.

**M4.5 — Content / policy / observability / review quality pass**

**Accept:** Postgres validate/load/tests green. **Met 2026-10-02:** seed 126 items (60/36/30), 0 hint-leak errors, ≥3 practice structures and all three tiers per skill, 174 pytest green on Postgres (`yourtutor_test`); `content_gap` + nearest-tier fallback; hypothesis scripted students; review CLI hash reset; transition Mermaid drift test. **Note for M5:** placement diagnostic should use about one item per skill (12 items), with a second item only on borderline results.

**M5 — Diagnostic & checkpoint**

**Accept:** checkpoint items never in practice; diagnostic seeds mastery; checkpoint score does not; token cannot be issued without consent; comparison path works without a tutor session. **Met 2026-10-02:** one-per-skill placement, second item only if first wrong and prereq correct; fail-twice skips dependents (low prior); I-don't-know is incorrect with p_guess=0; cap 15 min / 16 items; `checkpoint_results` only; within-site random tutor A/B counterbalance; comparison token requires consent; analytics CSV is research-scoped and PII-free.

**M5 fixes (2026-10-02):**

**M5.5 — Content templates**

**Accept:** generated practice passes the validator; approval inheritance resets on edit. **Met 2026-10-02.**

G0 (2026-10-04) is tracked under §8. Post-G0 verification: API pytest **232 passed** on Postgres in default and randomized order (seeds 1–3); vitest 33 passed; `tsc` ok.

---

## 8. v2 milestones

Order: generalise first (cheap now, expensive later), then the ladder (G1), then **S1, a visible vertical slice, before G2** so real people can react early; then the rest of the teaching core (G2–G3), the LLM and UI on top of it, grounding Ask, offline, and the adult views.

### G0 — Region-neutral registries

- [x] `config/locales.yaml` + `locales` table: code, name, script, fallback chain, status (Alembic 0012; seeded from the YAML, re-synced by the content loader)
- [x] `config/grade_bands.yaml` (A–D) + loader, tested. *Wiring it into behaviour is carried to G2 (session caps), G4 (LLM style) and G5 (UI) below.*
- [x] `config/jurisdictions/default_strict.yaml` + loader; `JURISDICTION_PROFILE` env (default `default_strict`; unknown id stops startup)
- [x] `content/curricula/` + tables `curricula`, `books`, `chapters`, `sections` (Alembic 0009, 0011); overlays gain `section_map`; seed chapters have placeholder sections; validator checks `section_map` references
- [x] Migrate `students.board` enum → `curriculum_id` + `book_id`; locale columns → text FKs; `timezone` free IANA string (Alembic 0010; `board` column kept as read-only compat)
- [x] Remove all country/board/language enums and constants from code (CI guard clean; legacy-board curricula stay separate from `sample_board` by Decision). The remaining read-only `board` compat is carried to G1, G5 and G6 below.
- [x] Verifier: Unicode-generic digit normaliser + curriculum notation profile
- [x] `RESEARCH_MODULE` flag; checkpoint/participant/token/analytics routes only mounted when on (no research jobs exist yet)
- [x] Context key object (§6 Arch) used by session start and content lookup (LLM calls: no gateway until G4)

Accept:

- [x] grep-based CI check: no hard-coded curriculum, locale or time-zone literals outside `config/`, `content/`, tests
- [x] Migration up/down on Postgres with data present (`tests/migrations/test_roundtrip.py`: downgrade to `0008_retire`, upgrade to head); all existing tests green after migration
- [x] Digits from at least 4 different Unicode scripts normalise; decimal-comma profile parses `2,5`
- [x] Research routes return 404 when the flag is off; existing M5 tests pass with the flag on
- [x] Locale fallback walks the chain; empty/placeholder strings count as missing

**Status:** **Met 2026-10-04.** API pytest **256 passed** on Postgres (`-p no:randomly`, and `pytest-randomly` seeds 1, 2, 3 all 256 passed); `ruff check` 0 errors, `ruff format --check` clean, `mypy` 0 errors (135 files); vitest 33 passed; `tsc` ok; region-literal check clean; locale generation no diff; content validates (12 skills, 370 items, 2 overlays) and loads; migration downgrade to `0008_retire` and upgrade to head tested with data. Playwright not run (no UI change).

**Carried out of G0** (unchecked items in the target milestones): overlay `board:` → G1; grade-band wiring → G2 (session caps), G4 (LLM style), G5 (UI); `board` compat field removal and client `device_timezone` → G5; `classes.board` → G6.

### G1 — Student model v2 (mastery ladder)

- [x] Item `role` field (recall, explain, procedure, apply, transfer); validator requires it (`56a9c65`)
- [x] Seed chapter: add ≥ 1 explain, ≥ 1 apply, ≥ 1 transfer item per skill (draft) (`d45b2fe`; 36 items)
- [x] `mastery.ladder_level`, `ladder_evidence`, `flags`; pure `ladder.compute(events)` in Python + fixture-shared spec (`92c50f6`, `a900920`)
- [x] Level 4 requires `p_known ≥ 0.95` + 3 consecutive unhinted correct first attempts across ≥ 2 structures (`92c50f6`)
- [x] Level 7 requires FSRS recalls at ≥ 7 and ≥ 21 days; incorrect recall drops 7 → 6 (`92c50f6`; reviews need FSRS cards, wired in `8ad3fdf`)
- [x] Student status mapping (Not started / Learning / Can do it / Solid / Review due) (`423f8bd`)
- [x] T = first overlay skill with ladder < 4 (`c0511ed`)
- [x] Live-chapter threshold adds role coverage (`5b8fac6`)
- [x] *Deferred from G0:* overlay YAML `board:` field replaced by `curriculum_id` (`dc57a95`)

Accept:

- [x] Ladder fixtures: each level reached only with its evidence; hinted correct never reaches 4; one-structure streak does not reach 4 (`packages/shared/fixtures/ladder/`, 14 fixtures)
- [x] Recompute from event log equals incremental result (hypothesis on random logs; `recompute_ladders` vs stored in `tests/player/test_ladder_persistence.py`)
- [x] Review-due status appears when FSRS card is overdue and clears on correct recall (`tests/player/test_review_due_flow.py`, `tests/learner/test_status.py`)
- [x] Existing BKT one-update-per-item tests unchanged and green (`tests/learner/test_bkt.py`, `test_fsrs.py`, `test_properties.py` untouched)

**Status:** **Met 2026-10-05.** API pytest **379 passed (379 collected)** on Postgres in one piece (`-p no:randomly`), and `pytest-randomly` seeds 1 and 2 each 379 passed (up from 256 at G0); `ruff check` 0 errors, `ruff format --check` clean, `mypy` 0 errors (154 files); vitest 33 passed; `tsc` ok; region-literal check clean; locale generation no diff; content validates (12 skills, **406** items, 2 overlays) and loads; Alembic head `0015_g1_overlay_curriculum`, round-trip downgrade to `0008_retire` and upgrade to head tested with data. Playwright not run (no UI change). Process notes: the full suite was killed twice for low memory mid-milestone (see the G2 memory item); four reason-choice `explain` seed items still need teacher sign-off.

### S1 — Vertical slice (runs before G2)

A phone-sized path through the seed chapter that people can open and judge: login → subject → chapter map → chapter page → lesson → practice → done. Preview tools (scenarios, `/dev`, screenshots) are in `docs/UI_PREVIEW.md`.

**S1a — playable lesson**

- [x] Met 2026-10-07. Schemas in `packages/shared/schemas/` for lesson (beats), scene script (`write_text`, `draw_shape`, `draw_arrow`, `highlight`, `pause_and_ask`) and widget params/state/goal; validated in Python and TS
- [x] Met 2026-10-07. Scene player (SVG, 360 px): progressive drawing, pause/replay, captions always on, `pause_and_ask` with feedback, reduced motion respected, no external libraries
- [x] Met 2026-10-07. Widgets `balance_scale` and `function_graph` with goal predicates in Python and TS (shared fixtures); the server re-checks the final state and rejects a forged result
- [x] Met 2026-10-07. Lesson runner for one skill: predict → explore (widget) → explain scene → worked example → check item; lesson beats never write BKT/FSRS, the check item does exactly once
- [x] Met 2026-10-07. Content: a draft lesson for the linear-equation skill ported from the approved prototype (`docs/prototypes/balancing-equations-lesson.html`) plus lessons for 3 more skills (draft, English, authored text; every scene has `skill_id` and `source_ref`)
- [x] Met 2026-10-07. `/dev/lessons` lists every lesson and opens each without login (dev only)
- [x] Met 2026-10-07. Playwright: the full lesson with a 360 px screenshot of each beat

Result: pytest 467 (one piece; seeds 1 and 2: 467 each), vitest 111, test:ui 8 specs (with the 6 scenario specs); 17 lesson screenshots in apps/web/test-results/screens/lesson-*.png.

Deferred from S1a (unchecked): lesson strings in the locale registry (S1b); lesson tables in the DB and lesson review workflow (G3); offline caching of scene scripts (offline milestone); `faded_example`, `number_line`, `area_model`, `fraction_bar` (not built).

Accept: lesson beats never write BKT/FSRS; the check item writes once; a forged widget result is rejected; schemas validate; screenshots show each beat.

**S1b — student flow end to end**

- [x] Met 2026-10-07. `GET /students/{id}/chapters`: id, title (locale + fallback), live, status (`not_started`, `learning`, `can_do_it`, `solid`, `review_due`), `recommended: true` on exactly one chapter; non-live chapters return `coming_soon` and cannot be started (server-enforced); no hard locks between live chapters
- [x] Met 2026-10-07. `GET /students/{id}/chapters/{chapter_id}/skills`: skill path with per-skill status; visual unlock when the previous skill reaches "Can do it"
- [x] Met 2026-10-07. Chapter map UI (status chips, one recommended chapter, "Coming soon" cards) and chapter page with the skill path and a logged "Skip ahead" test-out (2 unhinted-correct hard-tier items incl. one apply/transfer → level 4, `evidence=test_out`; failure returns without penalty copy)
- [x] Met 2026-10-07. Starting a skill: new skill → lesson then practice; known skill → practice. Done screen: what was learned, skill statuses, next recommendation, remaining active minutes; no streaks or ranks
- [x] Met 2026-10-07. Warm-up first when reviews are due, with plain-words copy (today a warm-up looks like any other question)
- [x] Met 2026-10-07. **Fix:** "Resume" on Today opens `/session/<id>` for an idle-ended session and shows "Done for now / idle / Back to Today"; Resume must reopen the session. Also replace the raw `practice` and `idle` labels with locale-registry copy
- [x] Met 2026-10-07. Playwright: login → map → chapter → lesson → practice (wrong → hint → retry) → done at 360 px; scenarios `new_student` and `mid_chapter` in the spec

Result: pytest 534 (one piece; seeds 1 and 2: 534 and 534), vitest 137, test:ui 10 specs; 17 flow screenshots in apps/web/test-results/screens/flow-*.png.

Deferred from S1b (unchecked): chapter and student-flow strings are English only until the locale review (G8); Today stays as a dev/utility page (minutes left, Resume, diagnostic and checkpoint buttons) and is no longer the first page after login; no first-run "quick warm-up" offer (G5); a chapter that is partly done shows the weakest skill status per ARCHITECTURE 11.3, which reads as "Not started" while the card says "4/12 skills you can do" (pilot check: decide whether to show "Learning" once any skill has started).

Accept: a student completes the path on a phone; a coming-soon chapter cannot be started via the API; exactly one recommended chapter; status-derivation tests for each state; lesson beats never write BKT/FSRS.

**Done so far (P3, setup):** `python -m app.dev seed_scenarios` (5 scenarios by replaying events through the real engine), `/dev` page with one-click log in as, dev-only `GET/POST /dev/*`, phone preview docs, `npm run test:ui` with 360 px screenshots.

### G2 — Diagnosis engine + policy v2

**G2a (P6, branch `g2a-diagnosis`) — Met 2026-10-08** for the items ticked below; G2b (R33–R40, P7) — Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs; random seeds 1 and 2: 757 and 757). pytest 660 (one piece; seeds 1 and 2: 660 and 660), vitest 153, test:ui 13 specs; whole suite in one process peaks at 354 MB (target 2 GB); 12 Playwright screenshots in `apps/web/test-results/screens/help-*.png` and the earlier flow, lesson and scenario screens. The S1 pilot check (B5) was still pending when P6 started (gate waived by the product owner).

Draft content note: the step hints, restated questions, slip patterns, intermediate values and `min_plausible_ms` on all 336 practice items are machine drafts (generic wording, English plus reviewer placeholders); a teacher must edit them before any item is approved. The restated question repeats the stem, which reads awkwardly.

- [x] Met 2026-10-08. **Test-suite memory check (start of G2):** measure peak memory per test directory; find and fix leaks (undisposed engines/sessions, large fixtures). Target: the full suite runs within 2 GB. *Finding: during G1 and P3 the suite was killed three times for low memory. Time is the other problem: the full suite takes 20 min to almost 2 hours. About 15 tests each validate or load the whole seed bundle at ~75 s apiece (e.g. `test_role_coverage`, `test_overlay_curriculum`, `test_loader_guard`, `test_sections`), and `test_templates::test_generation_is_deterministic` takes ~230 s and `test_simulations::test_scripted_students_on_seed` ~150 s. Share one validated bundle per session (fixture) and speed up validation.* *Measured 2026-10-08: no leak; max 354 MB for the whole suite, 208 MB for the heaviest directory*
- [x] Met 2026-10-08. `diagnosis.classify()` pure, with item fields `slip_patterns`, `prereq_signatures`, intermediate step values, `min_plausible_ms`
- [x] Met 2026-10-08. R30 diagnose before hint; R31 `check_your_work` for slips
- [x] Met 2026-10-08. R32 `request_help` → `ask_stuck_point`; choices route to hint 1, step hint, `hint_restate`, or recheck
- [x] Met 2026-10-08. Item fields `step_hints[]` and `hint_restate`; validator leak-checks step hints
- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). R33 prerequisite probe; R34 wheel-spinning stop + `teacher_alerts`
- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). R35 disengagement → `break_or_switch`; R36 frustration de-escalation; R37 challenge; R40 never end on failure
- [x] Skip-ahead test-out (§9.7 Arch) with `evidence=test_out` *(covered by S1b)*
- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). Praise trigger rules; encouragement only on triggers (authored copy)
- [x] Met 2026-10-08. `request_hint` kept as an alias of `request_help`
- [x] Met 2026-10-08. Transition table + Mermaid markers updated; drift test *R31 and R32 rows added; R33-R40 follow in P7*
- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). *Deferred from G0:* grade bands (`config/grade_bands.yaml`) drive session caps (soft/hard active-time caps per band, ARCH §20)
- [x] Met 2026-10-08. Session resume only until local midnight in the student's time zone; after that, start a new session (progress carries via the student model). Test with injected clocks. *Finding: `start_session` resumes any idle-ended session with no age limit (seen in G1 step 8).*

Accept:

- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). Scripted students (hypothesis): slip student gets `check_your_work` then ladder; misconception student gets targeted hints; prerequisite-gap student gets a probe within 3 failures; random guesser triggers `break_or_switch`; strong student hits `challenge` after 3 unhinted correct
- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). Wheel-spinning detected by item 10 on a skill in 100% of simulated non-learners; teacher alert row written only with `teacher_share`
- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). Help escalation is monotonic in every simulated session; no reveal before v1 conditions
- [x] Met 2026-10-09 (pytest 757, vitest 160, test:ui 15 specs). No session ends immediately after a reveal or wrong answer (R40) while staying within hard cap + 1 item
- [x] Met 2026-10-09 (leak checks in tests/content/test_diagnosis_fields.py, BKT once per item in tests/orchestrator/test_help_simulation.py). Stuck-point step hints pass leak checks; BKT still updated exactly once per item

### G3 — Lessons, scenes and widgets (backend + content)

- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Schemas in `packages/shared/schemas/`: lesson, scene script, widget params/state/goal *(covered by S1a)*
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Widget registry with Python + TS predicate mirrors: `balance_scale`, `function_graph` *(covered by S1a)*
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). `lessons`, `scenes`, `widgets` tables; loader + validator (schema, source refs, approved sources, size budget)
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). R38 lesson path (problem-first if prerequisites ≥ level 4, else worked-example-first); faded examples
- [ ] *Events done (plus `faded_answer`); actions kept as `predict` / `worked_example` carrying the lesson, see Decisions; not ticked until you confirm.* Events `predict_response`, `interactive_result`, `scene_answer`; actions `lesson_*`, `worked_example`, `faded_example`
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Server re-checks widget predicates; client result ignored *(covered by S1a)*
- [ ] *Lessons and scenes carry `source_ref` (checked against the approved sources); items do not yet.* Every item/scene/lesson carries `section_id` / `source_ref` (Layer A grounding)
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Seed: one draft lesson per skill in the seed chapter (≥ 4 using widgets) *(S1a covers 4 skills; the rest stays here)*
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Live-chapter threshold requires an approved lesson per skill

Accept:

- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Shared predicate fixtures pass in Python and TS
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). A forged `interactive_result` with an unsolved state is rejected/flagged
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Lesson beats never write BKT/FSRS; the check item does (once)
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Novice vs ready student get different lesson orders (fixtures)
- [x] Met 2026-10-10 (pytest 777; random seeds 1 and 2: 777 and 777; vitest 167; test:ui 15 specs). Scene scripts ≤ 50 KB/min; every text node traces to an approved source

### G4 — LLM gateway (was M6, extended)

- [ ] *Built and tested with a fake provider; the Claude path is not exercised (no key) and `adapt_explanation` is not used by a session yet.* Claude gateway; purposes: `personalise_hint`, `adapt_explanation`, `grade_explain_back`, `encourage`, `draft_content` (authoring only); `answer_doubt` stubbed for G7
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). Prompt includes constitution excerpt + grade-band style profile + authored source + glossary + forbidden answer
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). Post-checks: schema → leak → grounding/citation → length (band word limit) → tone (no person-praise, no shaming) → moderation → language → regenerate once → authored fallback
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). `llm_calls` + review-queue sampling; gated on `ai_processing` and API key
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). Explain-back without key/scope: store text, show authored model explanation, no grade
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). `draft_content` CLI writes `status: draft` only; refuses to run in production
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). `evals/` suites: phrasing (leak, length, tone, language), explain-back rubric agreement
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). *Deferred from G0:* grade-band style profile (word limits, tone) wired into LLM prompts and post-checks

Accept:

- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). *Scripted replies only; a live run is what measures a model.* Leak rate 0% and tone violations 0% on the eval set
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). Word limits respected per band
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). No-key and no-scope sessions complete end to end
- [x] Met 2026-10-10 (offline; pytest 866; random seeds 1 and 2: 866 and 866; vitest 167). Explain-back grade never changes ladder, BKT or FSRS

### G5 — Student app v2 (absorbs M7a)

- [ ] *Curriculum, grade, subject and language are built (`/start`, `GET /context/options`); the curated school list is deliberately not, see Decisions.* Context picker: curriculum → grade → subject → (book/medium); curated optional school list with "Other"
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Guest start (`POST /guest/start`): random id, no PII; retention per profile
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). First run: "Quick warm-up to find where to start" / "Start from the beginning"; no "test" wording, no marks; nothing automatic; warm-up re-offered after 2nd session with respected "not now"
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Subjects → Chapter map (`GET /students/{id}/chapters`): statuses, one recommended, Coming soon (server-enforced), no hard locks *(covered by S1b)*
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Chapter page: skill path with statuses, visual unlocks, Skip ahead *(covered by S1b)*
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Session player: warm-up, lesson beats (predict, explore widget, scene player with pause-and-ask, worked/faded examples), practice (math input + MCQ), feedback, stuck-point picker, hints, check-your-work, reveal, similar item, prerequisite probe, challenge, explain-back, break/switch, done *(lesson beats and warm-up copy: S1a/S1b; the rest stays here)*
- [ ] Scene player: SVG/JS, captions, optional audio, offline-cacheable *(covered by S1a; offline caching stays here)*
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Source chips on explanations
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Family/school login (family code + PIN) kept from M7a *(covered by S1b)*
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Grade-band styling (read-aloud default, choices), 360 px layout, large targets, low data *(360 px layout covered by S1; the rest stays here)*
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). *New strings are English with the registry fallback.* UI strings via locale registry with fallback *(covered by S1b for the slice)*
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). *Deferred from G0:* client sends `device_timezone`; resolution order student → curriculum default → device → UTC already in the API
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). *Deferred from G0:* grade bands drive UI styling (read-aloud default, choices, target sizes)
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). *The `board` request field and column stay for compatibility.* *Deferred from G0:* remove the read-only `board` compat field from student API responses once clients use `curriculum_id` / `context_key`

Accept:

- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Playwright: guest onboarding → chapter map → lesson (widget + scene) → practice (wrong → check-your-work or stuck picker → hint → retry → reveal → similar) → done
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). First login creates no session; skip leads to practice on T; warm-up offer after 2nd session and "not now" remembered
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). Coming-soon chapter cannot be started via API
- [x] Met 2026-10-10 (pytest 902; random seeds 1 and 2: 902 and 902; vitest 185; test:ui 16 specs). *Measured with a Playwright byte count on a production build; Lighthouse itself was not run.* Lighthouse mobile: page weight budget met on a lesson screen

### G6 — Accounts and consent v2

- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Guest → family upgrade (`POST /guest/{id}/upgrade`) links records after guardian consent
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Consent scopes availability from jurisdiction profile (`tutoring`, `teacher_share`, `ai_processing`, `free_text`, `research_pseudonymised`)
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). School mode via staff-assigned `site_id`; no school/surname/phone/address fields on students
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Guest retention job (delete after profile inactivity window; `python -m app.retention purge_guests`); export/delete for family
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Role matrix updated for guest
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). *Deferred from G0:* `classes.board` replaced by `curriculum_id`

Accept:

- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Upgrade preserves all events and ladder state
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Guest records purge after the configured window (time-travel test)
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Features requiring a scope are refused without it, per profile fixtures
- [x] Met 2026-10-10 (pytest 938; random seeds 1 and 2: 938 and 938; vitest 185). Existing M2 tests green

### G7 — Study Mode Ask (grounding Layers B–D)

- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). `passages` table + loader with licence rule; *Embeddings are a hashing (lexical) embedder stored as JSON, searched in Python within the context key; pgvector and a model-backed embedder are not used yet.* embeddings for approved passages only (drafts only with ALLOW_DRAFT_CONTENT)
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Ask flow: input safety → current-item guard (routes to stuck picker) → Layer A → scoped hybrid search → gate (answer / clarify / out_of_scope) → `answer_doubt` with citations → Layer D verify → source chip
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). `content_gaps` logging (question hash unless `free_text` consent)
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Meaning-preservation check against passages; fallback to passage text
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Feature flag `ASK_ENABLED`; guest default off
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Grounding eval suite *(offline, scripted replies and author-written cases; it is not a measure of real student traffic, and the thresholds were tuned against it. `--live` is unrun.)*

Accept:

- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Unsupported-claim rate < 1%; correct abstention ≥ 95% on out-of-scope set; citation accuracy ≥ 98%
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Current-item guard: 100% of "solve this item" questions routed to the hint ladder
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Injection set: 0 rule changes or scope escapes
- [x] Met 2026-10-11 (targeted tests 495 passed (ask, llm, auth, meta, content, migrations, registries); full suite deferred to the end). Unknown-licence passage cannot be loaded

### G8 — Content scale-up tooling

- [x] Met 2026-10-11 (targeted tests: 454 passed (content, lessons, llm, ask, dev, meta)). *CLI only (`python -m app.author`); there is no authoring UI.* Authoring UI/CLI: section passages → `draft_content` → validator → teacher review queue → approve
- [x] Met 2026-10-11 (targeted tests: 454 passed (content, lessons, llm, ask, dev, meta)). *The coverage report and a validator warning exist, and four apply/transfer templates for the one- and two-step skills were added (draft, items not generated yet); ten skills still have no apply/transfer template, which is content work for the curriculum lead.* Template coverage for roles (apply/transfer templates)
- [x] Met 2026-10-11 (targeted tests: 454 passed (content, lessons, llm, ask, dev, meta)). Review export/import with hashes (from M4.5) extended to lessons and scenes
- [x] Met 2026-10-11 (targeted tests: 454 passed (content, lessons, llm, ask, dev, meta)). *The workflow and sheets exist; no translation was produced or approved, and no real reviewer has used it.* Locale review workflow: reviewer fills per-locale strings; machine drafts never auto-approved

Accept:

- [x] Met 2026-10-11 (targeted tests: 454 passed (content, lessons, llm, ask, dev, meta)). A chapter can go from passages to live using only the tooling + teacher approvals
- [x] Met 2026-10-11 (targeted tests: 454 passed (content, lessons, llm, ask, dev, meta)). Editing any approved object resets approval via hash

### G9 — Offline + sync (was M7b, extended)

- [x] Met 2026-10-11 (targeted tests: pytest 510 (offline, orchestrator, learner, player, verifier, packs, meta), vitest 304 (all), test:ui offline spec). *Items, lessons (with their scenes and widgets) and learner state are in the pack; the offline page plays practice, not the lesson player, so lesson beats are not yet shown offline.* Packs: offline-verifiable items, lessons, scenes, widgets for a chapter
- [x] Met 2026-10-11 (targeted tests: pytest 510 (offline, orchestrator, learner, player, verifier, packs, meta), vitest 304 (all), test:ui offline spec). TS mirrors: policy (incl. R30–R40), diagnosis, ladder, BKT, ts-fsrs, widget predicates — same fixtures
- [x] Met 2026-10-11 (targeted tests: pytest 510 (offline, orchestrator, learner, player, verifier, packs, meta), vitest 304 (all), test:ui offline spec). Sync: server re-verifies, ignores client correctness and widget results, recomputes ladder/BKT/FSRS, rejects/flags illegal sequences

Accept:

- [x] Met 2026-10-11 (targeted tests: pytest 510 (offline, orchestrator, learner, player, verifier, packs, meta), vitest 304 (all), test:ui offline spec). All shared fixtures pass in Python and TS
- [x] Met 2026-10-11 (targeted tests: pytest 510 (offline, orchestrator, learner, player, verifier, packs, meta), vitest 304 (all), test:ui offline spec). Offline session synced = server recompute, byte-for-byte on ladder and BKT state

### G10 — Guardian and teacher views (was M8, extended)

- [x] Met 2026-10-11 (targeted tests: views, reports, offline, migrations pass; full run from the final pass pending). Guardian: progress by chapter status and ladder, what was learned this week, language switch, export/delete
- [x] Met 2026-10-11 (targeted tests: views, reports, offline, migrations pass; full run from the final pass pending). *Email is the only channel built, and no scheduler runs the job: it is a command to run weekly.* Weekly report job (channels from profile); quiet hours from profile
- [x] Met 2026-10-11 (targeted tests: views, reports, offline, migrations pass; full run from the final pass pending). Teacher: heatmap by ladder level, stuck-now, wheel-spinning and repeated-misconception alerts, review queue — consented students only

Accept:

- [x] Met 2026-10-11 (targeted tests: views, reports, offline, migrations pass; full run from the final pass pending). Reports from real events; no rankings or comparisons
- [x] Met 2026-10-11 (targeted tests: views, reports, offline, migrations pass; full run from the final pass pending). Teacher cannot see a student without `teacher_share`
- [x] Met 2026-10-11 (targeted tests: views, reports, offline, migrations pass; full run from the final pass pending). Alerts resolve when the skill reaches level 4

### G11 — Hardening (was M9, extended)

- [x] Met 2026-10-11 (targeted tests: pytest 378 (hardening, ask, auth, migrations, views, reports, player) + 4 metrics). *Distress pause and flag cover Ask and explain-back; moderation of student words is the local word list.* PII stripping, moderation, distress script with pause and flag
- [x] Met 2026-10-11 (targeted tests: pytest 378 (hardening, ask, auth, migrations, views, reports, player) + 4 metrics). *In-process per-address limits (`config/limits.yaml`); a gateway is still needed in front of several API processes.* API rate limits; OTP/PIN limits kept
- [x] Met 2026-10-11 (targeted tests: pytest 378 (hardening, ask, auth, migrations, views, reports, player) + 4 metrics). Jurisdiction profile tests (strict default, retention, quiet hours in multiple IANA zones)
- [x] Met 2026-10-11 (targeted tests: pytest 378 (hardening, ask, auth, migrations, views, reports, player) + 4 metrics). Error handling, demo seed, operator README

Accept:

- [x] Met 2026-10-11 (targeted tests: pytest 378 (hardening, ask, auth, migrations, views, reports, player) + 4 metrics). PII/moderation/profile tests green; a new operator can run a pilot from the README *(docs/OPERATOR.md and `python -m app.operator check`; nobody other than the author has followed it yet)*

### G12 — Pilot readiness

- [ ] *Not engineering work: needs teachers and a curriculum lead.* Launch curriculum chapter approved and live (Track B)
- [ ] *Offline evals pass; live runs and reviewer sign-off are outstanding (docs/GO_NO_GO.md).* All eval gates met (Arch §26) incl. native-reviewer sign-off for the medium locale
- [x] Met 2026-10-11 (draft in docs/PILOT_PROTOCOL.md, awaiting sign-off; its primary outcome is a proposal). Pilot protocol written: metrics, duration, consent, optional research module comparison design, pre-registered primary outcome
- [x] Met 2026-10-11 (`python -m app.metrics pilot`, `GET /admin/metrics/pilot`; JSON only, no chart page). Dashboards for pilot metrics

Accept:

- [ ] *Checklist in docs/GO_NO_GO.md, unsigned.* Go/no-go review signed by curriculum lead, engineering, and legal

---

### UI-1 — Chat-first front door, role homes and design system

Branch `ui-1-chat-shell`. Docs: docs/UI_AUDIT.md, docs/UI_STANDARDS.md, docs/HOME_AND_ONBOARDING.md.

- [x] Step 0: audit and standards docs
- [x] Design system: tokens (light and dark), shadcn-style components, assistant-ui primitives, Brand, StatusChip, Choice, SuggestionCard, `/dev/ui`, CI weight check
- [x] Chat shell at `/` with a pure state machine and unit tests (14 machine, 12 finder, greeting and label tests)
- [x] Setup chips from the registry; "coming soon" cannot start; guest choices on the device only
- [x] Identity in chat: sign in, just try it, save my progress (ask a grown-up), parent, teacher, create account
- [x] Role homes fed by the existing APIs; Resume card
- [x] Workspace panel around the existing screens; deep links, refresh, back to chat; structured summaries
- [x] Responsive shell (four width bands)
- [x] `/dev` restyled and scenario logins land on the role home; preview teacher and parent logins
- [x] Tests: Met 2026-10-12 (targeted): UI specs 61 passed (12 ported, new four-width shell spec 38), vitest 350, tsc, ruff, mypy, region, locales, backend targeted tests; self-critique done. Full API suite (ordered, `-p no:randomly`, Postgres): **1297 passed**, 0 failed, 27m35s (2026-10-12). Random-seed passes not run
- [ ] Home page weight within the 150 KB budget: **not met** (about 280 KB, documented exception above)

---

### VJ — Engine video jobs (CBSE maths topic → MP4)

Student picks a CBSE maths topic; a subprocess worker runs the engine; student watches the narrated MP4 and sees verified Sources panel.

- [x] Step 1 — Docs: `YourTutor/docs/adr/0001-engine-video-jobs.md` and `YourTutor/docs/ENGINE_INTEGRATION.md` (consumer contract v0). Met 2026-10-24.
- [x] Step 2 — Migration `0026_vj_video_jobs` (`video_jobs` table, `VideoJobRow` model, round-trip test). Met 2026-10-24.
- [x] Step 3 — API: `POST /video-jobs` (202/200 idempotent), `GET /{id}`, `POST /{id}/cancel`, `POST /{id}/retry`; tutoring consent gate; rate-limit entry; 26 router tests (SQLite). Met 2026-10-24.
- [x] Step 4 — Worker (`python -m app.video_jobs.worker`): FOR UPDATE SKIP LOCKED, temp request file (no student data), `subprocess.Popen`, events.jsonl tail, timeout, SIGTERM cancel, crash recovery; tests with a fake engine command. Met 2026-10-24.
- [x] Step 5 — `GET /video-jobs/topics`, `GET /video-jobs/{id}/lesson.mp4`, `GET /video-jobs/{id}/sources.json` behind owner check; `_strip_paths` removes engine-internal path keys; 10 new router tests (36 total). Met 2026-10-24.
- [x] Step 6 — `apps/web/app/video-jobs/page.tsx`: topic picker grouped by chapter, job progress polling (3 s), video player (Blob URL on demand), Sources panel with two always-on mandatory caveats; API types + `authFetch` added to `lib/api.ts`. Met 2026-10-24.
- [x] Step 7 — `apps/web/e2e/video-jobs.spec.ts`: 5 specs (heading, auth-gate, empty-state, prefix filter, API cancel). Not tested (requires real engine): running→done transition, video playback, engine caveats in Sources. Met 2026-10-24.

Accept:
- [ ] A student with tutoring consent can pick a CBSE topic, poll for done, and play the MP4.
- [ ] Sources panel always shows both mandatory caveats (no person confirmed these page numbers; voice is AI-generated).
- [ ] `request_json` stored in the DB and sent to the engine never includes `student_id`.
- [ ] Worker survives a crashed engine process and marks the job `failed`.

### Brownie landing refinement — owner-approved

- [x] `/` serves the Brownie landing, `/brownie-chat` preserves the chat app, and `/brownie` redirects home.
- [x] Hero copy, audience rotation, header sign-in, chapter/demo order, and homepage navigation refined; Chapter Two now includes a localized scripted chat preview with fixed explanations and no live model/engine calls.
- [x] Full English, Hindi, and Nepali landing copy is wired through one catalog; Hindi and Nepali remain draft pending native-speaker review.
- [x] Verified 2026-11-01: landing Playwright 5/5 passed, including both scripted explanation paths and Hindi/Nepali responses; translation tests 3/3 and web type check passed. Desktop and mobile checks passed. Full UI suite started (145 tests): the previous 4 landing tests passed, then the run stopped after `flow.spec.ts` timed out in setup on `/dev/seed`; the full suite remains unverified.

### UI-6 — Personal Brownie v2 (chat-first, multilingual, growing tutor)

Planned 2026-11-21 from the "Design direction v2" decisions in §2. Phases run in order; each phase is a
milestone of its own and starts only when the owner names it. Every phase ends with the student-visible
checks in CLAUDE.md and a walk through the flow in a real browser as the test student.

**P0 — Check before changing (no learner-visible change)**
- [x] Met 2026-11-22: Contrast: white on `#0b6bd3` is 5.18:1 (the `tokens.css` comment said 6.6:1 and is corrected); every proposed light and dark candidate passes (docs/UI_CONTRAST.md, UI-6 P0 section). The stale contrast table in that file was regenerated from the live test output. Targeted tests: `tests/ui/tokens.test.ts` and `tests/ui/semantic.test.ts`, 521 passed. No token value changed.
- [ ] Fonts: owner chose Easy-read (Atkinson Hyperlegible Next) as the interface font on 2026-11-22. A specimen page of the four options in English, Hindi and Nepali exists as a private mock; three native readers per language check how Atkinson and the Devanagari companion pair, and flag broken conjuncts or Nepali letter forms.
- [x] Met 2026-11-22 (single-file sizes only): Weight: WOFF2 sizes measured (docs/UI_CONTRAST.md). Google Sans variable is 35 KB Latin plus 49 KB Devanagari against about 62 KB plus 49 KB today. Still open: a full-page weight measurement and the owner's call on the 0 KB lesson-screen font rule.
- [ ] Voice: listening test of Kokoro Hindi voices (RESEARCH_PLAN V4) and of Piper and Indic Parler-TTS Nepali; record scores.

**P1 — Tokens and components**
- [ ] Radius, border (decorative and control), shadow, focus-ring and motion tokens; type-scale tokens with per-script line heights.
- [ ] Pill primary and bordered secondary buttons, chips, toggles, composer, tutor and learner messages per §2 "Components".
- [ ] No glass, blur or gradient behind reading text anywhere (a test asserts it, as UI-4 does for lessons).
- [ ] Screens checked at 320, 360, 600, 840 and 1280 px, light and dark, and at 200% text.

**P2 — Language, tone and comfort**
- [ ] First-run language screen (native names, sample sentence); separate screen, lesson, voice, script and digit settings in the locale registry.
- [ ] Register string sets (respectful default, friendly option) for Hindi and Nepali; Hinglish as `hi-Latn`; Nepali fallback to English with a label.
- [ ] Comfort adds the font choice (Easy-read by default, Clean, Book), reading ruler and hand preference to the existing device-only settings.

**P3 — Chat-first home with checked cards**
- [ ] The personal chat is the home; quiz, step-entry practice, lesson scene, notebook retest and listen cards render inside it.
- [ ] Typed text routes on the device; "Ask Brownie" sends only on an explicit tap with a notice; no answer-only mode.
- [ ] Every card shows Checked or Not checked; hints end in a full answer. *Slice 1 (2026-11-22, branch feat/practice-loop-slice-1): the practice answer screen shows the stamp and a step-entry panel exists behind flags; cards in the chat and the hint ladder are not built. Not ticked.*

**P4 — Understands you first**
- [ ] First session: language, one goal question, two or three "show me" items, a first win, then the age question before anything is saved.
- [ ] "What Brownie knows about you": only what the learner said, code-checked results and current teaching moves; Edit, Forget and Forget everything.

**P5 — Voice**
- [ ] Server-made, cached Kokoro clips; listen button, speeds, sentence highlighting, auto-read off; maths spoken from words, not symbols.
- [ ] Hindi voice behind a review flag; Nepali captions only until a reviewed voice exists; no paid voice without approval.

**P6 — Engine clips in chat**
- [ ] Clip cards from engine video jobs (MP4 plus WebVTT captions), size and duration shown, tap to play.
- [ ] A table from named mistake to clip or scene, so the second miss of the same mistake can offer a short clip.
- [ ] Wrong step shown in amber in clips: an engine change, asked for through the engine session and an engine ADR (workspace rule 2).

**P7 — Teaching setup levels (free)**
- [ ] Changes to teaching moves only, each shown with a plain reason and Keep or Undo; counts only; flags off by default.
- [ ] A fixed-rule control comparison and a sycophancy check before any change is trusted.

**P8 — Audiences and study rooms**
- [ ] Age-neutral landing hero and goal chips; learner versus parent or teacher doors.
- [ ] Study rooms on top of group lessons: WhatsApp invite, one task at a time, tap-only messages for under-18s, report and mute, no ranking; only after the age gate.

---

## 9. Required tests (ongoing)


| Area                                                                         | From                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------ |
| Orchestrator policy incl. R30–R40 + transition drift                         | G2, every change                           |
| Diagnosis classification fixtures                                            | G2                                         |
| Mastery ladder + recompute                                                   | G1                                         |
| Verifier allowlist, leak (incl. step hints), malicious input, Unicode digits | G0                                         |
| Widget predicates (Python = TS)                                              | G3                                         |
| BKT one-update-per-item + FSRS                                               | ongoing                                    |
| LLM guardrails + eval suites                                                 | G4; CI on `llm/prompts/` or policy changes |
| Grounding evals                                                              | G7                                         |
| Consent scopes + profiles + teacher_share                                    | G6                                         |
| Research isolation (checkpoint never in practice; no mastery write)          | when module on                             |
| Shared fixture contracts                                                     | G1–G3 (Python), G9 (TS)                    |
| Playwright smoke                                                             | G5                                         |
| Content gate + live-chapter threshold                                        | ongoing                                    |
| No region literals in code                                                   | G0                                         |


---

## 10. Track B (non-code, parallel)

Owners: curriculum lead + field coordinator. Engineering only lands outputs as validated YAML (status draft until a teacher approves).

- **B1 Curriculum mapping:** choose the launch curriculum and book edition; map sections → skills; obtain textbook permission or commission authored notes.
- **B2 Content review:** teachers approve skills, items (with roles), misconceptions, lessons and scenes; native reviewers fill medium-locale strings.
- **B3 Field loop:** 30–50 families or one school class run a manual version of the pedagogy; log real wrong answers and stuck points; replace placeholder misconceptions, slip patterns and stuck-point copy.
- **B4 Legal:** jurisdiction profile review; consent copy; retention.
- [ ] **B5 S1 pilot check:** run the S1 vertical slice with the curriculum lead, one teacher and 2–3 students on a phone; log feedback as PLAN.md items before G2.
  - *2026-10-08: P6 started with this check still pending (gate waived by the product owner). Log the feedback as PLAN items when it happens; later prompts may need to adapt.*
- [ ] **B2 now:** teacher approval of `ITEM.LIN1.R.0001`, `0004`, `0007` and `0031` (reason-choice explain items the validator cannot machine-verify).

Track B does not block G0–G3. Start B1 and B3 now so G2 thresholds and misconceptions use real data.

---

## 11. Pilot metrics

- % mistakes followed by an intervention in the same response (target ≥ 90%)
- Diagnosis mix per skill (slip / misconception / gap) and intervention success rate per class
- Unhinted-correct rate; ladder progression (time to level 4); level 7 reach (retention)
- Wheel-spinning rate and resolution rate after probe
- Weekly active days; session completion; lesson completion
- Ask: answered / clarified / out-of-scope rates; content gaps per chapter
- Eval: leak rate (0), unsupported-claim rate, tone violations, fallback rate, cost per 100 turns
- Checkpoint change (research module only, measurement only)

---

## 12. Later (not this MVP)

- Recalibrate item difficulty and diagnosis thresholds from pilot data
- Notes/notebook photo explanations (through the Ask flow; images deleted after extraction)
- Learned policy and learned mastery behind existing interfaces
- Additional curricula, subjects and widget types via registries

### UI-2 — Refinement round (docs/UI_REFINEMENT_1.md)

- [x] Triage, reproduction, fixes and polish pass: Met 2026-10-12 (branch `ui-2-refine`, not merged, not pushed). Fixed R-01 and R-02 (no raw skill id), reworded two jargon strings. R-04 could not be reproduced and is guarded by a spec. R-03 (dark legacy screens) and R-06 (board display names) wait for a restyle and content. Tests: vitest 351, Playwright UI 71 (10 new), check:weight ok, region and locales clean. No backend change.
- Decisions: D-1 page weight of `/`, D-2 guest upgrade screen, D-3 teacher school code are listed in `docs/UI_REFINEMENT_1.md` and not implemented.

### UI-2b — Teen-friendly polish (branch ui-2-teen-polish)

- [x] Tokens, theme, comfort settings, typography, home, cards, feedback, copy, motion, speed, tests and usability kit: Met 2026-10-13 (not merged, not pushed). Tests: vitest 432 (431 plus one copy expectation updated), Playwright UI suite 127 passed (the 56 new teen specs: contrast, text spacing, theme and comfort, home, screenshots in light and dark at four widths, axe on every route, throttled 4G), `check:weight` ok (home 262.5 KB, limit lowered from 275 to 265), tsc, region and locale generation clean. No backend change. New dev dependency: `@axe-core/playwright` 4.13 and `axe-core` 4.13 (MPL-2.0, test tooling only).
- Deferred: the "Worth your time" card (no roadmap data exists, so it is hidden), human translations of the new strings, a measured contrast audit of every old teacher and parent table cell beyond what axe reports, usability sessions with real students (`docs/USABILITY_TEST_PLAN.md`).

### UI-4 — Plain paper (branch ui-4-plain-paper)

- [x] Graph paper removed from the lesson player, practice and widget areas; Board paper setting added; docs updated: Met 2026-10-13 (not merged, not pushed). The Excalidraw board part of the prompt is **not done**: there is no board, no prototype files and no `make_lesson_board.py` in the repo (BOARD-1 has not been built). Its requirements are recorded in docs/UI_STANDARDS.md for when it is.

## 13. Pending the December field visit

Direction, not decided scope. The owner will work with schoolchildren who are not strong in English but
understand Nepali, Adivasi languages and Hindi, in communities with limited connectivity, shared phones
and teachers who need support. Nothing below is scheduled; each row waits for what the visit shows, and
the first community, language and subject are chosen after it. Sizes: S is days, M is weeks, L is a
milestone of its own. "Today" was read from the repository on 2026-10-16.

| Area | Today | Gap | Size | Smallest first step |
| --- | --- | --- | --- | --- |
| Languages | English and Hindi are selectable (`config/locales.yaml`); Hindi UI strings are draft and hidden until a native speaker reviews them; Nepali and Assamese are `coming_soon`; `content/glossary/en-ne.yaml` and `en-as.yaml` hold placeholders; human-only locale review exists (`app/content/locale_review.py`) | Nepali strings and glossary; a script other than Latin and Devanagari (for example Ol Chiki) has no font, no budget and no loader | Nepali S to M, other scripts L | Fill the Nepali glossary through the existing locale review with a native reviewer |
| Reading-free child interface | Chat-style home, text questions with tap choices, a speaker button using the browser's speech engine (`ReadAloud.tsx`), primary-band defaults (large targets, two options, read aloud on) | Every instruction is text; no icon-only navigation, no recorded audio; the browser's speech engine may have no voice for Nepali or a tribal language | L | List the voices on the phones that will be used; record audio for the first-run and start path |
| Identity and consent | Guardian signs in by email code; guardian creates children; child signs in with family code and PIN; guests need no personal data; consent scopes in `config/jurisdictions/default_strict.yaml` | A guardian needs an email address; no phone-number sign-in, teacher-created accounts, class join code or QR, shared-device switching; no community language-data scope; consent text only in English and draft Hindi | S for the scope, M for teacher-created accounts and a class code, L for phone-number sign-in | Draft the community language-data scope and decide who consents (guardian or school) |
| Offline use | Offline pack and sync (`app/offline`, `/offline` page, IndexedDB queue) for items the browser can check; reduced effects on data-saver or low-memory devices | No web app manifest and no service worker found, so the app cannot be installed and the first load needs a network; no install from a file, Bluetooth or WhatsApp | L | Spike a manifest and a cached shell for `/offline`, measured against the font and weight budgets |
| Teacher-facilitated mode | Classes, `site_id`, teacher heatmap, stuck and alert views for students whose guardian chose `teacher_share`, a review queue | No one-phone-for-a-class mode; each child signs in separately | M | A roster screen on the teacher's phone that starts a child's session |
| Authoring and approval | Content status draft or approved with hashes; teacher review sheets; reviewer allowlist; `ALLOW_DRAFT_CONTENT` gate; locale review tied to the English text hash | Nothing imports an engine lesson (`docs/ENGINE_INTEGRATION.md`); glossary entries have no dialect variants, audio, provenance or licence | M for engine lessons, L for a terminology commons | Record the adopted engine contract version in an ADR; add reviewer and date to glossary entries |
| Operating model | `docs/OPERATOR.md` needs Docker, Python 3.12, Node 20, Postgres, Redis, mail, a domain and cron | A school or community operator may have none of these | L | Interview the December hosts before choosing between one hosted server and a school-LAN server |
| Pilot readiness | Pilot protocol and usability plan assume readers: guardian enrolment on a page, English think-aloud with 15 to 18 year olds | Oral-first children and guardians who read little English; no oral-probe record | S to M | Add an oral-probe protocol and a spoken-consent record to the pilot protocol, with a paper sheet |
| Data protection | One profile, `default_strict` (90-day guest retention, email reports, export and delete) | No Nepal or India variant; nothing for community language data; reports go by email only | S for draft profiles, M for legal review | Copy `default_strict` into draft Nepal and India profiles marked for legal review (Track B4) |

Not decided: the first community, language, grade and subject; whether the first release is hosted or
runs on a school machine; whether engine lessons or this app's own lessons come first.

## 14. Pending after the master-plan work (2026-11-03)

Written from the platform master plan (milestones M0 to M14, kept outside this repo). Built so far on
the tutor side: BKT-F as a shadow model (`learner/bktf.py`, replay and report), event-retry fixes, and
M4 (shadow traits, Loop B, `loop_b_*` tables, migration 0027, wired at session end behind
`LOOP_B_ENABLED`, off by default). M4 is merged (PR #18). Everything below is still open.

### Main pending items (2026-11-22)

Written from a code inventory of master (read-only) and the plan above. Order is the recommended order of work.

| # | Item | State | Next step |
|---|---|---|---|
| 1 | v0.9 Safe Base gate | Code merged (PR #30). Gate open: helplines are `verified: false` (production will not start until verified); keys not rotated and the old zip not deleted | Owner: verify the helplines and rotate keys. Cannot be done by code |
| 2 | v0.95 Clean Base (target 22 Nov) | In progress: one integration line, cleanup, docs, CI green, no behaviour change | Close open branches (about 60 worktrees exist) and keep the flaky doubt-log test from blocking CI |
| 3 | Checked practice loop | Mostly unbuilt. Exists: final-answer verifier (`verifier/check.py`), FSRS per-skill reviews (`learner/scheduler_fsrs.py`), misconception rules and diagnosis, teacher mistake list (minimum 5 students), weekly parent text report, `ItemLabels` Checked label for calculation-checked items. Missing: step-by-step entry and per-step checks, step marks and a marking scheme, a "Not checked" label, a notebook with 2, 6 and 15 day returns and new-form retests, a timed section with marks lost, a ranked weak-spot result (the probe engine in `learner/probe/` is not wired in) | Specify and build in slices, web and API, behind flags; first slice: honest Checked or Not checked label on every answer plus step-line entry for one chapter |
| 4 | Item bank for v1.0 | Class 10 maths has about 781 factory items (quadratics, AP, trigonometry, identities, heights and distances), Class 10 physics about 625; every item is `status: draft`, none approved. The "pair of linear equations" chapter now exists as a draft factory lane (2026-11-24, branch `feat/factory-linear-equations`): 19 item models, 228 base items plus a first few variant items, all tier A `calculation-checked`, `status: draft`, overlay not live; see the Decisions row | Decide the first pack. Recommended: quadratic equations first (items exist and the new flow is mocked on it); linear equations next (now authored, still needs a curriculum chapter entry, the remaining diagnostic, checkpoint and explain variants, and a reviewer). Start approval with a reviewer |
| 5 | Age gate and parental consent | Not built; group lessons and results are adult-only through `ADULT_LEARNERS_ASSUMED` | Blocks sign-in for under-18s, the memory card, study rooms and the growing tutor |
| 6 | Counsel | No lawyer named | DPDP behavioural-monitoring ruling (keep `LOOP_B_ENABLED`, `LEARNER_PROFILE_ENABLED` off), landing privacy wording, consent for sending typed questions to a model |
| 7 | Hindi and Nepali | Draft text, old landing copy, no reviewed voices | Owner has a Nepali reviewer; need a Hindi reviewer; run the font and voice tests (UI-6 P0) |
| 8 | Head-to-head test | Not run; needs live model calls | Owner approval and a cost estimate first |
| 9 | UI-6 | P0 contrast and file sizes done; fonts and voice tests wait on reviewers | Name P1 when ready |
| 10 | Test and setup debts | The flaky `test_logs_hold_a_hash_and_an_outcome_and_no_numbers` is fixed (the test now ignores the random hex digest in the log line; 46 doubt route tests passed three times in a row); three web tests failing on master; local `.env` lines that do not parse; no migration at start | See Known issues below |

### Waiting on a decision or a person

| Item | Waiting on |
| --- | --- |
| Seed content for the first pilot (M6) | The state board and first class (OPEN-1, OPEN-2), and written permission for any NCERT or board text (OPEN-19). Write original items until then. |
| Adult and independent sign-in (M13) | The age-gate and consent route. Under-18s are processed only through a school or after verified parental consent; "notify, then sign later" does not fit. |
| Adaptive tracking of under-18s | Counsel's ruling on whether it counts as behavioural monitoring (OPEN-16). Keep `LOOP_B_ENABLED` off until then. |
| Privacy line and pages on the landing page | Wording approved by the owner or counsel. |
| Bandit routing and experiments on children (M7) | OPEN-3 and the research-ethics path (OPEN-7). |
| Impact ledger (M12) | The reward unit and its legal status (OPEN-10, OPEN-11). |
| Enterprise training (M14) | Who may see individual learner data (OPEN-18) and the engine product terms (OPEN-17). |
| Hindi and Nepali landing copy | A human translator: neutral Robin wording, the new tagline, the three Robin scenes, and everything in `app/brownie/landing-extras.ts` (new hero text, story captions, the three sample chats, the learning map, the trust answers). English only today; Hindi and Nepali keep the older page. |
| Landing answers about privacy and children | Owner or counsel wording for the two answers marked "Wording to be confirmed" on the page (what is remembered, and whether it is safe for a child). Whether Brownie is free to try is also unconfirmed, so the page says only "no sign-up needed". |
| The three example videos | Scripts and the files (a student, a person at work, a company course) from EduVideoEngine; set `src`, `poster`, `captions` and `transcript` in `landing-extras.ts` (`videoDemos`) and each tab appears. Large files belong on object storage, not in git. |
| Learner-facing percentages | Decided: keep as labelled syllabus coverage. The rule is "no numeric mastery probability for learners". |
| UI-6 fonts | Native Hindi and Nepali readers to compare the font specimens (P0) before any font change. |
| UI-6 Hindi voice | A native listening test of the Kokoro Hindi voices before the Hindi listen button is switched on. |
| UI-6 Nepali voice | A native listening test of a free Nepali voice (Piper or Indic Parler-TTS); a paid voice only with the owner's approval. Captions only until then. |
| UI-6 chat to a model for under-18s | The consent scope and notice wording for sending a typed question to a model; counsel when available. |
| UI-6 memory card and study rooms | The age gate (see "Adult and independent sign-in"); until then both stay adult-only or tap-only. |
| UI-6 amber wrong step in engine clips | An engine-session ADR; this repo only asks through docs/ENGINE_INTEGRATION.md. |

### Buildable next

- Book-check tool is built (`apps/api/app/bookcheck/`); the owner pastes PDFs into the private folder and runs `run-all`, then reads the private report. A model judge (option B) is deliberately not built.
- Reviewer desk check tag (`feat/authored-tags`, PR 2) is built: cards, the queue filter and the admin summary tell a machine-checked item from one that needs a person. Model-drafted tier C items from the authoring pipeline always show "Needs a person to check".

- Authoring pipeline (`feat/authored-content`, PR 1) is built: `python -m app.authoring lint|compile|report` turns model-drafted chapter files (`content/authoring/drafts/`) into tier C, status draft items, skills and misconceptions under `content/cbse/<class>/<subject>/{items,skills,misconceptions}/authored/`. Deterministic lint, no model. Nothing it writes is machine-checked or human-reviewed; the numeric second-check hook is deliberately empty. Next: PR 2 adds the "Needs a person to check" tag to the reviewer desk.

- Mistake notebook slice 1 is built (`feat/mistake-notebook-slice-1`, API only, `MISTAKE_NOTEBOOK_ENABLED` off): a wrong first answer is kept as ids and times and comes back after 2, 6 and 15 days; see the Decisions row. Next: the web "Come back to these" list (no counts that reset, no loss wording), a server-side retest that sets the outcome from the verifier instead of trusting the client, a real sibling item mechanism so a new form is the same blueprint rather than only the same skill, retest prompts, and Hindi and Nepali copy (English only until reviewed).

- A1 of the Brownie upgrade is built (`feat/action-router`): a typed command ("practice", "subjects", "switch to Hindi", "new chat") is done at once, with no model call. `GET /actions/rules` (`app/actions/`) publishes a phrase table built from a closed registry in code (`registry.py`) and the trigger words in `config/actions.yaml`; the browser fetches it (no user text is sent, the same pattern as the topic finder's rules) and matches locally after the finder's own safety screen, so a typed command never leaves the device. A message matches only when it equals a phrase exactly after filler words are dropped, so real questions still go to the tutor. The Python and TypeScript matchers are held to the same cases in `packages/shared/fixtures/actions/`. Guest and signed-in student are separate tiers; `new_chat` asks Yes/No first; distress or unsafe text is never a command; the web (`lib/chat/actions.ts`) checks the directive again and ignores any verb or screen it does not know. Targeted tests: 15 API + 38 web passed, ruff, mypy, tsc and the region check clean. Walked in a real browser as a guest (13 checks): subjects opens its screen, new chat asks Yes/No first, switch to Hindi and back work, a question still goes to the lesson, and the only call was `GET /actions/rules` (no typed text sent). Not built: a model fallback for unclear commands (a later step, behind this router), Hindi trigger words (native review), and a real sign-in behind `sign_in_prompt` (it only shows its words until A4).
- Phase 2 of the total plan is built: a lesson can be shared as a link, and a teacher or manager can share one **checked** lesson to a group and see where the group is stuck.
  - Plain link: `/brownie-chat?topic=...` opens straight into a lesson on that question; no sign-up, only the question in the link, same safety checks as typing it. On a phone the share button uses the device's share sheet (so WhatsApp), elsewhere it copies the link.
  - Group lesson: the organiser (`/groups`, a teacher or admin) builds a lesson, reads it through with the right answers marked, and publishes it. The blocks are fixed so every participant meets the same questions and results can be counted. `/brownie-chat?group=CODE` opens it with no model call. A participant may choose to send how they did: only question, kind, right or not, how sure, and the idea named; no name, no account. The stored row has a keyed hash of the guest and the group (one answer each, not reversible, different per group) and the answers.
  - What the organiser sees: nothing until 5 people have sent results; a count under 3 is hidden ("fewer than 3"); a hidden count never comes with the "right" figure. These two numbers are tunable defaults, not decided values. Known limit: looking repeatedly while people join can narrow down who answered (differencing); a stronger rule (fixed reporting times) is not built.
  - **The under-18 question is stood in for, not solved.** Learners are assumed to be 18 or older for now through one setting, `ADULT_LEARNERS_ASSUMED` (unset = assumed in development, never in production). Switching it on in production is refused at start, and results are refused with `age_gate_required` whenever it is off. Before this reaches production the age gate (and counsel's ruling, OPEN-16) must replace it.

- Phase 1 of the total plan is built (the first minute and the lesson as a small loop): the interactive lesson now comes in two calls. `POST /explain/lesson/opening` returns a hook and a prediction in about 5 seconds (it skips the model's hidden thinking, measured 4.9 s against 9.8 s), and `POST /explain/lesson` with the opening sent back returns the rest while the student starts. Inside the lesson there is an optional "Sure / Not sure" tap, a wrong choice names the idea behind it, and an end card shows what was got, what is shaky and what was sure but wrong, with a second go at the sure-but-wrong ones. The record is on the device only, with a Clear button. Since then: lessons are cached per topic for a day; a right guess marked not sure no longer offers the skip; and a signed-in learner with tutoring consent can press "Keep this in my account" on the end card (`lesson_records`, migration 0029, `/students/me/lesson-records`: save, list, clear; a guest is refused and keeps the card on the device). Still to do for Phase 1: a guest who signs in does not yet get the card carried across automatically (the web has no guest-upgrade screen, and `POST /guest/{id}/upgrade` needs a signed-in guardian), a "one question tomorrow" opt-in (needs the channel decision), and showing the kept card on the home screen. The kept card is open to any signed-in learner with tutoring consent, which assumes adult learners until the under-18 gate exists.

- Phase 0 of the total plan (signals and feedback) is built: a real per-question answer timer replaces the old constants in the session page; an optional "sure / not sure" tap is stored on the answer; a matched misconception writes `misconception_hits`; the hint screen says in plain words why an answer may have gone wrong, with a "that's not why" button (stored as `diagnosis_correction`); the explain-back grade is shown. Still to do: let the live policy read confidence (a `confident_error` diagnosis class, retest later), Hindi and Nepali copy for the new strings, and the confidence tap for the AI-lesson blocks (Phase 1).

- Conversation layer v1 (`feat/conversation-layer`): Brownie sounds like one patient teacher around a model reply, with no new model call. (C1) `app/conversation/voice.py` + `config/conversation.yaml`: the register comes from the learner's grade band (tone and word limit from `config/grade_bands.yaml`), a reply is cut to the band's word limit at a sentence end, and a failed answer becomes an honest authored line with next choices. The authored lines are tested against the constitution (no shaming words, at most one question, primary lines within the primary word limit). (C2) `/explain/chat` uses prompt `tutor.v2.md` (v1 stays in place): acknowledge first, one idea, at most one question, honest about being an AI, the band's tone and word limit; when no reply can be given the response keeps `kind` and `reason` and adds `fallback {reason, text, offers}`; the follow-up box shows it as Brownie's turn with choices (ask again, practise) and the old warning remains if the call itself fails. (C3) Home: a returning student or guest gets one spoken line and one button from what the home already knows (an open session, then reviews due, then the topic they were on; guests never get a review line; no streaks or loss language). (C4) The newest follow-up reply appears word by word (reduced motion gets it whole; a screen reader gets it once). One deliberate difference from the product plan: the plan ends every turn with encouragement, but TUTOR_CONSTITUTION rules 14 and 16 allow it only on triggers (never after easy items or on consecutive items), so the constitution is followed. Tested with fakes only (no live model call): 42 API tests (SQLite) and 23 web tests added; the Postgres run, a live-model quality check and a browser walk-through are still to do. Not built: real server streaming, Hindi lines (native review), and "last time you slipped on X" memory (new data and a privacy check).
- Run Loop B for sessions that end through the offline sync (`app/offline/sync.py`); only the online path calls it.
- Graph versioning and migration maps (M5): confirm whether a graph version field exists first.
- Teacher dashboard privacy protections (M8): small-group suppression and differencing checks.
- Per-learner keys and crypto-shredding, retention and audit (M10).
- Evaluation harness and pilot readiness (M11).
- Fit the BKT-F parameters and the trait priors once pilot logs with timestamps exist; the seeded preview data has no long gaps and says nothing about forgetting.
- Representation fluency and load tolerance traits need items to carry representation and load metadata (M5).
- Landing and copy (`feat/landing-trust-copy`): the promise is said once (the second opening section is gone), a plain "how Brownie finds out" section and a "what is coming" section (with an apology for the language gap) are added, the "wording to be confirmed" tags are removed, and "shaky/solid" became "needs another look/got it". English only; the Hindi and Nepali landing pages still need a translator. Lesson steps can carry a real-life picture: a level balance, a cut whole, equal groups, a number line. The model fills in whole numbers and short names only (`clean_picture`, lesson prompt v4); the page draws them from numbers (`StepPicture.tsx`). Not done: pictures for the slider and graph widgets, more picture kinds (area, a path, a clock), and reusing the engine's story frames as slides, which needs the engine's shapes drawn on the web or exported as images (an engine-session decision).
- Hardening batch (`feat/hardening-batch`): (1) the content validator warns for every multiple-choice item with a wrong option that names no misconception, and refuses a live chapter that has any; (2) the API checks the database version at start-up: production refuses to start when it is behind, elsewhere it logs loudly, and `AUTO_MIGRATE=true` upgrades first; (3) spending limits, all off by default: `LLM_DAILY_CAP` (model-backed requests per UTC day, whole API, in this process), `VIDEO_QUEUE_MAX`, `VIDEO_JOBS_PER_DAY` and `VIDEO_JOBS_PER_DAY_GUEST`, answered with a plain busy; (4) the video worker can sleep until the API touches `VIDEO_WAKE_FILE` instead of polling, with a safety poll every `VIDEO_WORKER_IDLE_POLL_SECONDS` (set above 300 so a free Neon database can sleep; both must run on one machine; unset, nothing changes), and the engine uses `pool_pre_ping`. Not done: per-address daily caps (the guest limit is per learner and guest start is limited per address), a pilot-grade fix of the Neon hours on a setup where the API and worker are on different machines, and wiring any of these into `docs/OPERATOR.md` or the deploy env templates (those live on `feat/oracle-deploy`).
- Pilot data (`feat/pilot-export`): `python -m app.pilot export --out DIR` writes `attempts.csv` (every judged answer with role, hints, confidence, time, diagnosis and the days since that skill was last practised), `retests.csv` (reviews of a skill left 7 or 21+ days, first go, unhinted) and `summary.json` (retest accuracy against a normal day). Only learners who agreed to `research_pseudonymised` are included, each as a keyed pseudonym (`PILOT_EXPORT_SALT`, at least 16 characters, kept out of the repo; the export refuses to run without it). It reads the existing event log and records nothing new, so it needs no migration. Not done: a retest *prompt* (today a retest happens only when the spaced-review warm-up falls due), logging the learner state at serve time (p_known, ladder level, tier), and Brain B (guest lesson) evidence, which stays on the device.
- Confidence rule (`CONFIDENCE_RULES`, off by default): a right first answer the learner called a guess ("unsure") is treated as fragile: it does not count as unhinted-correct evidence, and it neither extends nor breaks the level-4 streak nor counts as a retention review (so it can neither earn nor lose level 7). Python (`ladder.py`, `policy.py`, `runtime.py`, offline `sync.py`, log rebuild) and the TypeScript mirror (`ladder.ts`, `policy.ts`, `pack.ts`, `player.ts`) agree through shared fixtures 20 to 22; the offline pack carries the flag. Not done: a sure-but-wrong answer does not yet bring a review forward or choose a video, and calibration is not tracked. Turn it on only after the pilot shows children's "unsure" tracks how often they are wrong. Known failures that also fail on a clean master: four registry/section tests and `test_success_marks_done` (sqlite and Windows environment), and `test_review_due_flow` on sqlite.
- Explain page, next steps: check the numbers in a lesson before dropping the "AI draft" label; Hindi lesson blocks need a human review; let the answers to the opening prediction choose the next blocks (today a confident right guess offers a skip to the check question, and a guess marked not sure does not), so the landing-page line "finds out what you know first" is fully true.
- Explainer video teaching rhythm (separate plan, separate session): questions and pauses in the narration, no skipped steps in a mechanism, pictures painted while they are spoken, a stick figure. It changes the story prompts here and needs EduVideoEngine edits, which must be done in an engine session with an ADR (workspace rule 2).

### Known issues

| Issue | Detail | Next step |
| --- | --- | --- |
| Two web tests fail only under load | `tests/consent-scopes.test.tsx` (the guardian wording and the off-by-default switch) failed twice in a full local run on a loaded 8 GB machine (`Unable to find an element by: [data-testid="scope-math_check"]`) and passed alone (9 of 9); CI passes. A short wait for the element is the likely cause. | Use a longer `findBy` wait or wait for the consent fetch; confirm in CI first. |
| The full API suite is too slow to run locally | About 4,000 tests; on the owner's machine a full run reached 9% in 30 minutes. CI runs it in about 20 minutes. | Run targeted tests locally (the folder you changed) and the full suite in CI. |
| `test_review_due_flow` on sqlite | Fixed already: `review_overdue` (`app/learner/status.py`) normalises both datetimes to aware before comparing, and the two tests in the file pass on SQLite (checked 2026-11-23). | None. |
| `test_scripted_students_on_seed` failed once | A randomised test in `tests/orchestrator/test_simulations.py` failed once in a long run, with no reason captured; run alone it passed. Unexplained. | Re-run in CI; keep the failure output if it recurs. |
| Hindi and Nepali are masculine and out of date | The neutral Robin wording and the new tagline are English only; the Hindi and Nepali drafts still use gendered verbs and the old tagline. | Human translation. |
| Local `.env` does not parse | Lines 19 to 33 of `apps/api/.env` were not `KEY=value` pairs (one is a pasted instruction; the R2 and `DATABASE_URL` entries use another format). Docker Compose refused the whole file, so on 2026-11-03 those lines were commented out (`# (not KEY=value, ...)`). The app was already ignoring them, so the R2 and `DATABASE_URL` values on them still have no effect. On one run reading the file also failed with "Bad file descriptor". | Rewrite those entries as `KEY=value` by hand; their values were never read or printed. |
| Tests can read real keys from `.env` | Fixed (`fix/test-hygiene`): an autouse step in `tests/conftest.py` blanks every provider key setting for every test, and `tests/test_no_real_keys.py` fails if the app defines an `*api_key` setting that the list misses. | A test that needs a key sets a fake one. |
| Lesson text is unchecked AI output | The interactive lesson and its follow-up answers are not verified; worked numbers and formulas (for example a tunnelling formula with an approximate constant) are illustrations. The page says so. | Verify numbers against a reference before removing the label. |
| Lesson generation is slow and costs a model call | About 30 s on Claude Haiku (its hidden thinking uses 2,700 to 2,900 tokens of the budget), plus the story call, each time a question is asked. The lesson budget is 8,000 tokens (Groq, which needed 4,000, was removed on 2026-11-11). | Lessons are now cached in memory for 24 hours per topic, language, scope and model (`app/explain/lesson_cache.py`), so the second asker waits no time; the first asker still waits. Shared across students, lost on restart, per API process. Next: a smaller thinking budget, or pre-building popular topics. |
| Lesson blocks have no Hindi review | New lesson copy is English only (Hindi falls back to English), and the model writes Hindi lesson text unreviewed. | Native-speaker review before showing Hindi lessons. |
| Hindi and Nepali still show the old mastery chart and drop-zone | Only English got the evidence-based learning map and the example-video section; the older translated page still shows percentages as "topic mastery" (against the rule of no numeric mastery for learners) and the local video picker. | Update both once a translator provides the new copy. |
| The landing sample chat is scripted | The "guess first" chat, its notes card and the three situations are fixed scripts, labelled as such; nothing is sent or saved. They illustrate the diagnosis the signed-in tutor does, they do not run it. | Replace with a short live example only after the consent and cost questions are settled. |
| Lesson blocks are a model's output | The idea labels on wrong options come from the model and are not reviewed; a mislabel would name the wrong idea to a learner. They are device-only and shown as "the idea behind that". | Review labels for the first real subject; prefer human-written misconception tables (Phase 4). |
| The app does not migrate the database when it starts | A fresh `docker compose up --build` leaves the database at whatever version it was. The running dev database was still at migration 0026 when 0027 (Loop B) and 0028 (group lessons) were added, so a request to a new table failed with a 500 until `alembic upgrade head` was run by hand (`docs/OPERATOR.md` step 1). | Run the migration as part of start-up or deploy, or at least fail fast and say so when the database is behind. |
| The organiser page is English only and has had no real teacher sign-in | `/groups` is staff-facing text in English. Its flow is covered by tests and the participant side was walked in a real browser with a real lesson, but the organiser page was not exercised with a real teacher login. | Walk it with a staff login; translate when a translator is available. |
| Tests can wipe a database | Fixed (`fix/test-hygiene`): `tests/db_guard.py` refuses a Postgres database whose name has no `_test`, unless the run is in CI or `ALLOW_TEST_DATABASE_WIPE=<name>` names it; used by the engine fixture and the migration roundtrip. | None. |
| Conversation layer not checked with a real model | The new tutor prompt (`tutor.v2.md`), the word-limit trim and the fallback were tested with a fake provider only; reply quality and tone from a real model are unverified, and real server streaming is not built. | Run a handful of real follow-up questions per grade band with a free provider and read the replies; then decide on streaming. |
| Three web unit tests failed on master | Not failing now: `lessonView`, `landing-extras` and `landing-translations` pass (33 tests, checked 2026-11-23); the copy and the tests were brought back in line by later work. | None. |
| Typed commands are English only | `config/actions.yaml` has only an English block, so a Hindi-interface student's typed commands use the English words. | A native reviewer adds a Hindi block; never machine-translate it. |
