import type { LyricLine } from '../types/music';

export type DetectedScript =
  | 'latin'
  | 'devanagari'
  | 'bengali'
  | 'arabic'
  | 'hangul'
  | 'japanese'
  | 'cyrillic';

export function detectTextScript(text: string): DetectedScript {
  if (/[\u0900-\u097F]/.test(text)) return 'devanagari';
  if (/[\u0980-\u09FF]/.test(text)) return 'bengali';
  if (/[\u0600-\u06FF]/.test(text)) return 'arabic';
  if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(text)) return 'hangul';
  if (/[\u3040-\u30FF\u4E00-\u9FAF]/.test(text)) return 'japanese';
  if (/[\u0400-\u04FF]/.test(text)) return 'cyrillic';
  return 'latin';
}

export function detectLyricsScript(lines: LyricLine[]): DetectedScript {
  const sample = lines
    .slice(0, 12)
    .map((l) => l.text)
    .join(' ');
  return detectTextScript(sample);
}

export function scriptToIsoLang(script: DetectedScript): string {
  switch (script) {
    case 'devanagari':
      return 'hi';
    case 'bengali':
      return 'bn';
    case 'arabic':
      return 'ur';
    case 'hangul':
      return 'ko';
    case 'japanese':
      return 'ja';
    case 'cyrillic':
      return 'ru';
    case 'latin':
    default:
      return 'en';
  }
}

// ---------- Devanagari (Hindi / Marathi / Nepali) -> Hinglish ----------

const DEVA_VOWELS: Record<string, string> = {
  '\u0905': 'a', // अ
  '\u0906': 'aa', // आ
  '\u0907': 'i', // इ
  '\u0908': 'ee', // ई
  '\u0909': 'u', // उ
  '\u090A': 'oo', // ऊ
  '\u090B': 'ri', // ऋ
  '\u090F': 'e', // ए
  '\u0910': 'ai', // ऐ
  '\u0913': 'o', // ओ
  '\u0914': 'au', // औ
  '\u090D': 'e', // ऍ
  '\u0911': 'o', // ऑ
};

const DEVA_MATRAS: Record<string, string> = {
  '\u093E': 'a', // ा
  '\u093F': 'i', // ि
  '\u0940': 'i', // ी
  '\u0941': 'u', // ु
  '\u0942': 'u', // ू
  '\u0943': 'ri', // ृ
  '\u0947': 'e', // े
  '\u0948': 'ai', // ै
  '\u094B': 'o', // ो
  '\u094C': 'au', // ौ
  '\u0945': 'e', // ॅ
  '\u0949': 'o', // ॉ
};

const DEVA_CONSONANTS: Record<string, string> = {
  '\u0915': 'k',
  '\u0916': 'kh',
  '\u0917': 'g',
  '\u0918': 'gh',
  '\u0919': 'ng',
  '\u091A': 'ch',
  '\u091B': 'chh',
  '\u091C': 'j',
  '\u091D': 'jh',
  '\u091E': 'ny',
  '\u091F': 't',
  '\u0920': 'th',
  '\u0921': 'd',
  '\u0922': 'dh',
  '\u0923': 'n',
  '\u0924': 't',
  '\u0925': 'th',
  '\u0926': 'd',
  '\u0927': 'dh',
  '\u0928': 'n',
  '\u0929': 'n',
  '\u092A': 'p',
  '\u092B': 'ph',
  '\u092C': 'b',
  '\u092D': 'bh',
  '\u092E': 'm',
  '\u092F': 'y',
  '\u0930': 'r',
  '\u0931': 'r',
  '\u0932': 'l',
  '\u0933': 'l',
  '\u0935': 'w',
  '\u0936': 'sh',
  '\u0937': 'sh',
  '\u0938': 's',
  '\u0939': 'h',
  '\u0958': 'q',
  '\u0959': 'kh',
  '\u095A': 'gh',
  '\u095B': 'z',
  '\u095C': 'r',
  '\u095D': 'rh',
  '\u095E': 'f',
  '\u095F': 'y',
};

const DEVA_NUKTA_PAIRS: Record<string, string> = {
  '\u0915\u093C': 'q',
  '\u0916\u093C': 'kh',
  '\u0917\u093C': 'gh',
  '\u091C\u093C': 'z',
  '\u0921\u093C': 'r',
  '\u0922\u093C': 'rh',
  '\u092B\u093C': 'f',
  '\u092F\u093C': 'y',
};

const DEVA_DIGITS: Record<string, string> = {
  '\u0966': '0',
  '\u0967': '1',
  '\u0968': '2',
  '\u0969': '3',
  '\u096A': '4',
  '\u096B': '5',
  '\u096C': '6',
  '\u096D': '7',
  '\u096E': '8',
  '\u096F': '9',
};

interface DevaSyllable {
  onset: string;
  isConjunct: boolean;
  vowel: string | null; // explicit vowel or matra
  hasHalant: boolean;
  nasal: '' | 'n' | 'm';
  visarga: boolean;
}

function transliterateDevanagariWord(rawWord: string): string {
  // Normalize nukta combinations cleanly
  let word = rawWord;
  for (const [seq, mapped] of Object.entries(DEVA_NUKTA_PAIRS)) {
    if (word.includes(seq)) {
      // Replace nukta pair with precomposed nukta char if available, else process directly
      const precomposed: Record<string, string> = {
        q: '\u0958',
        kh: '\u0959',
        gh: '\u095A',
        z: '\u095B',
        r: '\u095C',
        rh: '\u095D',
        f: '\u095E',
        y: '\u095F',
      };
      if (precomposed[mapped]) {
        word = word.split(seq).join(precomposed[mapped]);
      }
    }
  }

  const syllables: DevaSyllable[] = [];
  let i = 0;

  while (i < word.length) {
    const ch = word[i];

    if (DEVA_DIGITS[ch]) {
      syllables.push({
        onset: DEVA_DIGITS[ch],
        isConjunct: false,
        vowel: '',
        hasHalant: false,
        nasal: '',
        visarga: false,
      });
      i++;
      continue;
    }

    if (DEVA_VOWELS[ch]) {
      let nasal: '' | 'n' | 'm' = '';
      let visarga = false;
      i++;
      while (i < word.length) {
        const mod = word[i];
        if (mod === '\u0902' || mod === '\u0901') {
          const nextCh = word[i + 1] ?? '';
          nasal = /[\u092A-\u092E]/.test(nextCh) ? 'm' : 'n';
          i++;
        } else if (mod === '\u0903') {
          visarga = true;
          i++;
        } else {
          break;
        }
      }
      syllables.push({
        onset: '',
        isConjunct: false,
        vowel: DEVA_VOWELS[ch],
        hasHalant: false,
        nasal,
        visarga,
      });
      continue;
    }

    if (DEVA_CONSONANTS[ch]) {
      let onset = '';
      let isConjunct = false;

      // Consume conjuncts linked by halant (\u094D)
      while (i < word.length && DEVA_CONSONANTS[word[i]]) {
        const cur = word[i];
        const next1 = word[i + 1];
        const next2 = word[i + 2];

        // Special conjuncts
        if (cur === '\u0915' && next1 === '\u094D' && next2 === '\u0937') {
          onset += 'ksh';
          isConjunct = true;
          i += 3;
        } else if (cur === '\u0924' && next1 === '\u094D' && next2 === '\u0930') {
          onset += 'tr';
          isConjunct = true;
          i += 3;
        } else if (cur === '\u091C' && next1 === '\u094D' && next2 === '\u091E') {
          onset += 'gy';
          isConjunct = true;
          i += 3;
        } else {
          let letter = DEVA_CONSONANTS[cur];
          // Word-initial 'व' sounds cleaner as 'v' before front vowels or standalone, 'w' otherwise
          if (cur === '\u0935' && i === 0) {
            const after = word[i + 1] ?? '';
            if (after === '\u093F' || after === '\u0940' || after === '\u0947') {
              letter = 'v';
            }
          }
          onset += letter;
          i++;
        }

        if (word[i] === '\u094D') {
          if (word[i + 1] && DEVA_CONSONANTS[word[i + 1]]) {
            isConjunct = true;
            i++; // consume halant and continue conjunct loop
            continue;
          } else {
            // Trailing halant
            i++;
            syllables.push({
              onset,
              isConjunct,
              vowel: null,
              hasHalant: true,
              nasal: '',
              visarga: false,
            });
            onset = '';
            break;
          }
        }
        break;
      }

      if (!onset) continue;

      let vowel: string | null = null;
      let nasal: '' | 'n' | 'm' = '';
      let visarga = false;

      if (i < word.length && DEVA_MATRAS[word[i]]) {
        vowel = DEVA_MATRAS[word[i]];
        i++;
      }

      while (i < word.length) {
        const mod = word[i];
        if (mod === '\u0902' || mod === '\u0901') {
          const nextCh = word[i + 1] ?? '';
          nasal = /[\u092A-\u092E]/.test(nextCh) ? 'm' : 'n';
          i++;
        } else if (mod === '\u0903') {
          visarga = true;
          i++;
        } else {
          break;
        }
      }

      syllables.push({
        onset,
        isConjunct,
        vowel,
        hasHalant: false,
        nasal,
        visarga,
      });
      continue;
    }

    // Stray marks / punctuation
    if (ch === '\u0964' || ch === '\u0965') {
      syllables.push({
        onset: '.',
        isConjunct: false,
        vowel: '',
        hasHalant: false,
        nasal: '',
        visarga: false,
      });
    } else if (ch !== '\u093C' && ch !== '\u094D') {
      syllables.push({
        onset: ch,
        isConjunct: false,
        vowel: '',
        hasHalant: false,
        nasal: '',
        visarga: false,
      });
    }
    i++;
  }

  // Apply Hindi schwa deletion cleanly
  const keptSchwa: boolean[] = new Array(syllables.length).fill(false);
  let out = '';

  for (let idx = 0; idx < syllables.length; idx++) {
    const s = syllables[idx];

    if (s.vowel !== null) {
      let v = s.vowel;
      // Standalone word like "तू" or "हूँ" -> lengthen final 'u' to 'oo' if needed? Wait: 'tu' & 'hoon'
      if (s.onset === 'h' && v === 'u' && s.nasal === 'n' && syllables.length === 1) {
        v = 'oo';
      }
      out += s.onset + v + s.nasal + (s.visarga ? 'h' : '');
      continue;
    }

    if (s.hasHalant) {
      out += s.onset;
      continue;
    }

    // Inherent schwa decision
    const isLast = idx === syllables.length - 1;
    const isOnly = syllables.length === 1;
    let keepSchwa = true;

    if (isLast && !isOnly && !s.nasal && !s.visarga && !s.isConjunct) {
      keepSchwa = false;
    } else if (!isLast && idx > 0 && !s.isConjunct && !s.nasal) {
      const prev = syllables[idx - 1];
      const next = syllables[idx + 1];
      const prevHasVowel = prev.vowel !== null || keptSchwa[idx - 1];
      const nextStartsConsonantWithVowel =
        next && !next.isConjunct && !next.hasHalant && next.vowel !== null;
      if (prevHasVowel && nextStartsConsonantWithVowel) {
        keepSchwa = false;
      }
    }

    keptSchwa[idx] = keepSchwa;
    out += s.onset + (keepSchwa ? 'a' : '') + s.nasal + (s.visarga ? 'h' : '');
  }

  return out;
}

// ---------- Bengali (Bangla) -> Banglish ----------

const BN_VOWELS: Record<string, string> = {
  '\u0985': 'o',
  '\u0986': 'a',
  '\u0987': 'i',
  '\u0988': 'ee',
  '\u0989': 'u',
  '\u098A': 'oo',
  '\u098B': 'ri',
  '\u098F': 'e',
  '\u0990': 'oi',
  '\u0993': 'o',
  '\u0994': 'ou',
};

const BN_MATRAS: Record<string, string> = {
  '\u09BE': 'a',
  '\u09BF': 'i',
  '\u09C0': 'i',
  '\u09C1': 'u',
  '\u09C2': 'u',
  '\u09C3': 'ri',
  '\u09C7': 'e',
  '\u09C8': 'oi',
  '\u09CB': 'o',
  '\u09CC': 'ou',
};

const BN_CONSONANTS: Record<string, string> = {
  '\u0995': 'k',
  '\u0996': 'kh',
  '\u0997': 'g',
  '\u0998': 'gh',
  '\u0999': 'ng',
  '\u099A': 'ch',
  '\u099B': 'chh',
  '\u099C': 'j',
  '\u099D': 'jh',
  '\u099E': 'n',
  '\u099F': 't',
  '\u09A0': 'th',
  '\u09A1': 'd',
  '\u09A2': 'dh',
  '\u09A3': 'n',
  '\u09A4': 't',
  '\u09A5': 'th',
  '\u09A6': 'd',
  '\u09A7': 'dh',
  '\u09A8': 'n',
  '\u09AA': 'p',
  '\u09AB': 'ph',
  '\u09AC': 'b',
  '\u09AD': 'bh',
  '\u09AE': 'm',
  '\u09AF': 'j',
  '\u09B0': 'r',
  '\u09B2': 'l',
  '\u09B6': 'sh',
  '\u09B7': 'sh',
  '\u09B8': 's',
  '\u09B9': 'h',
  '\u09DC': 'r',
  '\u09DD': 'rh',
  '\u09DF': 'y',
  '\u09CE': 't',
};

function transliterateBengaliWord(rawWord: string): string {
  // Precomposed nukta forms
  const word = rawWord
    .replace(/\u09A1\u09BC/g, '\u09DC')
    .replace(/\u09A2\u09BC/g, '\u09DD')
    .replace(/\u09AF\u09BC/g, '\u09DF');

  const syllables: DevaSyllable[] = [];
  let i = 0;

  while (i < word.length) {
    const ch = word[i];

    if (BN_VOWELS[ch]) {
      let nasal: '' | 'n' | 'm' = '';
      i++;
      while (i < word.length && (word[i] === '\u0982' || word[i] === '\u0981' || word[i] === '\u0983')) {
        if (word[i] === '\u0982') nasal = 'n'; // ং handled below
        i++;
      }
      syllables.push({
        onset: '',
        isConjunct: false,
        vowel: BN_VOWELS[ch],
        hasHalant: false,
        nasal,
        visarga: false,
      });
      continue;
    }

    if (BN_CONSONANTS[ch]) {
      let onset = '';
      let isConjunct = false;

      while (i < word.length && BN_CONSONANTS[word[i]]) {
        const cur = word[i];
        const next1 = word[i + 1];
        const next2 = word[i + 2];

        if (cur === '\u0995' && next1 === '\u09CD' && next2 === '\u09B7') {
          onset += i === 0 ? 'kh' : 'kkh';
          isConjunct = true;
          i += 3;
        } else if (cur === '\u099C' && next1 === '\u09CD' && next2 === '\u099E') {
          onset += i === 0 ? 'g' : 'gg';
          isConjunct = true;
          i += 3;
        } else {
          onset += BN_CONSONANTS[cur];
          i++;
        }

        if (word[i] === '\u09CD') {
          if (word[i + 1] && BN_CONSONANTS[word[i + 1]]) {
            isConjunct = true;
            i++;
            continue;
          } else {
            i++;
            syllables.push({
              onset,
              isConjunct,
              vowel: null,
              hasHalant: true,
              nasal: '',
              visarga: false,
            });
            onset = '';
            break;
          }
        }
        break;
      }

      if (!onset) continue;

      let vowel: string | null = null;
      if (i < word.length && BN_MATRAS[word[i]]) {
        vowel = BN_MATRAS[word[i]];
        i++;
      }

      let extraMod = '';
      while (i < word.length) {
        if (word[i] === '\u0982') {
          extraMod += 'ng';
          i++;
        } else if (word[i] === '\u0981') {
          extraMod += 'n';
          i++;
        } else if (word[i] === '\u0983') {
          extraMod += 'h';
          i++;
        } else {
          break;
        }
      }

      syllables.push({
        onset,
        isConjunct,
        vowel,
        hasHalant: false,
        nasal: '',
        visarga: false,
      });
      if (extraMod) {
        syllables.push({
          onset: extraMod,
          isConjunct: false,
          vowel: '',
          hasHalant: false,
          nasal: '',
          visarga: false,
        });
      }
      continue;
    }

    if (ch === '\u0982') {
      syllables.push({
        onset: 'ng',
        isConjunct: false,
        vowel: '',
        hasHalant: false,
        nasal: '',
        visarga: false,
      });
    } else if (ch === '\u09E4' || ch === '\u0964') {
      syllables.push({
        onset: '.',
        isConjunct: false,
        vowel: '',
        hasHalant: false,
        nasal: '',
        visarga: false,
      });
    } else if (ch !== '\u09CD' && ch !== '\u09BC') {
      syllables.push({
        onset: ch,
        isConjunct: false,
        vowel: '',
        hasHalant: false,
        nasal: '',
        visarga: false,
      });
    }
    i++;
  }

  let out = '';
  for (let idx = 0; idx < syllables.length; idx++) {
    const s = syllables[idx];
    if (s.vowel !== null) {
      out += s.onset + s.vowel;
      continue;
    }
    if (s.hasHalant || s.onset === 't' && word.includes('\u09CE')) {
      out += s.onset;
      continue;
    }
    const isLast = idx === syllables.length - 1;
    const isOnly = syllables.length === 1;
    const keepInherent = !(isLast && !isOnly && !s.isConjunct);
    out += s.onset + (keepInherent ? 'o' : '');
  }

  return out;
}

// ---------- Korean Hangul -> Revised Romanization ----------

const HANGUL_INITIALS = [
  'g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h',
];
const HANGUL_MEDIALS = [
  'a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i',
];
const HANGUL_FINALS = [
  '', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't',
];

function transliterateHangul(text: string): string {
  let result = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const offset = code - 0xac00;
      const initial = Math.floor(offset / 588);
      const medial = Math.floor((offset % 588) / 28);
      const final = offset % 28;
      result += HANGUL_INITIALS[initial] + HANGUL_MEDIALS[medial] + HANGUL_FINALS[final];
    } else {
      result += ch;
    }
  }
  return result;
}

// ---------- Japanese Kana -> Hepburn Romaji ----------

const KANA_MAP: Record<string, string> = {
  // Digraphs
  'きゃ': 'kya', 'きゅ': 'kyu', 'きょ': 'kyo',
  'しゃ': 'sha', 'しゅ': 'shu', 'しょ': 'sho',
  'ちゃ': 'cha', 'ちゅ': 'chu', 'ちょ': 'cho',
  'にゃ': 'nya', 'にゅ': 'nyu', 'にょ': 'nyo',
  'ひゃ': 'hya', 'ひゅ': 'hyu', 'ひょ': 'hyo',
  'みゃ': 'mya', 'みゅ': 'myu', 'みょ': 'myo',
  'りゃ': 'rya', 'りゅ': 'ryu', 'りょ': 'ryo',
  'ぎゃ': 'gya', 'ぎゅ': 'gyu', 'ぎょ': 'gyo',
  'じゃ': 'ja', 'じゅ': 'ju', 'じょ': 'jo',
  'びゃ': 'bya', 'びゅ': 'byu', 'びょ': 'byo',
  'ぴゃ': 'pya', 'ぴゅ': 'pyu', 'ぴょ': 'pyo',
  'キャ': 'kya', 'キュ': 'kyu', 'キョ': 'kyo',
  'シャ': 'sha', 'シュ': 'shu', 'ショ': 'sho',
  'チャ': 'cha', 'チュ': 'chu', 'チョ': 'cho',
  'ニャ': 'nya', 'ニュ': 'nyu', 'ニョ': 'nyo',
  'ヒャ': 'hya', 'ヒュ': 'hyu', 'ヒョ': 'hyo',
  'ミャ': 'mya', 'ミュ': 'myu', 'ミョ': 'myo',
  'リャ': 'rya', 'リュ': 'ryu', 'リョ': 'ryo',
  'ギャ': 'gya', 'ギュ': 'gyu', 'ギョ': 'gyo',
  'ジャ': 'ja', 'ジュ': 'ju', 'ジョ': 'jo',
  'ビャ': 'bya', 'ビュ': 'byu', 'ビョ': 'byo',
  'ピャ': 'pya', 'ピュ': 'pyu', 'ピョ': 'pyo',
  // Hiragana basics
  'あ': 'a', 'い': 'i', 'う': 'u', 'え': 'e', 'お': 'o',
  'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
  'さ': 'sa', 'し': 'shi', 'す': 'su', 'せ': 'se', 'そ': 'so',
  'た': 'ta', 'ち': 'chi', 'つ': 'tsu', 'て': 'te', 'と': 'to',
  'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
  'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
  'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
  'や': 'ya', 'ゆ': 'yu', 'よ': 'yo',
  'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
  'わ': 'wa', 'を': 'o', 'ん': 'n',
  'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
  'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
  'だ': 'da', 'ぢ': 'ji', 'づ': 'zu', 'で': 'de', 'ど': 'do',
  'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
  'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
  // Katakana basics
  'ア': 'a', 'イ': 'i', 'ウ': 'u', 'エ': 'e', 'オ': 'o',
  'カ': 'ka', 'キ': 'ki', 'ク': 'ku', 'ケ': 'ke', 'コ': 'ko',
  'サ': 'sa', 'シ': 'shi', 'ス': 'su', 'セ': 'se', 'ソ': 'so',
  'タ': 'ta', 'チ': 'chi', 'ツ': 'tsu', 'テ': 'te', 'ト': 'to',
  'ナ': 'na', 'ニ': 'ni', 'ヌ': 'nu', 'ネ': 'ne', 'ノ': 'no',
  'ハ': 'ha', 'ヒ': 'hi', 'フ': 'fu', 'ヘ': 'he', 'ホ': 'ho',
  'マ': 'ma', 'ミ': 'mi', 'ム': 'mu', 'メ': 'me', 'モ': 'mo',
  'ヤ': 'ya', 'ユ': 'yu', 'ヨ': 'yo',
  'ラ': 'ra', 'リ': 'ri', 'ル': 'ru', 'レ': 're', 'ロ': 'ro',
  'ワ': 'wa', 'ヲ': 'o', 'ン': 'n',
  'ガ': 'ga', 'ギ': 'gi', 'グ': 'gu', 'ゲ': 'ge', 'ゴ': 'go',
  'ザ': 'za', 'ジ': 'ji', 'ズ': 'zu', 'ゼ': 'ze', 'ゾ': 'zo',
  'ダ': 'da', 'ヂ': 'ji', 'ヅ': 'zu', 'デ': 'de', 'ド': 'do',
  'バ': 'ba', 'ビ': 'bi', 'ブ': 'bu', 'ベ': 'be', 'ボ': 'bo',
  'パ': 'pa', 'ピ': 'pi', 'プ': 'pu', 'ペ': 'pe', 'ポ': 'po',
};

function transliterateJapaneseKana(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === 'っ' || ch === 'ッ') {
      const next = KANA_MAP[text.slice(i + 1, i + 3)] ?? KANA_MAP[text[i + 1]] ?? '';
      if (next && /^[a-z]/.test(next)) {
        out += next[0];
      }
      continue;
    }
    if (ch === 'ー' && out.length > 0) {
      const lastChar = out[out.length - 1];
      if (/[aeiou]/.test(lastChar)) {
        out += lastChar;
      }
      continue;
    }
    const pair = text.slice(i, i + 2);
    if (KANA_MAP[pair]) {
      out += KANA_MAP[pair];
      i++;
      continue;
    }
    if (KANA_MAP[ch]) {
      out += KANA_MAP[ch];
      continue;
    }
    out += ch;
  }
  return out;
}

// ---------- Arabic / Urdu & Cyrillic ----------

const ARABIC_URDU_MAP: Record<string, string> = {
  'ا': 'a', 'آ': 'aa', 'أ': 'a', 'إ': 'i', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ٹ': 't',
  'ث': 's', 'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ڈ': 'd', 'ذ': 'z',
  'ر': 'r', 'ڑ': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'z',
  'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ک': 'k', 'ك': 'k',
  'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ں': 'n', 'و': 'o', 'ہ': 'h', 'ھ': 'h',
  'ة': 'a', 'ه': 'h', 'ی': 'i', 'ي': 'i', 'ے': 'e', 'ئ': 'i', 'ؤ': 'o', '،': ',', '؟': '?',
  '\u064E': 'a', '\u0650': 'i', '\u064F': 'u',
};

const CYRILLIC_MAP: Record<string, string> = {
  'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'zh',
  'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o',
  'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts',
  'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya',
};

function transliterateArabicUrdu(text: string): string {
  let out = '';
  for (const ch of text) {
    out += ARABIC_URDU_MAP[ch] ?? ch;
  }
  return out;
}

function transliterateCyrillic(text: string): string {
  let out = '';
  for (const ch of text) {
    const lower = ch.toLowerCase();
    const mapped = CYRILLIC_MAP[lower];
    if (mapped !== undefined) {
      out += ch !== lower && mapped ? mapped[0].toUpperCase() + mapped.slice(1) : mapped;
    } else {
      out += ch;
    }
  }
  return out;
}

function capitalizeFirstAlpha(text: string): string {
  return text.replace(/([a-z])/, (m) => m.toUpperCase());
}

export function transliterateToEnglishLetters(lineText: string): string {
  if (!lineText) return '';

  let result = lineText;

  if (/[\u0900-\u097F]/.test(result)) {
    result = result.replace(/[\u0900-\u097F]+/g, (word) => transliterateDevanagariWord(word));
  }

  if (/[\u0980-\u09FF]/.test(result)) {
    result = result.replace(/[\u0980-\u09FF]+/g, (word) => transliterateBengaliWord(word));
  }

  if (/[\uAC00-\uD7AF]/.test(result)) {
    result = transliterateHangul(result);
  }

  if (/[\u3040-\u30FF]/.test(result)) {
    result = transliterateJapaneseKana(result);
  }

  if (/[\u0600-\u06FF]/.test(result)) {
    result = transliterateArabicUrdu(result);
  }

  if (/[\u0400-\u04FF]/.test(result)) {
    result = transliterateCyrillic(result);
  }

  return capitalizeFirstAlpha(result.replace(/\s+/g, ' ').trim());
}

export function transliterateLyricsLines(lines: LyricLine[]): LyricLine[] {
  return lines.map((line) => ({
    time: line.time,
    text: transliterateToEnglishLetters(line.text),
  }));
}
