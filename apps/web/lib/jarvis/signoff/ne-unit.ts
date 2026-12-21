import { LEVEL_QUESTIONS } from "../probe/level-eq";
import { hiSources, placeholdersOf, type HiSource } from "./hi-unit";
import type { UnitLine } from "./unit";

/**
 * A DRAFT Nepali version of the linear-equations unit, for a native Nepali reader to review. Like the Hindi draft, it is NOT wired into
 * the app: nothing here is shown to a learner, `copy()` never reads it, and it carries no sign-off. It was written by an AI model, so it is
 * unreviewed by design (a draft is never marked approved, and nothing is ever machine-translated into the app).
 * Register: Nepali in Devanagari with the polite "tapai" (तपाईं), plain words, the letter x and the numbers kept as they are (ASCII digits),
 * and no gendered first-person forms for the learner. The English source lines are the same ones the Hindi draft covers.
 */
export const NE_STATUS = "draft" as const;
export const NE_UNIT_ID = "linear-equations.ne";

/** Every English source line the Nepali draft must cover, in sheet order (the same lines as the Hindi draft). */
export const neSources = (): HiSource[] => hiSources();

const letterOf = (eq: string): string => eq.match(/[a-z]/i)?.[0] ?? "x";

const RIGHTS: Record<string, string> = {
  eq1: "हो। जोडेको 7 उल्टाउन 7 घटाउनुहोस्: 15 - 7 = 8।",
  eq1t: "हो। दुवै तर्फबाट 9 घटाउनुहोस्: 21 - 9 = 12।",
  eq2: "हो। 6 घटाउँदा 2x = 14 आउँछ, अनि 2 ले भाग गर्दा x = 7।",
  eq2t: "हो। दुवै तर्फ 2 जोड्दा 4x = 20 आउँछ, अनि 4 ले भाग गर्दा x = 5।",
  eq3: "हो। दुवै तर्फबाट 2x घटाउँदा 3x - 3 = 9 आउँछ, अनि दुवै तर्फ 3 जोड्दा 3x = 12, त्यसैले x = 4।",
  eq3t: "हो। दुवै तर्फबाट 2x घटाउँदा 4x + 2 = 22 आउँछ, अनि 4x = 20, त्यसैले x = 5।",
  eq4: "हो। 2 ले दुवै पदलाई गुणन गर्छ: 6x - 2 = 4x + 10, अनि 2x = 12, त्यसैले x = 6।",
  eq4t: "हो। 4 ले दुवै पदलाई गुणन गर्छ: 4x - 8 = 2x + 6, अनि 2x = 14, त्यसैले x = 7।",
};

/** The Nepali draft, by source id. */
export const NE_DRAFT: Record<string, string> = {
  "gap.eq-wrong-inverse.name": "एउटा चरणलाई उल्टाउने",
  "gap.eq-wrong-inverse.fix": "जोडेको उल्टाउन घटाउनुहोस्। घटाएको उल्टाउन जोड्नुहोस्। गुणनको उल्टो भाग गर्नुहोस्। x सँग जे गरिएको छ, दुवै तर्फ त्यसको उल्टो गर्नुहोस्।",
  "gap.eq-stops-early.name": "अन्तिम चरण पूरा गर्ने",
  "gap.eq-stops-early.fix": "जोड वा घटाउ उल्टाएपछि पनि x प्रायः कुनै गुणनमा अड्किइरहेको हुन्छ। अझै एउटा चरण: दुवै तर्फलाई x अगाडिको संख्याले भाग गर्नुहोस्।",
  "gap.eq-picks-number.name": "x लाई पढ्ने, निकाल्ने होइन",
  "gap.eq-picks-number.fix": "x तपाईंले देखिरहनुभएका संख्याहरूमध्ये होइन। x त्यो संख्या हो जसले दुवै तर्फलाई बराबर बनाउँछ, त्यसैले हामी चरणबद्ध रूपमा उल्टाउँदै त्यसलाई निकाल्छौं।",
  "gap.eq-sign-not-flipped.name": "दुवै तर्फ एउटा पदलाई उल्टाउने",
  "gap.eq-sign-not-flipped.fix": "कुनै पदलाई एकापट्टिबाट हटाउन दुवै तर्फ त्यसको उल्टो गर्नुहोस्। पद जोडिएको छ भने दुवै तर्फबाट घटाउनुहोस्। घटाइएको छ भने दुवै तर्फ जोड्नुहोस्। यो दुवै तर्फ गर्नुहोस्, ताकि समीकरण सन्तुलित रहोस्।",
  "gap.eq-bracket-partial.name": "कोष्ठकभित्रको हरेक पदलाई गुणन गर्ने",
  "gap.eq-bracket-partial.fix": "कोष्ठकबाहिरको संख्याले भित्रको हरेक पदलाई गुणन गर्छ, पहिलो पदलाई मात्र होइन। 2(3x - 1) को मान 6x - 2 हो, 6x - 1 होइन।",

  "rule.write_equation": "समीकरणबाट सुरु गर्नुहोस्, तपाईंले लेख्नुभएको जस्तै।",
  "rule.expand_bracket": "कोष्ठक खोल्नुहोस् ताकि हरेक पद छुट्टाछुट्टै देखियोस्, अनि हरेक तर्फलाई सरल बनाउनुहोस्।",
  "rule.collect_like_terms": "उस्तै पदहरू जोडेर हरेक तर्फलाई सरल बनाउनुहोस्।",
  "rule.add_both_sides": "दुवै तर्फ {amount} जोड्नुहोस्। जोडले घटाउलाई उल्टाउँछ र समीकरण सन्तुलित रहन्छ।",
  "rule.subtract_both_sides": "दुवै तर्फबाट {amount} घटाउनुहोस्। घटाउले जोडलाई उल्टाउँछ र समीकरण सन्तुलित रहन्छ।",
  "rule.multiply_both_sides": "दुवै तर्फलाई {factor} ले गुणन गर्नुहोस्। गुणनले भागलाई उल्टाउँछ र समीकरण सन्तुलित रहन्छ।",
  "rule.divide_both_sides": "दुवै तर्फलाई {factor} ले भाग गर्नुहोस्। भागले गुणनलाई उल्टाउँछ र अज्ञात एक्लै रहन्छ।",
  "rule.substitute_check": "जाँच: {values} लाई मूल समीकरणमा फर्काएर राख्नुहोस्। दुवै तर्फ उही संख्या आउँछ।",
  "rule.state_result": "त्यसैले हामीले नतिजा पायौं।",

  "copy.equation.title.linear_equation": "समीकरण हल गर्ने",
  "copy.equation.attempt.linear_equation": "यो समीकरण हो: {text}। {unknown} को कुन मानले यसलाई सही बनाउँछ? आफ्नो उत्तर लेख्नुहोस्।",
  "copy.equation.hint.nudge.linear_equation": "अक्षरसँग के गरिएको छ हेर्नुहोस्। त्यसलाई उल्टाउनुहोस्, सबैभन्दा पछि जे गरिएको थियो त्यहीँबाट सुरु गरेर।",
  "copy.equation.beat.answer": "त्यसैले उत्तर {text} हो।",
  "copy.equation.recap": "फर्काएर जाँच्दा: {text}।",
  "copy.equation.hint.first": "यो पहिलो कदम प्रयास गर्नुहोस्: {text} अगाडि बढ्दा तपाईंले के पाउनुहुन्छ?",
  "copy.equation.hint.near": "तपाईं {text} को नजिक हुनुहुन्छ। एक कदम मात्र बाँकी छ, अनि उत्तर आउँछ।",
  "copy.ui.stuck.button": "मलाई अझै गाह्रो भइरहेको छ",
  "copy.ui.stuck.show": "हल गरिएको उत्तर देखाउनुहोस्",
  "copy.session.attempt.ladder_end": "धेरै मद्दत चाहिएको देखियो, र त्यो एकदमै ठीक हो। आउनुहोस् यसलाई सँगै हल गरौं, अनि तपाईंले नयाँ संख्या भएको एउटा प्रश्न गर्नुहुनेछ।",
  "copy.session.simpler.attempt": "आउनुहोस् बिस्तारै जाऔं। पहिले के दिइएको छ भन्नुहोस्, अनि के सोधिएको छ, अनि संख्या मात्र लेखेर हेर्नुहोस्।",
  "copy.ui.sure.label": "तपाईं कत्तिको पक्का हुनुहुन्छ? (अनिवार्य होइन)",
  "copy.ui.sure.guess": "अनुमान मात्र",
  "copy.ui.sure.fair": "धेरै हदसम्म पक्का",
  "copy.ui.sure.very": "पूर्ण रूपमा पक्का",
  "copy.ui.sure.wrong_very": "तपाईं निकै पक्का हुनुहुन्थ्यो, र यहाँ चुक भयो। यो जान्नु राम्रो हो: कुनै कुरा एकदमै पक्का लाग्दा त्यसलाई एकपटक फेरि जाँच्नु राम्रो हुन्छ। हेरौं गडबड कहाँ भयो।",
  "copy.ui.sure.right_guess": "तपाईंले अनुमान मात्र गरेको भन्नुभएको थियो, र त्यो सही निस्कियो। तपाईं सोचेभन्दा बढी जान्नुहुन्छ।",
  "copy.session.done": "धेरै राम्रो। जब चाहनुहुन्छ, अर्को प्रश्न लेख्नुहोस्।",
  "copy.session.done.check": "राम्रो प्रयास। उत्तर हेर्नु र त्यसलाई साँच्चै बुझ्नु एउटै कुरा होइन, त्यसैले जाँचौं कि कुरा बस्यो कि बसेन: यस्तै अर्को प्रश्न, नयाँ संख्यासहित।",
  "copy.ui.check.go": "जाँच्नुहोस्, मैले बुझेँ कि बुझिनँ",
  "copy.ui.check.intro": "नयाँ संख्या, उही कुरा। देखाउनुहोस् कि कुरा बसेको छ।",
  "copy.ui.check.passed": "वाह! नयाँ संख्यासँग पनि तपाईंले गरेर देखाउनुभयो। यसैले थाहा हुन्छ कि कुरा बसेको छ।",
  "copy.ui.check.again": "अहिले होइन, र केही हुँदैन। हामीले यसलाई फेरि एकपटक हेर्यौं। आउनुहोस् अर्को एकपटक प्रयास गरौं।",
  "copy.ui.check.revisit": "हामीले यसलाई धेरै पटक प्रयास गर्यौं र यो अझै गाह्रो छ। केही हुँदैन। अलिकति आराम गर्नुहोस् र यो कुरा मलाई पछि फेरि सोध्नुहोस्।",
  "copy.ui.level.intro": "आउनुहोस् हेरौं समीकरण हल गर्न कहाँबाट सुरु गर्ने। केही छोटा प्रश्न छन्, जुन ठीक लाग्छ त्यसलाई थिच्नुहोस्। यसमा कुनै अंक पाइँदैन, र गलत जवाबले मलाई सबैभन्दा बढी मद्दत गर्छ।",
  "copy.ui.level.wrong": "ठ्याक्कै सही होइन, र यो धेरै सामान्य चुक हो। {fix}",
  "copy.ui.level.start.1": "ठीक छ, अब थाहा भयो कहाँबाट सुरु गर्ने। हामी एक-एक चरण उल्टाउनबाट सुरु गर्नेछौं। बाँकी सबै यसैमा अडिएको छ, र यो चाँडै हुन्छ।",
  "copy.ui.level.start.2": "तपाईं एउटा चरण राम्ररी उल्टाउन सक्नुहुन्छ। यसैमा अगाडि बढौं, दुई चरण लाग्ने समीकरणहरूबाट।",
  "copy.ui.level.start.3": "दुई चरणका समीकरणहरू पक्का छन्। अब गाह्रो भाग आउँछ: दुवै तर्फ अक्षर।",
  "copy.ui.level.start.4": "दुवै तर्फ अक्षर ठीक छ। अर्को: कोष्ठक।",
  "copy.ui.level.start.5": "तपाईंले सबै कुरा सम्हाल्नुभयो। आउनुहोस् सिधै एउटा कठिन प्रश्नमा जाऔं।",
};
for (const q of LEVEL_QUESTIONS) {
  for (const item of [q, q.twin]) {
    NE_DRAFT[`q.${item.id}.ask`] = `${item.eq}। ${letterOf(item.eq)} को मान कति हो?`;
    NE_DRAFT[`q.${item.id}.right`] = RIGHTS[item.id];
  }
}

/** The draft as unit lines, so it gets a stamp of its own. The English source is inside the text: change it and the review lapses. */
export function neUnitLines(): UnitLine[] {
  return neSources().map((s) => ({ group: s.group, label: s.id, text: `${s.en}\u0001${NE_DRAFT[s.id] ?? ""}`, review: !/^(q\..*\.ask)$/.test(s.id) }));
}

export { placeholdersOf };
