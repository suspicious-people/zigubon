package zigubon.backend.domain.ai.dto.request;

import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse;

public record AiWeatherQaRequest(
  String question,
  WeatherTodayResponse weather,
  WeatherTodayResponse comparisonWeather
) {
  public AiWeatherQaRequest {
    question = normalize(question);
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }
}
