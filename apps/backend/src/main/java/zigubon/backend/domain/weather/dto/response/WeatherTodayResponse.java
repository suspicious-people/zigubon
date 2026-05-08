package zigubon.backend.domain.weather.dto.response;

import java.util.List;

public record WeatherTodayResponse(
  WeatherLocationResponse location,
  CurrentWeather current,
  TodayTemperature temperature,
  WeatherStatus weather,
  double precipitationProbability,
  double humidity,
  double precipitation,
  double uvIndex,
  double visibility,
  double windSpeed,
  SunTimes sunTimes,
  List<HourlyForecast> hourlyForecast
) {
  public record CurrentWeather(
    double temperature,
    double apparentTemperature,
    String observedAt
  ) {}

  public record TodayTemperature(double max, double min) {}

  public record WeatherStatus(int code, String key, String label, String icon) {}

  public record SunTimes(String sunrise, String sunset) {}

  public record HourlyForecast(
    String time,
    double temperature,
    double precipitationProbability,
    double precipitation,
    WeatherStatus weather
  ) {}
}
