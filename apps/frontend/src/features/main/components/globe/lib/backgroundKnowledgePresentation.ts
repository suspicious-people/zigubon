export type BackgroundStage = "배경" | "전개" | "현재 상황";

export type BackgroundKnowledgeBlock = {
  title: string | null;
  stage: BackgroundStage | null;
  body: string;
};

export const BACKGROUND_STAGES: readonly BackgroundStage[] = [
  "배경",
  "전개",
  "현재 상황",
];

const BACKGROUND_STAGE_PATTERN =
  /\s[-–—]\s*(배경|전개|현재 상황|기본 배경|발단|갈등\/문제 발생|상황 확대|최근 전개)$/;
const LEGACY_BACKGROUND_STAGE_PATTERN =
  /\s*\((배경|전개|현재 상황|기본 배경|발단|갈등\/문제 발생|상황 확대|최근 전개)\)\s*$/;

const STAGE_ALIASES: Record<string, BackgroundStage> = {
  배경: "배경",
  "기본 배경": "배경",
  발단: "전개",
  전개: "전개",
  "갈등/문제 발생": "전개",
  "상황 확대": "전개",
  "최근 전개": "현재 상황",
  "현재 상황": "현재 상황",
};

function normalizeStage(
  value: string | null | undefined,
): BackgroundStage | null {
  if (!value) return null;
  return STAGE_ALIASES[value.trim()] ?? null;
}

function splitBackgroundKnowledgeBlocks(value: string): string[][] {
  const lines = value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const blocks: string[][] = [];
  let currentBlock: string[] = [];

  for (const line of lines) {
    if (BACKGROUND_STAGE_PATTERN.test(line) && currentBlock.length > 0) {
      blocks.push(currentBlock);
      currentBlock = [line];
      continue;
    }

    currentBlock.push(line);
  }

  if (currentBlock.length > 0) {
    blocks.push(currentBlock);
  }

  if (blocks.length === 1 && !BACKGROUND_STAGE_PATTERN.test(blocks[0][0])) {
    return lines.length > 2
      ? Array.from({ length: Math.ceil(lines.length / 2) }, (_, index) =>
          lines.slice(index * 2, index * 2 + 2),
        )
      : blocks;
  }

  return blocks;
}

function limitSentences(value: string, limit = 2) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  const sentences = normalized.match(/[^.!?。！？]+[.!?。！？]?/g) ?? [
    normalized,
  ];
  return sentences
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, limit)
    .join(" ");
}

function normalizeBackgroundKnowledgeBlock(
  lines: string[],
): BackgroundKnowledgeBlock | null {
  if (lines.length === 0) return null;

  const titleMatch = lines[0].match(BACKGROUND_STAGE_PATTERN);
  const legacyBody = lines.slice(1).join(" ");
  const legacyStageMatch = legacyBody.match(LEGACY_BACKGROUND_STAGE_PATTERN);
  const stage = normalizeStage(titleMatch?.[1] ?? legacyStageMatch?.[1]);
  const title = titleMatch
    ? lines[0].replace(BACKGROUND_STAGE_PATTERN, "").trim()
    : lines[0];
  const body = legacyStageMatch
    ? legacyBody.replace(LEGACY_BACKGROUND_STAGE_PATTERN, "").trim()
    : legacyBody;

  if (lines.length === 1) {
    return {
      title: titleMatch ? title : null,
      stage,
      body: titleMatch ? "" : lines[0],
    };
  }

  return {
    title: title || null,
    stage,
    body,
  };
}

function mergeStageBlocks(blocks: BackgroundKnowledgeBlock[]) {
  const byStage = new Map<BackgroundStage, BackgroundKnowledgeBlock>();
  const unstructured: BackgroundKnowledgeBlock[] = [];

  for (const block of blocks) {
    if (!block.stage) {
      unstructured.push(block);
      continue;
    }

    const previous = byStage.get(block.stage);
    if (!previous) {
      byStage.set(block.stage, {
        ...block,
        body: limitSentences(block.body),
      });
      continue;
    }

    byStage.set(block.stage, {
      title: previous.title ?? block.title,
      stage: block.stage,
      body: limitSentences(`${previous.body} ${block.body}`),
    });
  }

  const stagedBlocks = BACKGROUND_STAGES.flatMap((stage) => {
    const block = byStage.get(stage);
    return block ? [block] : [];
  });

  return stagedBlocks.length > 0
    ? stagedBlocks
    : unstructured.map((block) => ({
        ...block,
        body: limitSentences(block.body || block.title || ""),
      }));
}

function isFallbackPlaceholderBody(value: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (!normalized) return false;

  return (
    /^관련 보도는 .+ 흐름을 배경으로 다루고 있어요\.?$/.test(normalized) ||
    /^보도에서는 .+ 내용을 중심으로 이 이슈가 전개되고 있어요\.?$/.test(
      normalized,
    ) ||
    /^현재는 .+ 부분을 중심으로 살펴볼 수 있어요\.?$/.test(normalized) ||
    /^.+이 이 사안을 이해하는 출발점으로 다뤄지고 있어요\.?$/.test(
      normalized,
    ) ||
    /^.+을 둘러싼 흐름이 주요 쟁점으로 언급되고 있어요\.?$/.test(normalized) ||
    /^현재는 .+과 관련된 상황을 차분히 살펴볼 필요가 있어요\.?$/.test(
      normalized,
    )
  );
}

function isFallbackPlaceholderBlock(block: BackgroundKnowledgeBlock) {
  return isFallbackPlaceholderBody(block.body);
}

export function parseBackgroundKnowledge(
  value: string,
): BackgroundKnowledgeBlock[] {
  const normalized = value.trim();
  if (!normalized) return [];

  const parsedBlocks = splitBackgroundKnowledgeBlocks(normalized)
    .map(normalizeBackgroundKnowledgeBlock)
    .filter((block): block is BackgroundKnowledgeBlock => block !== null);

  return mergeStageBlocks(parsedBlocks).filter(
    (block) =>
      Boolean(block.title || block.body) && !isFallbackPlaceholderBlock(block),
  );
}
