const CLAUSE_CONNECTOR_REGEX =
  /(.+?)\s+(?:그리고|그다음|그 다음|다음으로|이어서|또|and)\s+(.+)/i;

const VERB_CONNECTOR_FALLBACKS: Record<string, string> = {
  알려주고: "알려줘",
  보여주고: "보여줘",
  열어주고: "열어줘",
  설명해주고: "설명해줘",
  말해주고: "말해줘",
  찾아주고: "찾아줘",
};

const VERB_CONNECTOR_REGEX = new RegExp(
  `(.+?)\\s+(${Object.keys(VERB_CONNECTOR_FALLBACKS).join("|")})\\s+(.+)`,
  "i",
);

export function splitChatInputIntoIntentTexts(input: string) {
  const trimmedInput = input.trim();
  if (!trimmedInput) {
    return [];
  }

  const clauseConnectorMatch = trimmedInput.match(CLAUSE_CONNECTOR_REGEX);
  if (clauseConnectorMatch) {
    return [clauseConnectorMatch[1], clauseConnectorMatch[2]]
      .map((segment) => segment.trim())
      .filter(Boolean);
  }

  const verbConnectorMatch = trimmedInput.match(VERB_CONNECTOR_REGEX);
  if (verbConnectorMatch) {
    const connector = verbConnectorMatch[2].toLowerCase();
    const normalizedLeftVerb = VERB_CONNECTOR_FALLBACKS[connector];
    const leftSegment = `${verbConnectorMatch[1].trim()} ${normalizedLeftVerb}`;
    const rightSegment = verbConnectorMatch[3].trim();

    return [leftSegment, rightSegment].filter(Boolean);
  }

  return [trimmedInput];
}
