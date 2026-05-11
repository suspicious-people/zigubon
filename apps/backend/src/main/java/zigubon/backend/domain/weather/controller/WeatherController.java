package zigubon.backend.domain.weather.controller;

import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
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
    @ModelAttribute WeatherLocationQuery query
  ) {
    return ApiResponse.success(resolveTodayWeather(query));
  }

  @GetMapping("/forecast")
  public ApiResponse<WeatherForecastResponse> getWeatherForecast(
    @ModelAttribute WeatherForecastQuery query
  ) {
    return ApiResponse.success(resolveWeatherForecast(query));
  }

  @GetMapping("/speech-summary")
  public ApiResponse<WeatherSpeechSummaryResponse> getWeatherSpeechSummary(
    @ModelAttribute WeatherLocationQuery query,
    @RequestHeader(value = "x-request-id", required = false) String requestId,
    @RequestHeader(value = "x-chatbot-trace-id", required = false) String traceId,
    @RequestHeader(value = "x-user-id", required = false) String userId
  ) {
    WeatherTodayResponse weather = resolveTodayWeather(query);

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

  private WeatherTodayResponse resolveTodayWeather(WeatherLocationQuery query) {
    if (query.city() != null && !query.city().isBlank()) {
      return weatherService.getTodayWeatherByCity(query.city());
    }

    if (query.latitude() == null || query.longitude() == null) {
      throw new ResponseStatusException(
        BAD_REQUEST,
        "city 또는 latitude/longitude 파라미터를 제공해 주세요."
      );
    }

    WeatherTodayResponse response = weatherService.getTodayWeatherByCoordinates(
      query.latitude(),
      query.longitude(),
      query.locationName(),
      query.country(),
      query.timezone()
    );

    weatherService.registerLocationAlias(
      query.searchQuery(),
      query.locationName(),
      query.country(),
      query.latitude(),
      query.longitude(),
      query.timezone()
    );
    return response;
  }

  private WeatherForecastResponse resolveWeatherForecast(WeatherForecastQuery query) {
    if (query.city() != null && !query.city().isBlank()) {
      return weatherService.getForecastWeatherByCity(
        query.city(),
        query.startDate(),
        query.endDate()
      );
    }

    if (query.latitude() == null || query.longitude() == null) {
      throw new ResponseStatusException(
        BAD_REQUEST,
        "city 또는 latitude/longitude 파라미터를 제공해 주세요."
      );
    }

    WeatherForecastResponse response = weatherService.getForecastWeatherByCoordinates(
      query.latitude(),
      query.longitude(),
      query.locationName(),
      query.country(),
      query.timezone(),
      query.startDate(),
      query.endDate()
    );

    weatherService.registerLocationAlias(
      query.searchQuery(),
      query.locationName(),
      query.country(),
      query.latitude(),
      query.longitude(),
      query.timezone()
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

  public static class WeatherLocationQuery {

    private String city;
    private Double latitude;
    private Double longitude;
    private String searchQuery;
    private String locationName;
    private String country;
    private String timezone;

    public String city() {
      return city;
    }

    public void setCity(String city) {
      this.city = city;
    }

    public Double latitude() {
      return latitude;
    }

    public void setLatitude(Double latitude) {
      this.latitude = latitude;
    }

    public Double longitude() {
      return longitude;
    }

    public void setLongitude(Double longitude) {
      this.longitude = longitude;
    }

    public String searchQuery() {
      return searchQuery;
    }

    public void setSearchQuery(String searchQuery) {
      this.searchQuery = searchQuery;
    }

    public String locationName() {
      return locationName;
    }

    public void setLocationName(String locationName) {
      this.locationName = locationName;
    }

    public String country() {
      return country;
    }

    public void setCountry(String country) {
      this.country = country;
    }

    public String timezone() {
      return timezone;
    }

    public void setTimezone(String timezone) {
      this.timezone = timezone;
    }
  }

  public static class WeatherForecastQuery extends WeatherLocationQuery {

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate startDate;
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
    private LocalDate endDate;

    public LocalDate startDate() {
      return startDate;
    }

    public void setStartDate(LocalDate startDate) {
      this.startDate = startDate;
    }

    public LocalDate endDate() {
      return endDate;
    }

    public void setEndDate(LocalDate endDate) {
      this.endDate = endDate;
    }
  }
}
