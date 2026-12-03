/**
 * Screen commands: short things the learner types or says to change what is on the screen ("hide the picture", "show the steps").
 * Brownie does the action itself and says what it did. Matching is local, strict and anchored, and only on short messages,
 * so a real problem or question never gets mistaken for a command. Nothing is sent anywhere.
 */
export type ScreenCommand =
  | { t: "mic"; on: false }
  | { t: "view"; op: import("./controls").ViewOp }
  | { t: "theme"; mode: "dark" | "light" }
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

const SPIN = "(?:spinning|rotating|turning|moving|rotation|motion|spin|rotate)";
const LABELS = "(?:labels|names|tags|name tags|the names|label)";
const MODEL = "(?:model|picture|diagram|figure|object|image|it|this)";

const rule = (body: string) => new RegExp(`^${POLITE}${body}${TAIL}$`);

const HIDE = "(?:hide|remove|close|get rid of|take away|dismiss|clear|turn off)";
const SHOW = "(?:show|bring back|open|display|put back|bring up|give|let me see|i want to see|see)(?: me)?";

const RULES: Array<[RegExp, ScreenCommand]> = [
  // the microphone stays on until the learner says so or taps it
  [rule(`(?:stop|quit|end|cancel) (?:listening|the mic|the microphone|the mike|recording)`), { t: "mic", on: false }],
  [rule(`(?:turn off|switch off|mute|disable|close) ${THE}(?:mic|microphone|mike|listening)`), { t: "mic", on: false }],
  [rule(`(?:mic|microphone) off`), { t: "mic", on: false }],
  [rule(`(?:you can )?stop listening(?: to me)?`), { t: "mic", on: false }],
  // the open 3D picture: how it looks
  [rule(`(?:stop|quit|no more|pause) ${THE}${SPIN}`), { t: "view", op: "spin_off" }],
  [rule(`(?:make|keep|hold|freeze|lock) ${THE}${MODEL}(?: still| steady| stable| fixed| frozen)`), { t: "view", op: "spin_off" }],
  [rule(`(?:freeze|stop) ${THE}${MODEL}`), { t: "view", op: "spin_off" }],
  [rule(`(?:do not|dont|don t|do nt|no) (?:rotate|spin|move|turn)(?: ${THE}${MODEL})?`), { t: "view", op: "spin_off" }],
  // a quarter-turn to one side, or tipped to see the top or the underside (a direction is always said, so a bare "turn it" still means spin)
  [rule(`(?:turn|rotate|swing|move|spin|show) ${THE}${MODEL}?(?: a bit| a little| around)?(?: to)?(?: the)? ?left`), { t: "view", op: "turn_left" }],
  [rule(`(?:turn|rotate|swing|move|spin|show) ${THE}${MODEL}?(?: a bit| a little| around)?(?: to)?(?: the)? ?right`), { t: "view", op: "turn_right" }],
  [rule(`(?:tilt|tip|lean|turn|rotate) ${THE}${MODEL}?(?: a bit| a little)? ?(?:up|upward|upwards)(?: a bit| a little)?`), { t: "view", op: "tilt_up" }],
  [rule(`(?:tilt|tip|lean|turn|rotate) ${THE}${MODEL}?(?: a bit| a little)? ?(?:down|downward|downwards)(?: a bit| a little)?`), { t: "view", op: "tilt_down" }],
  [rule(`(?:show|let me see|look at)(?: me)? ${THE}${MODEL}? ?(?:from )?(?:the )?(?:above|top|from above)`), { t: "view", op: "tilt_down" }],
  [rule(`(?:show|let me see|look at)(?: me)? ${THE}${MODEL}? ?(?:from )?(?:the )?(?:below|bottom|underneath|underside|from below)`), { t: "view", op: "tilt_up" }],
  [rule(`(?:start|resume|begin|let it|make it) ${THE}${SPIN}`), { t: "view", op: "spin_on" }],
  [rule(`(?:spin|rotate|turn) ${THE}${MODEL}`), { t: "view", op: "spin_on" }],
  [rule(`(?:zoom in|come closer|closer|bigger|make it bigger|enlarge(?: it)?)`), { t: "view", op: "zoom_in" }],
  [rule(`(?:zoom out|further away|farther|smaller|make it smaller|shrink(?: it)?)`), { t: "view", op: "zoom_out" }],
  [rule(`(?:reset|restore|normal) ${THE}(?:view|zoom|size|picture|model)`), { t: "view", op: "reset_view" }],
  [rule(`${HIDE} ${THE}${LABELS}`), { t: "view", op: "labels_off" }],
  [rule(`${SHOW} ${THE}${LABELS}`), { t: "view", op: "labels_on" }],
  [rule(`(?:go dark|(?:switch to |go to |turn on |use |enable )?(?:dark|night) (?:mode|theme))`), { t: "theme", mode: "dark" }],
  [rule(`(?:go light|(?:switch to |go to |turn on |use |enable )?(?:light|day|bright) (?:mode|theme))`), { t: "theme", mode: "light" }],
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
  [rule(`(?:stop talking|be quiet|stop speaking)`), { t: "voice", on: false }], // not a bare "mute" or "quiet": one word is too easy to mis-hear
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
