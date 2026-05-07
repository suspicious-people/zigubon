import { disassemble } from "es-hangul";

const TYPO_MAP: Record<string, string> = {
  쨰: "째",
};

const LOOKUP_STOPWORD_REGEX =
  /(이슈|뉴스|문제|사건|상황|목록|브리핑|현황|정보|보여줘|보여|열어줘|열어|알려줘|알려|설명해줘|설명|자세히|확인해줘|확인|좀|주세요|줘)/g;
const TRAILING_PARTICLE_REGEX =
  /(은|는|이|가|을|를|의|에|에서|으로|로|와|과|도|만|관련|대한|에대한)+$/;
const CONNECTOR_REGEX = /(그리고|하고|및|랑|,|\/|&|\band\b)/gi;

export function normalizeKoreanTypos(input: string) {
  let result = input;

  for (const [wrong, right] of Object.entries(TYPO_MAP)) {
    result = result.replaceAll(wrong, right);
  }

  return result;
}

export function normalizeForLookup(input: string) {
  return normalizeKoreanTypos(input).toLowerCase().replace(/\s+/g, " ").trim();
}

export function normalizeCompact(input: string) {
  return normalizeForLookup(input).replace(/[^0-9a-z가-힣]/g, "");
}

export function stripTrailingParticles(input: string) {
  return input.replace(TRAILING_PARTICLE_REGEX, "");
}

export function normalizeCountryLookupText(input: string) {
  return normalizeForLookup(input)
    .replace(CONNECTOR_REGEX, " ")
    .replace(LOOKUP_STOPWORD_REGEX, " ")
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeForFuzzy(input: string) {
  return disassemble(normalizeCompact(stripTrailingParticles(input)));
}
