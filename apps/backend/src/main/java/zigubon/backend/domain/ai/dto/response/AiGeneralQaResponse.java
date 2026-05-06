package zigubon.backend.domain.ai.dto.response;

public record AiGeneralQaResponse(
  String answerText,
  String speechText,
  String source
) {}
