package zigubon.backend.domain.ai.dto.response;

public record AiWeatherQaResponse(
  String answerText,
  String speechText,
  String source
) {}
