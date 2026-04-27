package zigubon.backend.domain.weather.dto.response;

public record WeatherLocationResponse(
  String name,
  String country,
  double latitude,
  double longitude,
  String timezone
) {}
