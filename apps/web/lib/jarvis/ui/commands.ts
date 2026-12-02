/**
 * Screen commands: short things the learner types or says to change what is on the screen ("hide the picture", "show the steps").
 * Brownie does the action itself and says what it did. Matching is local, strict and anchored, and only on short messages,
 * so a real problem or question never gets mistaken for a command. Nothing is sent anywhere.
 */
export type ScreenCommand =
  | { t: "picture"; show: boolean }
  | { t: "words"; show: boolean }
  | { t: "learner"; show: boolean }
  | { t: "voice"; on: boolean }
  | { t: "askpic" }
  | { t: "pace"; slow: boolean }
  | { t: "stage"; mode: "board" | "video" }
  | { t: "clean" }
  | { t: "new" };

const MAX_WORDS = 9;

const POLITE = "(?:please |pls |can you |could you |will you |brownie )*";
const THE = "(?:the |this |that |my |a |an )?";
const TAIL = "(?: please| now| for me| again)?";
const PICTURE = "(?:picture|pic|figure|diagram|drawing|image|visual|illustration|sketch)";
const WHITEBOARD = "(?:whiteboard|white board|board)";
const VIDEOW = "(?:video|movie|clip|film)";
const WORDS = "(?:steps|words|written steps|solution|working|workings|text|explanation|steps in words|written solution)";
const LEARNER = "(?:progress|what you know|what you know about me|what you remember|what you remember about me|learner profile|my profile|my progress)";

const rule = (body: string) => new RegExp(`^${POLITE}${body}${TAIL}$`);

const HIDE = "(?:hide|remove|close|get rid of|take away|dismiss|clear|turn off)";
const SHOW = "(?:show|bring back|open|display|put back|bring up|give|let me see|i want to see|see)(?: me)?";

const RULES: Array<[RegExp, ScreenCommand]> = [
  [rule(`${HIDE} ${THE}${PICTURE}`), { t: "picture", show: false }],
  [rule(`${SHOW} ${THE}${PICTURE}`), { t: "picture", show: true }],
  [rule(`(?:${SHOW}|open|use|switch to|go to) ${THE}${WHITEBOARD}`), { t: "stage", mode: "board" }],
  [rule(`(?:play|watch|${SHOW}|open|switch to|go to) ${THE}${VIDEOW}`), { t: "stage", mode: "video" }],
  [rule(`(?:slow down|slower|more slowly|(?:speak|talk|go|read)(?: a bit| a little)? (?:more )?(?:slower|slowly))`), { t: "pace", slow: true }],
  [rule(`(?:normal speed|speak normally|talk normally|speed up|faster|speak faster|talk faster|normal pace)`), { t: "pace", slow: false }],
  [rule(`${HIDE} ${THE}${WORDS}`), { t: "words", show: false }],
  [rule(`${SHOW} ${THE}${WORDS}`), { t: "words", show: true }],
  [rule(`show me in words`), { t: "words", show: true }],
  [rule(`${HIDE} ${THE}${LEARNER}`), { t: "learner", show: false }],
  [rule(`${SHOW} ${THE}${LEARNER}`), { t: "learner", show: true }],
  [rule(`what (?:do you|have you) (?:know|learned|learnt|remember)(?: about me)?`), { t: "learner", show: true }],
  [rule(`(?:turn |switch )?(?:off|mute) ${THE}(?:voice|sound|speaking|speaker|voice replies)`), { t: "voice", on: false }],
  [rule(`(?:turn |switch )(?:the )?(?:voice|sound|speaker|voice replies) off`), { t: "voice", on: false }],
  [rule(`(?:stop talking|be quiet|quiet|mute|silence|stop speaking)`), { t: "voice", on: false }],
  [rule(`(?:turn |switch )?on ${THE}(?:voice|sound|speaking|speaker|voice replies)`), { t: "voice", on: true }],
  [rule(`(?:turn |switch )(?:the )?(?:voice|sound|speaker|voice replies) on`), { t: "voice", on: true }],
  [rule(`(?:talk to me|speak to me|unmute|read it out|read it aloud)`), { t: "voice", on: true }],
  [rule(`(?:ask|point|tap) (?:at|about|to ask about|on) ${THE}${PICTURE}`), { t: "askpic" }],
  [rule(`(?:what is this part|what is this|what are these|explain the ${PICTURE})`), { t: "askpic" }],
  [rule(`(?:clean|tidy|clear) (?:up )?${THE}(?:screen|page|view)`), { t: "clean" }],
  [rule(`(?:hide everything|just the chat|minimal|minimal view|simple view|focus mode)`), { t: "clean" }],
  [rule(`(?:start over|new conversation|new chat|new problem|reset|clear (?:the )?chat|begin again|start again)`), { t: "new" }],
];

/** Returns the command a short message asks for, or null when it is anything else (a problem, a question, an answer). */
export function screenCommand(text: string): ScreenCommand | null {
  const s = text
    .toLowerCase()
    .replace(/[.!?,;:"'`]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s || s.split(" ").length > MAX_WORDS) return null;
  for (const [re, cmd] of RULES) if (re.test(s)) return cmd;
  return null;
}
