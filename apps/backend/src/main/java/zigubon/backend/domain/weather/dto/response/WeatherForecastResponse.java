package zigubon.backend.domain.weather.dto.response;

import java.util.List;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.CurrentWeather;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.HourlyForecast;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.SunTimes;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.TodayTemperature;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.WeatherStatus;

public record WeatherForecastResponse(
  WeatherLocationResponse location,
  CurrentWeather current,
  List<DailyForecast> dailyForecast,
  List<HourlyForecast> hourlyForecast
) {
  public record DailyForecast(
    String date,
    TodayTemperature temperature,
    WeatherStatus weather,
    double precipitationProbability,
    SunTimes sunTimes
  ) {}
}
