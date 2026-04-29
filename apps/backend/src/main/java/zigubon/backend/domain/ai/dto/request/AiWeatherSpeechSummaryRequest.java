package zigubon.backend.domain.ai.dto.request;

import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse;

public record AiWeatherSpeechSummaryRequest(WeatherTodayResponse weather) {}
