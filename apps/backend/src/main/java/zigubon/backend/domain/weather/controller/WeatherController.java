package zigubon.backend.domain.weather.controller;

import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.service.AiGatewayService;
import zigubon.backend.domain.weather.dto.response.WeatherForecastResponse;
import zigubon.backend.domain.weather.dto.response.WeatherLocationResponse;
import zigubon.backend.domain.weather.dto.response.WeatherSpeechSummaryResponse;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse;
import zigubon.backend.domain.weather.service.WeatherService;
import zigubon.backend.global.dto.ApiResponse;
import zigubon.backend.global.exception.BusinessException;

import static org.springframework.http.HttpStatus.BAD_REQUEST;

@RestController
@RequestMapping("/api/weather")
public class WeatherController {

  private final WeatherService weatherService;
  private final AiGatewayService aiGatewayService;

  public WeatherController(
    WeatherService weatherService,
    AiGatewayService aiGatewayService
  ) {
    this.weatherService = weatherService;
    this.aiGatewayService = aiGatewayService;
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
    return ApiResponse.success(
      resolveTodayWeather(
        city,
        latitude,
        longitude,
        searchQuery,
        locationName,
        country,
        timezone
      )
    );
  }

  @GetMapping("/forecast")
  public ApiResponse<WeatherForecastResponse> getWeatherForecast(
    @RequestParam(value = "city", required = false) String city,
    @RequestParam(value = "latitude", required = false) Double latitude,
    @RequestParam(value = "longitude", required = false) Double longitude,
    @RequestParam(value = "searchQuery", required = false) String searchQuery,
    @RequestParam(value = "locationName", required = false) String locationName,
    @RequestParam(value = "country", required = false) String country,
    @RequestParam(value = "timezone", required = false) String timezone,
    @RequestParam(value = "startDate", required = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate startDate,
    @RequestParam(value = "endDate", required = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    LocalDate endDate
  ) {
    return ApiResponse.success(
      resolveWeatherForecast(
        city,
        latitude,
        longitude,
        searchQuery,
        locationName,
        country,
        timezone,
        startDate,
        endDate
      )
    );
  }

  @GetMapping("/speech-summary")
  public ApiResponse<WeatherSpeechSummaryResponse> getWeatherSpeechSummary(
    @RequestParam(value = "city", required = false) String city,
    @RequestParam(value = "latitude", required = false) Double latitude,
    @RequestParam(value = "longitude", required = false) Double longitude,
    @RequestParam(value = "searchQuery", required = false) String searchQuery,
    @RequestParam(value = "locationName", required = false) String locationName,
    @RequestParam(value = "country", required = false) String country,
    @RequestParam(value = "timezone", required = false) String timezone,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    @RequestHeader(value = "x-user-id", required = false) String userId
  ) {
    WeatherTodayResponse weather = resolveTodayWeather(
      city,
      latitude,
      longitude,
      searchQuery,
      locationName,
      country,
      timezone
    );

    String fallbackSpeechText = buildFallbackWeatherSpeechText(weather);
    String speechText = fallbackSpeechText;
    try {
      String aiSpeechText = aiGatewayService
        .summarizeWeatherSpeech(weather, requestId, traceId, userId)
        .speechText();
      if (aiSpeechText != null && !aiSpeechText.isBlank()) {
        speechText = aiSpeechText.trim();
      }
    } catch (BusinessException ignored) {
      // 날씨 화면은 정상 표시하고, 음성 설명만 기본 문장으로 대체합니다.
    }

    return ApiResponse.success(
      new WeatherSpeechSummaryResponse(speechText)
    );
  }

  private WeatherTodayResponse resolveTodayWeather(
    String city,
    Double latitude,
    Double longitude,
    String searchQuery,
    String locationName,
    String country,
    String timezone
  ) {
    if (city != null && !city.isBlank()) {
      return weatherService.getTodayWeatherByCity(city);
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
    return response;
  }

  private WeatherForecastResponse resolveWeatherForecast(
    String city,
    Double latitude,
    Double longitude,
    String searchQuery,
    String locationName,
    String country,
    String timezone,
    LocalDate startDate,
    LocalDate endDate
  ) {
    if (city != null && !city.isBlank()) {
      return weatherService.getForecastWeatherByCity(city, startDate, endDate);
    }

    if (latitude == null || longitude == null) {
      throw new ResponseStatusException(
        BAD_REQUEST,
        "city 또는 latitude/longitude 파라미터를 제공해 주세요."
      );
    }

    WeatherForecastResponse response = weatherService.getForecastWeatherByCoordinates(
      latitude,
      longitude,
      locationName,
      country,
      timezone,
      startDate,
      endDate
    );

    weatherService.registerLocationAlias(
      searchQuery,
      locationName,
      country,
      latitude,
      longitude,
      timezone
    );
    return response;
  }

  private String buildFallbackWeatherSpeechText(WeatherTodayResponse weather) {
    if (weather == null || weather.location() == null) {
      return "오늘 날씨 정보를 확인했습니다.";
    }

    String location = weather.location().name() != null &&
      !weather.location().name().isBlank()
      ? weather.location().name()
      : weather.location().country();
    if (location == null || location.isBlank()) {
      location = "해당 지역";
    }

    return "%s의 오늘 날씨 정보를 확인했습니다.".formatted(location);
  }
}
