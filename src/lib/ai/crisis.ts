// A message about ending one's life or self-harm. Checked on the phone before anything else, in the chat and in the
// counter maker: the helpline is shown, nothing is saved and nothing goes to the AI.

export const CRISIS_MSG =
  'I am really sorry you are feeling this way. You do not have to carry it alone. ' +
  'Aap akele nahi ho. ' +
  'In India you can call Tele-MANAS free on 14416 or 1-800-891-4416, any time. ' +
  'If you are in danger right now, call 112. Elsewhere, call your local emergency number or someone you trust.';

/** Everyday lines that share the words ("cut myself a slice", "hurt myself at the gym"). */
const EVERYDAY_RE =
  /\b(?:cut|hurt)\s+myself\s+(?:an?\b|some\b|shaving|cooking|(?:while|when)\s+(?:i\s+was\s+)?(?:cook|shav|chop|play|run|work|train|lift)|(?:at|in)\s+(?:the\s+)?(?:gym|kitchen|match))|\bdie\s+(?:of|from)\s+(?:hunger|laugh|embarrass|bored|heat)/gi;

/** English, Hinglish and Devanagari words for wanting to die, ending life or self-harm. */
const CRISIS_RE = new RegExp(
  [
    '\\b(?:(?:want|going|gonna|wish|need|plan|planning|decided)\\s+to|wanna)\\s+die\\b',
    '\\bwish\\s+i\\s+(?:was|were)\\s+dead\\b',
    '\\bkill(?:ing)?\\s+myself\\b',
    '\\bend(?:ing)?\\s+(?:my|this)\\s+life\\b',
    '\\bend\\s+it\\s+all\\b',
    '\\bsuicid',
    '\\bself[\\s-]?harm',
    '\\b(?:hurt|cut|harm)(?:ing)?\\s+myself\\b',
    "\\b(?:don['\u2019]?t|do\\s+not)\\s+want\\s+to\\s+(?:live|be\\s+alive)\\b",
    '\\bno\\s+reason\\s+to\\s+live\\b',
    '\\bbetter\\s+off\\s+dead\\b',
    '\\bkhud[\\s-]?kh?us?hi\\b',
    '\\baatma[\\s-]?hatya\\b',
    '\\bj(?:ee|i)n[ae]\\s+(?:ka\\s+(?:mann?|dil)\\s+)?nah?ii?n?\\b',
    '\\bmar(?:na|ne)\\s+(?:chah|hai|hi\\b|ka\\s+(?:mann?|dil))',
    '\\bmar\\s+ja+na\\s+(?:chah|hai)',
    '\\bmujhe\\s+marna\\b',
    '\\b(?:khud|apne\\s+aap)\\s+ko\\s+(?:maa?r|khatam|nuks)',
    '\\b(?:zindagi|jindagi|life|jaan)\\s+khatam',
    '\u092e\u0930\u0928\u093e\\s+\u091a\u093e\u0939',
    '\u091c\u0940\u0928\u093e\\s+\u0928\u0939\u0940\u0902',
    '\u0906\u0924\u094d\u092e\u0939\u0924\u094d\u092f\u093e',
  ].join('|'),
  'i',
);

/** True when the message may be about ending one's life or hurting oneself. */
export function isCrisis(text: string): boolean {
  return CRISIS_RE.test(String(text || '').replace(EVERYDAY_RE, ' '));
}
