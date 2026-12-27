# ADR 0007: Build the answer line from code templates

**Status:** Proposed, 2026-12-27. Not decided and not built. The owner decides (see "Decisions for the owner").
**Scope:** the answer lane, `POST /explain/answer` (ADR 0006). Only how the answer line and the steps are written.
**Related:** ADR 0006 (open answers, its limits), ADR 0004 (content factory kernel, the calculator), `PLAN.md` section 5.
**Audience:** the owner, to decide whether to change how the answer lane writes numbers.

## The problem in one paragraph

Today the model writes the whole answer sentence and puts a slot (`{v1}`) inside it. Code then checks the words around the slot. Four review rounds found that this check is a list of bad words, and each round finds new ones ("minus: {v1}", "{v1} and a half", "दोगुनी {v1}"). A list of bad words can never be complete, because the model can write any sentence in any language. Every fix also drops some good sentences, so the lane gets less useful while it gets only a little safer.

## The idea

Let the model choose and code write. The model does not write the sentence around a number. It picks a template and fills small, checked fields. Code writes the sentence, and code puts the number in.

**Answer line.** The model returns:
- `template`: one id from a fixed list, for example `value_is`, `values_are`, `equation_solution`, `percent_of`, `probability`, `ratio`.
- `subject`: a short label, 1 to 4 words, taken from the words of the question itself (code checks that each word appears in the question). No digits and no new words, so it cannot say "minus", "half" or "lakh" unless the question did.
- `slots`: the slot ids to show, in order.

Code renders it, for example "The current is 2 A." The sign, unit, digits and number format come from the calculator, never from the model. Language templates live in config and content, with Hindi and Nepali wording marked draft until a reviewer approves it.

**Steps.** Each step becomes `what` (again from the question's words), the `calc`, and the slot. Code shows "what: 12 V ÷ 6 ohm = 2 A", reading the formula back from the calc as it already does. The model no longer writes a number inside step text.

**Free text that stays.** The nudge, the check question, the follow-ups and one optional `why` sentence stay as model words. They get one strict rule: no digit, no number word, no sign or scale word anywhere. The only numbers allowed are the ones the learner typed. That rule is much simpler than "a slot may sit here but not there", so it is far harder to get round. A sentence that breaks it is dropped.

## What this removes

- Wrong sign and wrong scale around a number (round 3 finding 1, round 4 finding 4). The model has no place to put them.
- Held-back values leaking in fractions, words or Hindi (round 3 finding 4, round 4 finding 5). When the second solve disagrees, code drops the answer line and steps. What is left is free text with no numbers at all.
- The sentence-dropping that makes good answers a dead end (round 4 finding 2). The sentence is no longer checked for slot wording, because code wrote it.
- Most of the number-word and Unicode-digit chasing for the answer lane.

## What this does not fix

- A wrong formula or a wrong choice of count (documented limit 1).
- Two runs of one model sharing a misconception (the second solve's limit).
- Symbolic answers such as "x^7". The calculator handles numbers only, so these stay a set-up-only answer. A later template could show a symbolic result built by code from the calculation tree.

## Cost and effort

- The AnswerSpec changes (answer/v3), the prompt, the dev fake model, the checker and its tests change. The web app reads the same fields, so it should need no change.
- A fresh run of the 300-question set costs about $0.17, which fits in the $0.40 left of the approved $1.
- About one working week for a developer agent plus reviews. I would remove the old slot-wording rules afterwards, so the code gets smaller.

## Risks

- The answer line becomes plainer. We lose some natural wording ("The shirt now costs ..."). Mitigation: a few more templates, chosen by what the 300-question set needs.
- Question types with no good template give a set-up only. Measure this on the 300-question set. Stop and rethink if answered questions fall by more than about 5 points from today's 71%.
- Hindi and Nepali template wording needs a human reviewer before it is shown.

## Decisions for the owner

1. Go or no-go on building it (recommended: go, behind a flag, measured on the 300-question set before anything else).
2. Steps built by code (recommended), or keep the model's step words with the strict no-number rule.
3. Keep one optional `why` sentence of model words (recommended, with the strict no-number rule).
4. Who reviews the Hindi and Nepali template wording.
