const VOICE_WAKE_PHRASES = [
  "하이보니",
  "하이버니",
  "아이보니",
  "아이버니",
  "헬로우보니",
  "헬로보니",
  "헬로우버니",
  "헬로버니",
  "헤이보니",
  "헤이버니",
  "해이보니",
  "해이버니",
  "하이보닝",
  "아이보닝",
];

const VOICE_CLOSE_PHRASES = [
  "굿바이보니",
  "굿바이버니",
  "바이보니",
  "바이버니",
  "아이보리",
  "바보",
];

export function normalizeVoiceCommand(input: string) {
  return input
    .replace(/\s+/g, "")
    .replace(/[?!.,~]/g, "")
    .trim();
}

function getEditDistance(left: string, right: string) {
  const rowCount = left.length + 1;
  const columnCount = right.length + 1;
  const matrix = Array.from({ length: rowCount }, () =>
    Array<number>(columnCount).fill(0),
  );

  for (let row = 0; row < rowCount; row += 1) {
    matrix[row][0] = row;
  }

  for (let column = 0; column < columnCount; column += 1) {
    matrix[0][column] = column;
  }

  for (let row = 1; row < rowCount; row += 1) {
    for (let column = 1; column < columnCount; column += 1) {
      const substitutionCost = left[row - 1] === right[column - 1] ? 0 : 1;
      matrix[row][column] = Math.min(
        matrix[row - 1][column] + 1,
        matrix[row][column - 1] + 1,
        matrix[row - 1][column - 1] + substitutionCost,
      );
    }
  }

  return matrix[left.length][right.length];
}

function matchesVoicePhrase(
  normalizedInput: string,
  phrases: string[],
  maxDistance: number,
) {
  if (!normalizedInput) {
    return false;
  }

  if (phrases.some((phrase) => normalizedInput.includes(phrase))) {
    return true;
  }

  return phrases.some((phrase) => {
    if (Math.abs(normalizedInput.length - phrase.length) > maxDistance) {
      return false;
    }

    return getEditDistance(normalizedInput, phrase) <= maxDistance;
  });
}

function matchesExactVoicePhrase(normalizedInput: string, phrases: string[]) {
  if (!normalizedInput) {
    return false;
  }

  return phrases.some((phrase) => normalizedInput.includes(phrase));
}

export function isVoiceWakeCommand(normalizedInput: string) {
  return matchesVoicePhrase(normalizedInput, VOICE_WAKE_PHRASES, 2);
}

export function isVoiceCloseCommand(normalizedInput: string) {
  return matchesExactVoicePhrase(normalizedInput, VOICE_CLOSE_PHRASES);
}

export function playVoiceModeSound(src: string, volume = 0.8) {
  if (typeof window === "undefined") {
    return;
  }

  const audio = new Audio(src);
  audio.volume = volume;
  void audio.play().catch(() => {
    // Ignore playback failures caused by browser autoplay restrictions.
  });
}
