/**
 * Recognition data only: words that open a question or a task. The Roman-script Hindi and Devanagari entries are
 * DRAFTS for a reviewer to check; they only help the device recognise what the student typed.
 */

/** A message that starts like this and holds no number is a "why / what is" question, not a problem to solve. */
export const CONCEPT_STARTERS: string[] = [
  "why", "what is", "what are", "what's", "whats", "what was", "explain", "define", "describe", "how does", "how do", "how is",
  "how are", "meaning of", "tell me about", "what do you mean", "difference between", "who is", "when did", "where does",
  "kyun", "kyon", "kya hai", "kya hota hai", "kaise", "samjhao", "samjha do", "batao kya",
  "क्यों", "क्या है", "कैसे", "समझाओ",
];

/**
 * A short message that says the student is lost, not what they are lost on: "i dont get it", "explain simpler", "i am stuck".
 * Matched anywhere in a message of ten words or fewer that holds no number. The router answers it with a kind line, not "could not read".
 */
export const HELP_PHRASES: string[] = [
  "i dont get it", "i don't get it", "dont get it", "don't get it", "i dont understand", "i don't understand", "i do not understand",
  "dont understand", "don't understand", "not understand", "i am confused", "i'm confused", "im confused", "confused", "i am stuck",
  "i'm stuck", "im stuck", "stuck", "explain simpler", "explain it simpler", "explain again", "explain it again", "say it again",
  "too hard", "too difficult", "help me", "help", "i need help", "no idea", "i have no idea",
  "samajh nahi", "samajh nahi aaya", "samajh nahi aa raha", "samajh nahi aata", "समझ नहीं आया", "समझ नहीं आ रहा", "मदद",
];

/** Words that introduce what is wanted. The target phrase follows them. */
export const ASK_TRIGGERS: string[] = [
  "what is the", "what is", "what's the", "what's", "whats the", "what will be the", "what would be the", "what are the",
  "what percentage", "what percent", "how much percent", "how much", "how many", "how far", "how long", "how fast", "how high",
  "what", "how tall", "how deep", "how heavy", "how hot", "how cold", "how big", "find the", "find", "calculate the", "calculate",
  "compute the", "compute", "determine the", "determine", "work out the", "work out", "solve for", "give me the", "tell me the",
  "nikalo", "nikalein", "nikaalo", "batao", "bataiye", "kitna", "kitni", "kitne", "gyat karo", "gyaat karo",
  "ज्ञात कीजिए", "निकालो", "बताओ", "कितना", "कितनी",
];

/** "starts from rest" / "dropped": the starting speed is zero. */
export const START_REST_PHRASES: string[] = [
  "from rest", "starts from rest", "starting from rest", "start from rest", "starts at rest", "initially at rest", "initially at rest",
  "released from rest", "dropped", "is dropped", "starts moving from rest", "rest se", "sthir avastha se", "starts from standstill",
];

/** "comes to rest" / "stops": the final speed is zero. */
export const END_REST_PHRASES: string[] = [
  "comes to rest", "come to rest", "brought to rest", "brakes to rest", "comes to a stop", "come to a stop", "comes to a halt",
  "until it stops", "till it stops", "before stopping", "stops", "stopped", "rukti hai", "ruk jati hai", "ruk jata hai",
];

/** Words that say a number is a list to average. */
export const AVERAGE_WORDS: string[] = ["average", "mean", "avg", "average of", "mean of", "ausat", "ausat", "औसत"];

/** "of": used by the percent reader ("20% of 50"). */
export const OF_WORDS: string[] = ["of", "ka", "ki", "ke"];

/** Words that make a plain-number problem a percent / money problem. Cues, not full names. */
export const PERCENT_CUES: string[] = ["percent", "percentage", "per cent", "%", "fraction of", "pratishat", "प्रतिशत"];
export const MONEY_CUES: string[] = ["interest", "principal", "discount", "price", "cost", "costs", "each", "sale", "per item", "per piece", "byaj", "chhoot", "daam", "keemat"];
