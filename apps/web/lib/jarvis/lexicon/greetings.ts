/**
 * Recognition data only: words that tell the router a message is a greeting, a thank-you or a goodbye.
 * The Roman-script Hindi and Devanagari entries are DRAFTS for a reviewer to check; they are never shown to a student.
 */
export const GREETING_WORDS: string[] = [
  "hello", "hi", "hii", "hiii", "hey", "heya", "hola", "yo", "greetings", "good morning", "good afternoon", "good evening",
  "good day", "howdy", "namaste", "namaskar", "pranam", "salaam", "salam", "hello there", "hi there", "hey there",
  "नमस्ते", "नमस्कार", "हेलो",
];

export const THANKS_WORDS: string[] = [
  "thanks", "thank you", "thankyou", "thx", "ty", "cheers", "much appreciated", "thanks a lot", "thank you so much",
  "shukriya", "dhanyavad", "dhanyawad", "shukria", "धन्यवाद", "शुक्रिया",
];

export const BYE_WORDS: string[] = [
  "bye", "goodbye", "good bye", "see you", "see you later", "good night", "cya", "alvida", "phir milte hain", "अलविदा",
];

/** Small talk that carries no problem: "how are you", "who are you". */
export const SMALLTALK_WORDS: string[] = ["how are you", "how r u", "whats up", "what's up", "kaise ho", "kya haal hai"];

/** Filler that may surround a greeting without changing it. */
export const GREETING_FILLER: string[] = ["tutor", "brownie", "friend", "sir", "madam", "ma'am", "there", "all", "again", "so", "very", "much", "a", "lot", "you"];
