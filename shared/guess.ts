// Guess validation. Runs on the SERVER in the real game (never ship the title to guessers).

export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = tmp;
    }
  }
  return prev[b.length];
}

export type GuessResult = 'correct' | 'close' | 'wrong';

export function matchGuess(guess: string, title: string): GuessResult {
  const g = normalize(guess);
  if (!g) return 'wrong';
  // Accept the full title, or the part before a subtitle ("Baahubali: The Beginning").
  const targets = Array.from(new Set([normalize(title), normalize(title.split(':')[0])])).filter(Boolean);
  let best = 0;
  for (const t of targets) {
    const d = levenshtein(g, t);
    const allowed = t.length >= 7 ? 1 : 0; // forgive one typo on longer titles
    if (d <= allowed) return 'correct';
    best = Math.max(best, 1 - d / Math.max(g.length, t.length));
  }
  return best >= 0.7 ? 'close' : 'wrong';
}
