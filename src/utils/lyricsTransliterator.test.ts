import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectLyricsScript,
  transliterateLyricsLines,
  transliterateToEnglishLetters,
} from './lyricsTransliterator';

test('transliterateToEnglishLetters converts Hindi Devanagari lyrics into readable Hinglish', () => {
  assert.equal(
    transliterateToEnglishLetters('ओ, हो, हो, ला-ला-ला-ला-ला'),
    'O, ho, ho, la-la-la-la-la',
  );
  assert.equal(
    transliterateToEnglishLetters('ई देख, करे मनवा तैया धक्का'),
    'Ee dekh, kare manwa taiya dhakka',
  );
  assert.equal(
    transliterateToEnglishLetters('है जाम ये हमरी साँसों का चक्का'),
    'Hai jam ye hamri sanson ka chakka',
  );
  assert.equal(
    transliterateToEnglishLetters('चिकिरी चिक्की'),
    'Chikiri chikki',
  );
  assert.equal(
    transliterateToEnglishLetters('दर्पन से नैन मटक्का'),
    'Darpan se nain matakka',
  );
});

test('transliterateToEnglishLetters converts Bengali, Korean, and Japanese scripts cleanly', () => {
  assert.equal(
    transliterateToEnglishLetters('আমার সোনার বাংলা'),
    'Amar sonar bangla',
  );
  assert.equal(transliterateToEnglishLetters('মন ভালো নেই'), 'Mon bhalo nei');
  assert.equal(transliterateToEnglishLetters('사랑해요'), 'Saranghaeyo');
  assert.equal(transliterateToEnglishLetters('さくら'), 'Sakura');
});

test('detectLyricsScript and transliterateLyricsLines preserve synced timestamps', () => {
  const hindiLines = [
    { time: 12.5, text: 'चंदा ई देखा आँखा' },
    { time: 18.0, text: 'बाजू मा हमरे रखा' },
  ];

  assert.equal(detectLyricsScript(hindiLines), 'devanagari');
  const romanized = transliterateLyricsLines(hindiLines);
  assert.deepEqual(romanized, [
    { time: 12.5, text: 'Chanda ee dekha aankha' },
    { time: 18.0, text: 'Baju ma hamre rakha' },
  ]);
});
