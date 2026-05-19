import { describe, expect, it } from "vitest";
import { parseBackgroundKnowledge } from "@/features/main/components/globe/lib/backgroundKnowledgePresentation";

describe("backgroundKnowledgePresentation", () => {
  it("현재 3단계 배경지식 형식을 순서대로 파싱한다", () => {
    const blocks = parseBackgroundKnowledge(
      [
        "수출 회복의 배경 - 배경",
        "AI 서버 수요가 늘면서 반도체 수출 흐름이 주목받고 있어요.",
        "",
        "보도에서 드러난 전개 - 전개",
        "관련 기사들은 수출 지표 개선과 기업 실적 기대를 함께 다뤄요.",
        "",
        "지금 확인되는 상황 - 현재 상황",
        "현재는 수요 지속 여부가 핵심 쟁점으로 보입니다.",
      ].join("\n"),
    );

    expect(blocks).toHaveLength(3);
    expect(blocks.map((block) => block.stage)).toEqual([
      "배경",
      "전개",
      "현재 상황",
    ]);
    expect(blocks[0]?.title).toBe("수출 회복의 배경");
  });

  it("기존 5단계 배경지식 형식을 현재 3단계로 병합한다", () => {
    const blocks = parseBackgroundKnowledge(
      [
        "산업 구조 - 기본 배경",
        "반도체 수출은 AI 서버 수요와 연결되어 있어요.",
        "",
        "수요 변화 - 발단",
        "최근 수요 증가가 보도에서 언급됐어요.",
        "",
        "가격 부담 - 갈등/문제 발생",
        "공급과 가격 부담도 함께 다뤄졌어요.",
        "",
        "시장 확대 - 상황 확대",
        "여러 기업 실적 기대가 이어졌어요.",
        "",
        "최근 보도 - 최근 전개",
        "현재는 수요가 이어질지가 쟁점이에요.",
      ].join("\n"),
    );

    expect(blocks).toHaveLength(3);
    expect(blocks.map((block) => block.stage)).toEqual([
      "배경",
      "전개",
      "현재 상황",
    ]);
    expect(blocks[1]?.body).toContain("최근 수요 증가");
    expect(blocks[1]?.body).toContain("공급과 가격 부담");
  });

  it("extractive fallback의 템플릿 배경 문구는 표시하지 않는다", () => {
    const blocks = parseBackgroundKnowledge(
      [
        "일본 '조종 인형' 범죄 조직이 주목받은 배경 - 배경",
        "관련 보도는 현재는 일본 '조종 인형' 범죄 조직과 관련된 상황을 차분히 살펴볼 필요가 있어요 흐름을 배경으로 다루고 있어요.",
        "",
        "일본 '조종 인형' 범죄 조직을 둘러싼 전개 - 전개",
        "보도에서는 일본 '조종 인형' 범죄 조직 내용을 중심으로 이 이슈가 전개되고 있어요.",
        "",
        "일본 '조종 인형' 범죄 조직의 현재 쟁점 - 현재 상황",
        "현재는 현재는 일본 '조종 인형' 범죄 조직과 관련된 상황을 차분히 살펴볼 필요가 있어요 부분을 중심으로 살펴볼 수 있어요.",
      ].join("\n"),
    );

    expect(blocks).toHaveLength(0);
  });
});
