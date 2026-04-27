package zigubon.backend.domain.weather.controller;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.weather.dto.response.WeatherLocationResponse;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse;
import zigubon.backend.domain.weather.service.WeatherService;
import zigubon.backend.global.dto.ApiResponse;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

@RestController
@RequestMapping("/api/weather")
public class WeatherController {

  private final WeatherService weatherService;

  public WeatherController(WeatherService weatherService) {
    this.weatherService = weatherService;
  }

  @GetMapping("/search")
  public ApiResponse<List<WeatherLocationResponse>> searchLocations(
    @RequestParam("query") String query
  ) {
    return ApiResponse.success(weatherService.searchLocations(query));
  }

  @GetMapping("/resolve")
  public ApiResponse<WeatherLocationResponse> resolveLocation(
    @RequestParam("query") String query
  ) {
    return ApiResponse.success(weatherService.resolveAliasLocation(query));
  }

  @GetMapping("/today")
  public ApiResponse<WeatherTodayResponse> getTodayWeather(
    @RequestParam(value = "city", required = false) String city,
    @RequestParam(value = "latitude", required = false) Double latitude,
    @RequestParam(value = "longitude", required = false) Double longitude,
    @RequestParam(value = "searchQuery", required = false) String searchQuery,
    @RequestParam(value = "locationName", required = false) String locationName,
    @RequestParam(value = "country", required = false) String country,
    @RequestParam(value = "timezone", required = false) String timezone
  ) {
    if (city != null && !city.isBlank()) {
      return ApiResponse.success(weatherService.getTodayWeatherByCity(city));
    }

    if (latitude == null || longitude == null) {
      throw new ResponseStatusException(
        BAD_REQUEST,
        "city 또는 latitude/longitude 파라미터를 제공해 주세요."
      );
    }

    WeatherTodayResponse response = weatherService.getTodayWeatherByCoordinates(
      latitude,
      longitude,
      locationName,
      country,
      timezone
    );

    weatherService.registerLocationAlias(
      searchQuery,
      locationName,
      country,
      latitude,
      longitude,
      timezone
    );
    return ApiResponse.success(response);
  }
}
