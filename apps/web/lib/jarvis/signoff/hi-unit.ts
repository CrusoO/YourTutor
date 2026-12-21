import { RULE_COPY } from "../../doubt/copy.en";
import { detectMath } from "../../doubt/detect";
import { solve } from "../../doubt/solve";
import type { RuleId } from "../../doubt/types";
import { copyTables } from "../copy";
import { EQ_GAPS, LEVEL_QUESTIONS } from "../probe/level-eq";
import { FIXED_KEYS, SAMPLE_EQUATIONS, type UnitLine } from "./unit";

/**
 * A DRAFT Hindi version of the linear-equations unit, for a native Hindi reader to review. It is NOT wired into the app: nothing here is
 * shown to a learner, `copy()` never reads it, and it carries no sign-off. It was written by an AI model, so it is unreviewed by design
 * (a draft is never marked approved, and nothing is ever machine-translated into the app). It exists so a reviewer has something concrete
 * to correct; the app switches to Hindi only after a person has approved these lines and a locale switch has been built and walked.
 * Register: Hindi in Devanagari with "aap", plain words, the letter x and the numbers kept as they are, no gendered "I" for the learner.
 */
export const HI_STATUS = "draft" as const;
export const HI_UNIT_ID = "linear-equations.hi";

export interface HiSource {
  id: string;
  group: string;
  en: string;
}

const RULES_FOR_LINEAR: RuleId[] = ["write_equation", "expand_bracket", "collect_like_terms", "add_both_sides", "subtract_both_sides", "multiply_both_sides", "divide_both_sides", "substitute_check", "state_result"];
const COPY_KEYS = [
  "equation.title.linear_equation",
  "equation.attempt.linear_equation",
  "equation.hint.nudge.linear_equation",
  "equation.beat.answer",
  "equation.recap",
  ...FIXED_KEYS,
];

const G_SLIPS = "A. The five common slips";
const G_LEVEL = "B. The where-do-I-start check";
const G_STEPS = "C. The steps Brownie says while it solves";
const G_AROUND = "D. The lines around a lesson";

/** The rules a linear-equation lesson can say, as English templates with {placeholders} where the numbers go. */
function ruleTemplate(rule: RuleId): string {
  return RULE_COPY[rule]({ amount: "{amount}", factor: "{factor}", values: "{values}", unknown: "{unknown}", value: "{value}", root: "{root}", a: "{a}", b: "{b}", op: "{op}", result: "{result}" });
}

/** Every English source line the Hindi draft must cover, in sheet order. */
export function hiSources(): HiSource[] {
  const table = copyTables();
  const out: HiSource[] = [];
  for (const g of Object.values(EQ_GAPS)) {
    out.push({ id: `gap.${g.id}.name`, group: G_SLIPS, en: g.name });
    out.push({ id: `gap.${g.id}.fix`, group: G_SLIPS, en: g.fix });
  }
  for (const q of LEVEL_QUESTIONS) {
    for (const item of [q, q.twin]) {
      out.push({ id: `q.${item.id}.ask`, group: G_LEVEL, en: item.ask });
      out.push({ id: `q.${item.id}.right`, group: G_LEVEL, en: item.right });
    }
  }
  for (const rule of RULES_FOR_LINEAR) out.push({ id: `rule.${rule}`, group: G_STEPS, en: ruleTemplate(rule) });
  for (const key of COPY_KEYS) {
    const en = table[key];
    if (en === undefined) throw new Error(`the copy key ${key} is missing`);
    const group = key.startsWith("equation.") && !FIXED_KEYS.includes(key) ? G_STEPS : G_AROUND;
    if (!out.some((s) => s.id === `copy.${key}`)) out.push({ id: `copy.${key}`, group, en });
  }
  return out;
}

/** The rules the sample equations of the English sheet actually use (the draft must cover each). */
export function rulesUsedBySamples(): Set<string> {
  const rules = new Set<string>();
  for (const s of SAMPLE_EQUATIONS) {
    const d = detectMath(s);
    if (d.kind !== "candidate") continue;
    const sol = solve(d.candidate);
    if (sol.status === "solved") for (const step of sol.steps) rules.add(step.rule);
  }
  return rules;
}

const letterOf = (eq: string): string => eq.match(/[a-z]/i)?.[0] ?? "x";

const RIGHTS: Record<string, string> = {
  eq1: "हाँ। 7 जोड़ने को पलटने के लिए 7 घटाइए: 15 - 7 = 8।",
  eq1t: "हाँ। दोनों तरफ़ से 9 घटाइए: 21 - 9 = 12।",
  eq2: "हाँ। 6 घटाने पर 2x = 14 मिलता है, फिर 2 से भाग देने पर x = 7।",
  eq2t: "हाँ। दोनों तरफ़ 2 जोड़ने पर 4x = 20 मिलता है, फिर 4 से भाग देने पर x = 5।",
  eq3: "हाँ। दोनों तरफ़ से 2x घटाने पर 3x - 3 = 9 मिलता है, फिर दोनों तरफ़ 3 जोड़ने पर 3x = 12, इसलिए x = 4।",
  eq3t: "हाँ। दोनों तरफ़ से 2x घटाने पर 4x + 2 = 22 मिलता है, फिर 4x = 20, इसलिए x = 5।",
  eq4: "हाँ। 2 दोनों पदों को गुणा करता है: 6x - 2 = 4x + 10, फिर 2x = 12, इसलिए x = 6।",
  eq4t: "हाँ। 4 दोनों पदों को गुणा करता है: 4x - 8 = 2x + 6, फिर 2x = 14, इसलिए x = 7।",
};

/** The Hindi draft, by source id. */
export const HI_DRAFT: Record<string, string> = {
  "gap.eq-wrong-inverse.name": "एक चरण को पलटना",
  "gap.eq-wrong-inverse.fix": "जोड़ने को पलटने के लिए घटाइए। घटाने को पलटने के लिए जोड़िए। गुणा को पलटने के लिए भाग दीजिए। x के साथ जो भी किया गया है, दोनों तरफ़ उसका उल्टा कीजिए।",
  "gap.eq-stops-early.name": "आख़िरी चरण पूरा करना",
  "gap.eq-stops-early.fix": "जोड़ या घटाव पलटने के बाद भी x अक्सर किसी गुणा में फँसा रहता है। एक चरण और: दोनों तरफ़ को x के आगे वाली संख्या से भाग दीजिए।",
  "gap.eq-picks-number.name": "x को पढ़ लेना, निकालना नहीं",
  "gap.eq-picks-number.fix": "x उन संख्याओं में से नहीं है जो आपको दिख रही हैं। x वह संख्या है जो दोनों तरफ़ को बराबर बना दे, इसलिए हम चरण-दर-चरण पलटकर उसे निकालते हैं।",
  "gap.eq-sign-not-flipped.name": "दोनों तरफ़ एक पद को पलटना",
  "gap.eq-sign-not-flipped.fix": "किसी पद को एक तरफ़ से हटाने के लिए दोनों तरफ़ उसका उल्टा कीजिए। अगर पद जुड़ा है, तो उसे दोनों तरफ़ से घटाइए। अगर घटा है, तो दोनों तरफ़ जोड़िए। यह दोनों तरफ़ कीजिए, ताकि समीकरण संतुलित रहे।",
  "gap.eq-bracket-partial.name": "कोष्ठक के अंदर हर पद को गुणा करना",
  "gap.eq-bracket-partial.fix": "कोष्ठक के बाहर की संख्या अंदर के हर पद को गुणा करती है, सिर्फ़ पहले पद को नहीं। 2(3x - 1) का मान 6x - 2 है, 6x - 1 नहीं।",

  "rule.write_equation": "समीकरण से शुरू कीजिए, जैसा आपने लिखा था।",
  "rule.expand_bracket": "कोष्ठक खोलिए ताकि हर पद अलग दिखे, फिर हर तरफ़ को सरल कीजिए।",
  "rule.collect_like_terms": "समान पदों को जोड़कर हर तरफ़ को सरल कीजिए।",
  "rule.add_both_sides": "दोनों तरफ़ {amount} जोड़िए। जोड़ना घटाव को पलट देता है और समीकरण संतुलित रहता है।",
  "rule.subtract_both_sides": "दोनों तरफ़ से {amount} घटाइए। घटाना जोड़ को पलट देता है और समीकरण संतुलित रहता है।",
  "rule.multiply_both_sides": "दोनों तरफ़ को {factor} से गुणा कीजिए। गुणा भाग को पलट देता है और समीकरण संतुलित रहता है।",
  "rule.divide_both_sides": "दोनों तरफ़ को {factor} से भाग दीजिए। भाग गुणा को पलट देता है और अज्ञात अकेला रह जाता है।",
  "rule.substitute_check": "जाँच: {values} को मूल समीकरण में वापस रखिए। दोनों तरफ़ एक ही संख्या आती है।",
  "rule.state_result": "तो हमें परिणाम मिल गया।",

  "copy.equation.title.linear_equation": "समीकरण हल करना",
  "copy.equation.attempt.linear_equation": "यह रहा समीकरण: {text}। {unknown} का कौन-सा मान इसे सही बनाता है? अपना उत्तर लिखिए।",
  "copy.equation.hint.nudge.linear_equation": "देखिए कि अक्षर के साथ क्या किया गया है। उसे पलटिए, सबसे आख़िर में जो किया गया था उससे शुरू करके।",
  "copy.equation.beat.answer": "तो उत्तर है {text}।",
  "copy.equation.recap": "वापस रखकर जाँचा: {text}।",
  "copy.equation.hint.first": "यह पहला कदम आज़माइए: {text} आगे बढ़ने पर आपको क्या मिलता है?",
  "copy.equation.hint.near": "आप {text} के पास होंगे। एक कदम और, और उत्तर मिल जाएगा।",
  "copy.ui.stuck.button": "मुझे अब भी मुश्किल हो रही है",
  "copy.ui.stuck.show": "हल किया हुआ उत्तर दिखाइए",
  "copy.session.attempt.ladder_end": "काफ़ी मदद लगी, और यह बिल्कुल ठीक है। चलिए इसे साथ मिलकर हल करते हैं, फिर आप नई संख्याओं वाला एक सवाल करेंगे।",
  "copy.session.simpler.attempt": "चलिए धीरे-धीरे चलते हैं। पहले बताइए कि क्या दिया है, फिर क्या पूछा है, फिर सिर्फ़ संख्या लिखकर देखिए।",
  "copy.ui.sure.label": "आपको कितना भरोसा है? (ज़रूरी नहीं)",
  "copy.ui.sure.guess": "बस अंदाज़ा",
  "copy.ui.sure.fair": "काफ़ी हद तक पक्का",
  "copy.ui.sure.very": "बिल्कुल पक्का",
  "copy.ui.sure.wrong_very": "आपको बहुत भरोसा था, और यहाँ चूक हो गई। यह जानना अच्छा है: जब कुछ बिल्कुल पक्का लगे, तब उसे एक बार और जाँच लेना अच्छा रहता है। देखते हैं गड़बड़ कहाँ हुई।",
  "copy.ui.sure.right_guess": "आपने कहा था कि बस अंदाज़ा लगाया था, और वह सही निकला। आप जितना सोचते हैं, उससे ज़्यादा जानते हैं।",
  "copy.session.done": "बहुत बढ़िया। जब चाहें, दूसरा सवाल लिखिए।",
  "copy.session.done.check": "अच्छी कोशिश। उत्तर देख लेना और उसे सचमुच समझ लेना एक बात नहीं है, इसलिए जाँचते हैं कि बात बैठी या नहीं: ऐसा ही एक और सवाल, नई संख्याओं के साथ।",
  "copy.ui.check.go": "जाँचिए कि मुझे आ गया",
  "copy.ui.check.intro": "नई संख्याएँ, वही बात। दिखाइए कि बात बैठ गई है।",
  "copy.ui.check.passed": "वाह! नई संख्याओं के साथ भी आपने कर दिखाया। इसी से पता चलता है कि बात बैठ गई है।",
  "copy.ui.check.again": "अभी नहीं, और कोई बात नहीं। हमने इसे एक बार फिर देखा। चलिए एक बार और कोशिश करते हैं।",
  "copy.ui.check.revisit": "हमने इसे कई बार आज़माया और यह अब भी मुश्किल है। कोई बात नहीं। थोड़ा आराम कीजिए और इस बात के बारे में मुझसे बाद में फिर पूछिए।",
  "copy.ui.level.intro": "आइए देखें कि समीकरण हल करना कहाँ से शुरू करें। कुछ छोटे सवाल हैं, जो ठीक लगे उसे दबाइए। इसमें कोई नंबर नहीं मिलते, और ग़लत जवाब मेरी सबसे ज़्यादा मदद करते हैं।",
  "copy.ui.level.wrong": "बिल्कुल सही नहीं, और यह बहुत आम चूक है। {fix}",
  "copy.ui.level.start.1": "अच्छा, अब पता चल गया कि कहाँ से शुरू करना है। हम एक-एक चरण पलटने से शुरू करेंगे। बाक़ी सब इसी पर टिका है, और यह जल्दी हो जाता है।",
  "copy.ui.level.start.2": "आप एक चरण अच्छी तरह पलट लेते हैं। इसी पर आगे बढ़ें, ऐसे समीकरणों से जिनमें दो चरण लगते हैं।",
  "copy.ui.level.start.3": "दो चरण वाले समीकरण पक्के हैं। अब मुश्किल हिस्सा आता है: दोनों तरफ़ अक्षर।",
  "copy.ui.level.start.4": "दोनों तरफ़ अक्षर ठीक हैं। अगला: कोष्ठक।",
  "copy.ui.level.start.5": "आपने सब कुछ संभाल लिया। चलिए सीधे एक कठिन सवाल पर चलें।",
};
for (const q of LEVEL_QUESTIONS) {
  for (const item of [q, q.twin]) {
    HI_DRAFT[`q.${item.id}.ask`] = `${item.eq}। ${letterOf(item.eq)} का मान क्या है?`;
    HI_DRAFT[`q.${item.id}.right`] = RIGHTS[item.id];
  }
}

/** The draft as unit lines, so it gets a stamp of its own. The English source is inside the text: change it and the review lapses. */
export function hiUnitLines(): UnitLine[] {
  return hiSources().map((s) => ({ group: s.group, label: s.id, text: `${s.en}\u0001${HI_DRAFT[s.id] ?? ""}`, review: !/^(q\..*\.ask)$/.test(s.id) }));
}

export const placeholdersOf = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
