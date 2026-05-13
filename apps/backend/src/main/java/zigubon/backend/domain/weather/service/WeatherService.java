package zigubon.backend.domain.weather.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.*;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;
import zigubon.backend.domain.weather.dto.response.WeatherForecastResponse;
import zigubon.backend.domain.weather.dto.response.WeatherForecastResponse.DailyForecast;
import zigubon.backend.domain.weather.dto.response.WeatherLocationResponse;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.CurrentWeather;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.HourlyForecast;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.SunTimes;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.TodayTemperature;
import zigubon.backend.domain.weather.dto.response.WeatherTodayResponse.WeatherStatus;
import zigubon.backend.domain.weather.entity.WeatherLocationAlias;
import zigubon.backend.domain.weather.repository.WeatherLocationAliasRepository;

import static org.springframework.http.HttpStatus.BAD_GATEWAY;
import static org.springframework.http.HttpStatus.BAD_REQUEST;
import static org.springframework.http.HttpStatus.NOT_FOUND;

@Service
public class WeatherService {

  private static final String GEO_CACHE_KEY_PREFIX = "weather:geo:v1:";
  private static final String TODAY_CACHE_KEY_PREFIX = "weather:today:v2:";
  private static final String FORECAST_CACHE_KEY_PREFIX = "weather:forecast:v2:";
  private static final String ALIAS_SOURCE_SELECTION = "user_selection";
  private static final String QUERY_API_KEY = "apikey";

  private final RestClient restClient;
  private final ObjectMapper objectMapper;
  private final StringRedisTemplate redisTemplate;
  private final WeatherLocationAliasRepository weatherLocationAliasRepository;
  private final String geocodingBaseUrl;
  private final String forecastBaseUrl;
  private final String openMeteoApiKey;
  private final int geocodingMaxResultCount;
  private final long geocodingCacheTtlSeconds;
  private final long todayCacheTtlSeconds;

  public WeatherService(
    RestClient.Builder restClientBuilder,
    ObjectMapper objectMapper,
    StringRedisTemplate redisTemplate,
    WeatherLocationAliasRepository weatherLocationAliasRepository,
    @Value("${app.weather.geocoding-base-url:https://geocoding-api.open-meteo.com}") String geocodingBaseUrl,
    @Value("${app.weather.forecast-base-url:https://api.open-meteo.com}") String forecastBaseUrl,
    @Value("${app.weather.open-meteo-api-key:}") String openMeteoApiKey,
    @Value("${app.weather.geocoding-max-result-count:8}") int geocodingMaxResultCount,
    @Value("${app.weather.geocoding-cache-ttl-seconds:43200}") long geocodingCacheTtlSeconds,
    @Value("${app.weather.today-cache-ttl-seconds:1200}") long todayCacheTtlSeconds
  ) {
    this.restClient = restClientBuilder.build();
    this.objectMapper = objectMapper;
    this.redisTemplate = redisTemplate;
    this.weatherLocationAliasRepository = weatherLocationAliasRepository;
    this.geocodingBaseUrl = stripTrailingSlash(geocodingBaseUrl);
    this.forecastBaseUrl = stripTrailingSlash(forecastBaseUrl);
    this.openMeteoApiKey = openMeteoApiKey;
    this.geocodingMaxResultCount = Math.max(1, geocodingMaxResultCount);
    this.geocodingCacheTtlSeconds = Math.max(60, geocodingCacheTtlSeconds);
    this.todayCacheTtlSeconds = Math.max(60, todayCacheTtlSeconds);
  }

  public List<WeatherLocationResponse> searchLocations(String query) {
    String normalizedQuery = normalizeQuery(query);
    if (normalizedQuery.isBlank()) {
      throw new ResponseStatusException(BAD_REQUEST, "지역명(query)을 입력해 주세요.");
    }

    List<WeatherLocationResponse> aliasResults = searchLocationsFromAlias(
      normalizedQuery,
      geocodingMaxResultCount
    );
    if (!aliasResults.isEmpty()) {
      return aliasResults;
    }

    String cacheKey = buildGeocodingCacheKey(normalizedQuery);
    Optional<List<WeatherLocationResponse>> cached = getCachedLocations(cacheKey);
    if (cached.isPresent()) {
      return cached.get();
    }

    OpenMeteoGeocodingResponse response;
    try {
      UriComponentsBuilder geocodingUriBuilder = UriComponentsBuilder
        .fromUriString(geocodingBaseUrl)
        .path("/v1/search")
        .queryParam("name", normalizedQuery)
        .queryParam("count", geocodingMaxResultCount)
        .queryParam("language", "ko")
        .queryParam("format", "json");
      if (!openMeteoApiKey.isBlank()) {
        geocodingUriBuilder.queryParam(QUERY_API_KEY, openMeteoApiKey);
      }

      response = restClient
        .get()
        .uri(geocodingUriBuilder.build().encode().toUri())
        .retrieve()
        .body(OpenMeteoGeocodingResponse.class);
    } catch (Exception e) {
      throw new ResponseStatusException(
        BAD_GATEWAY,
        "외부 날씨 지역 검색 API 호출에 실패했습니다.",
        e
      );
    }

    if (response == null || response.results() == null) {
      return List.of();
    }

    List<WeatherLocationResponse> results = response
      .results()
      .stream()
      .filter(this::isValidLocationResult)
      .map(item ->
        new WeatherLocationResponse(
          trimToNull(item.name()),
          trimToNull(item.country()),
          item.latitude(),
          item.longitude(),
          trimToNull(item.timezone())
        )
      )
      .sorted(Comparator.comparing(location ->
        "%s|%s".formatted(
            Objects.toString(location.country(), ""),
            Objects.toString(location.name(), "")
          )
      ))
      .toList();

    saveCache(cacheKey, results, geocodingCacheTtlSeconds);
    return results;
  }

  public WeatherLocationResponse resolveAliasLocation(String query) {
    String normalizedQuery = normalizeQuery(query);
    if (normalizedQuery.isBlank()) {
      throw new ResponseStatusException(BAD_REQUEST, "지역명(query)을 입력해 주세요.");
    }

    String normalizedAlias = normalizeAlias(normalizedQuery);
    return weatherLocationAliasRepository
      .findFirstByNormalizedAliasOrderByHitCountDescUpdatedAtDesc(normalizedAlias)
      .map(alias ->
        new WeatherLocationResponse(
          trimToNull(alias.getCityName()),
          trimToNull(alias.getCountryName()),
          alias.getLatitude(),
          alias.getLongitude(),
          trimToNull(alias.getTimezone())
        )
      )
      .orElse(null);
  }

  public WeatherTodayResponse getTodayWeatherByCity(String city) {
    String normalizedCity = normalizeQuery(city);
    if (normalizedCity.isBlank()) {
      throw new ResponseStatusException(BAD_REQUEST, "도시명(city)을 입력해 주세요.");
    }

    List<WeatherLocationResponse> locations = searchLocations(normalizedCity);
    if (locations.isEmpty()) {
      throw new ResponseStatusException(NOT_FOUND, "해당 도시의 검색 결과가 없습니다.");
    }

    WeatherLocationResponse primary = locations.get(0);
    saveAliasMappings(
      normalizedCity,
      primary.name(),
      primary.country(),
      primary.latitude(),
      primary.longitude(),
      primary.timezone()
    );
    return getTodayWeatherByCoordinates(
      primary.latitude(),
      primary.longitude(),
      primary.name(),
      primary.country(),
      primary.timezone()
    );
  }

  public WeatherTodayResponse getTodayWeatherByCoordinates(
    double latitude,
    double longitude,
    String locationName,
    String country,
    String timezoneHint
  ) {
    validateCoordinates(latitude, longitude);
    String cacheKey = buildTodayCacheKey(latitude, longitude);

    WeatherTodayResponse cached = getCachedToday(cacheKey);
    if (isValidTodayCache(cached)) {
      return overrideLocationMeta(cached, locationName, country, timezoneHint);
    }
    if (cached != null) {
      redisTemplate.delete(cacheKey);
    }

    OpenMeteoForecastResponse response;
    try {
      UriComponentsBuilder forecastUriBuilder = UriComponentsBuilder
        .fromUriString(forecastBaseUrl)
        .path("/v1/forecast")
        .queryParam("latitude", latitude)
        .queryParam("longitude", longitude)
        .queryParam(
          "current",
          "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,uv_index,visibility,weather_code,wind_speed_10m"
        )
        .queryParam(
          "daily",
          "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset"
        )
        .queryParam(
          "hourly",
          "temperature_2m,precipitation_probability,precipitation,weather_code"
        )
        .queryParam("forecast_days", 2)
        .queryParam("timezone", "auto");
      if (!openMeteoApiKey.isBlank()) {
        forecastUriBuilder.queryParam(QUERY_API_KEY, openMeteoApiKey);
      }

      response = restClient
        .get()
        .uri(forecastUriBuilder.build().encode().toUri())
        .retrieve()
        .body(OpenMeteoForecastResponse.class);
    } catch (Exception e) {
      throw new ResponseStatusException(
        BAD_GATEWAY,
        "외부 오늘 날씨 API 호출에 실패했습니다.",
        e
      );
    }

    if (response == null || response.current() == null || response.daily() == null) {
      throw new ResponseStatusException(
        BAD_GATEWAY,
        "외부 날씨 응답 형식이 올바르지 않습니다."
      );
    }

    Double dailyMax = getFirstOrNull(response.daily().temperature2mMax());
    Double dailyMin = getFirstOrNull(response.daily().temperature2mMin());
    Double precipitationProbability = getFirstOrNull(
      response.daily().precipitationProbabilityMax()
    );
    if (dailyMax == null || dailyMin == null) {
      throw new ResponseStatusException(
        BAD_GATEWAY,
        "오늘 최고/최저 기온 데이터가 누락되었습니다."
      );
    }

    WeatherStatus weatherStatus = mapWeatherStatus(response.current().weatherCode());
    String sunrise = getFirstTextOrNull(response.daily().sunrise());
    String sunset = getFirstTextOrNull(response.daily().sunset());
    List<HourlyForecast> hourlyForecast = buildHourlyForecast(
      response.current().time(),
      response.hourly()
    );
    String timezone = trimToNull(response.timezone());
    WeatherTodayResponse normalized = new WeatherTodayResponse(
      new WeatherLocationResponse(
        trimToNull(locationName),
        trimToNull(country),
        round(latitude),
        round(longitude),
        timezone != null ? timezone : trimToNull(timezoneHint)
      ),
      new CurrentWeather(
        round(Objects.requireNonNullElse(response.current().temperature2m(), 0.0)),
        round(Objects.requireNonNullElse(response.current().apparentTemperature(), 0.0)),
        trimToNull(response.current().time())
      ),
      new TodayTemperature(round(dailyMax), round(dailyMin)),
      weatherStatus,
      round(Objects.requireNonNullElse(precipitationProbability, 0.0)),
      round(Objects.requireNonNullElse(response.current().relativeHumidity2m(), 0.0)),
      round(Objects.requireNonNullElse(response.current().precipitation(), 0.0)),
      round(Objects.requireNonNullElse(response.current().uvIndex(), 0.0)),
      round(Objects.requireNonNullElse(response.current().visibility(), 0.0)),
      round(Objects.requireNonNullElse(response.current().windSpeed10m(), 0.0)),
      new SunTimes(trimToNull(sunrise), trimToNull(sunset)),
      hourlyForecast
    );

    saveCache(cacheKey, normalized, todayCacheTtlSeconds);
    return normalized;
  }

  public WeatherForecastResponse getForecastWeatherByCity(
    String city,
    LocalDate startDate,
    LocalDate endDate
  ) {
    String normalizedCity = normalizeQuery(city);
    if (normalizedCity.isBlank()) {
      throw new ResponseStatusException(BAD_REQUEST, "도시명(city)을 입력해 주세요.");
    }

    List<WeatherLocationResponse> locations = searchLocations(normalizedCity);
    if (locations.isEmpty()) {
      throw new ResponseStatusException(NOT_FOUND, "해당 도시의 검색 결과가 없습니다.");
    }

    WeatherLocationResponse primary = locations.get(0);
    saveAliasMappings(
      normalizedCity,
      primary.name(),
      primary.country(),
      primary.latitude(),
      primary.longitude(),
      primary.timezone()
    );
    return getForecastWeatherByCoordinates(
      primary.latitude(),
      primary.longitude(),
      primary.name(),
      primary.country(),
      primary.timezone(),
      startDate,
      endDate
    );
  }

  public WeatherForecastResponse getForecastWeatherByCoordinates(
    double latitude,
    double longitude,
    String locationName,
    String country,
    String timezoneHint,
    LocalDate startDate,
    LocalDate endDate
  ) {
    validateCoordinates(latitude, longitude);
    DateRange dateRange = resolveForecastDateRange(startDate, endDate);
    String cacheKey = buildForecastCacheKey(latitude, longitude, dateRange);

    WeatherForecastResponse cached = getCachedForecast(cacheKey);
    if (isValidForecastCache(cached)) {
      return overrideForecastLocationMeta(cached, locationName, country, timezoneHint);
    }
    if (cached != null) {
      redisTemplate.delete(cacheKey);
    }

    OpenMeteoForecastResponse response;
    try {
      UriComponentsBuilder forecastUriBuilder = UriComponentsBuilder
        .fromUriString(forecastBaseUrl)
        .path("/v1/forecast")
        .queryParam("latitude", latitude)
        .queryParam("longitude", longitude)
        .queryParam(
          "current",
          "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,uv_index,visibility,weather_code,wind_speed_10m"
        )
        .queryParam(
          "daily",
          "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset"
        )
        .queryParam(
          "hourly",
          "temperature_2m,precipitation_probability,precipitation,weather_code"
        )
        .queryParam("start_date", dateRange.startDate())
        .queryParam("end_date", dateRange.endDate())
        .queryParam("timezone", "auto");
      if (!openMeteoApiKey.isBlank()) {
        forecastUriBuilder.queryParam(QUERY_API_KEY, openMeteoApiKey);
      }

      response = restClient
        .get()
        .uri(forecastUriBuilder.build().encode().toUri())
        .retrieve()
        .body(OpenMeteoForecastResponse.class);
    } catch (Exception e) {
      throw new ResponseStatusException(
        BAD_GATEWAY,
        "외부 날씨 예보 API 호출에 실패했습니다.",
        e
      );
    }

    if (response == null || response.current() == null || response.daily() == null) {
      throw new ResponseStatusException(
        BAD_GATEWAY,
        "외부 날씨 응답 형식이 올바르지 않습니다."
      );
    }

    String timezone = trimToNull(response.timezone());
    WeatherForecastResponse normalized = new WeatherForecastResponse(
      new WeatherLocationResponse(
        trimToNull(locationName),
        trimToNull(country),
        round(latitude),
        round(longitude),
        timezone != null ? timezone : trimToNull(timezoneHint)
      ),
      new CurrentWeather(
        round(Objects.requireNonNullElse(response.current().temperature2m(), 0.0)),
        round(Objects.requireNonNullElse(response.current().apparentTemperature(), 0.0)),
        trimToNull(response.current().time())
      ),
      buildDailyForecast(response.daily()),
      buildHourlyForecastForRange(response.hourly())
    );

    saveCache(cacheKey, normalized, todayCacheTtlSeconds);
    return normalized;
  }

  public void registerLocationAlias(
    String searchQuery,
    String locationName,
    String country,
    double latitude,
    double longitude,
    String timezone
  ) {
    saveAliasMappings(
      searchQuery,
      locationName,
      country,
      latitude,
      longitude,
      timezone
    );
  }

  private WeatherTodayResponse overrideLocationMeta(
    WeatherTodayResponse cached,
    String locationName,
    String country,
    String timezoneHint
  ) {
    WeatherLocationResponse location = cached.location();
    if (location == null) {
      return cached;
    }

    WeatherLocationResponse resolvedLocation = new WeatherLocationResponse(
      firstNonBlank(locationName, location.name()),
      firstNonBlank(country, location.country()),
      location.latitude(),
      location.longitude(),
      firstNonBlank(timezoneHint, location.timezone())
    );
    return new WeatherTodayResponse(
      resolvedLocation,
      cached.current(),
      cached.temperature(),
      cached.weather(),
      cached.precipitationProbability(),
      cached.humidity(),
      cached.precipitation(),
      cached.uvIndex(),
      cached.visibility(),
      cached.windSpeed(),
      cached.sunTimes(),
      cached.hourlyForecast()
    );
  }

  private WeatherForecastResponse overrideForecastLocationMeta(
    WeatherForecastResponse cached,
    String locationName,
    String country,
    String timezoneHint
  ) {
    WeatherLocationResponse location = cached.location();
    if (location == null) {
      return cached;
    }

    WeatherLocationResponse resolvedLocation = new WeatherLocationResponse(
      firstNonBlank(locationName, location.name()),
      firstNonBlank(country, location.country()),
      location.latitude(),
      location.longitude(),
      firstNonBlank(timezoneHint, location.timezone())
    );
    return new WeatherForecastResponse(
      resolvedLocation,
      cached.current(),
      cached.dailyForecast(),
      cached.hourlyForecast()
    );
  }

  private Optional<List<WeatherLocationResponse>> getCachedLocations(String key) {
    try {
      String payload = redisTemplate.opsForValue().get(key);
      if (payload == null || payload.isBlank()) {
        return Optional.empty();
      }
      List<WeatherLocationResponse> result = objectMapper.readValue(
        payload,
        new TypeReference<ArrayList<WeatherLocationResponse>>() {}
      );
      return Optional.ofNullable(result);
    } catch (Exception ignored) {
      return Optional.empty();
    }
  }

  private WeatherTodayResponse getCachedToday(String key) {
    try {
      String payload = redisTemplate.opsForValue().get(key);
      if (payload == null || payload.isBlank()) {
        return null;
      }
      return objectMapper.readValue(payload, WeatherTodayResponse.class);
    } catch (Exception ignored) {
      return null;
    }
  }

  private WeatherForecastResponse getCachedForecast(String key) {
    try {
      String payload = redisTemplate.opsForValue().get(key);
      if (payload == null || payload.isBlank()) {
        return null;
      }
      return objectMapper.readValue(payload, WeatherForecastResponse.class);
    } catch (Exception ignored) {
      return null;
    }
  }

  private void saveCache(String key, Object value, long ttlSeconds) {
    try {
      redisTemplate
        .opsForValue()
        .set(
          key,
          objectMapper.writeValueAsString(value),
          Duration.ofSeconds(Math.max(1, ttlSeconds))
        );
    } catch (Exception ignored) {
      // Redis 연결 문제는 조회 기능 전체 실패로 보지 않고 외부 API 결과만 응답합니다.
    }
  }

  private String buildGeocodingCacheKey(String query) {
    return GEO_CACHE_KEY_PREFIX +
    URLEncoder.encode(query.toLowerCase(Locale.ROOT), StandardCharsets.UTF_8);
  }

  private String buildTodayCacheKey(double latitude, double longitude) {
    return TODAY_CACHE_KEY_PREFIX + toCoordinateKey(latitude) + ":" + toCoordinateKey(longitude);
  }

  private String buildForecastCacheKey(double latitude, double longitude, DateRange dateRange) {
    return FORECAST_CACHE_KEY_PREFIX +
    toCoordinateKey(latitude) +
    ":" +
    toCoordinateKey(longitude) +
    ":" +
    dateRange.startDate() +
    ":" +
    dateRange.endDate();
  }

  private String toCoordinateKey(double value) {
    return BigDecimal
      .valueOf(value)
      .setScale(4, RoundingMode.HALF_UP)
      .stripTrailingZeros()
      .toPlainString();
  }

  private void validateCoordinates(double latitude, double longitude) {
    if (latitude < -90 || latitude > 90) {
      throw new ResponseStatusException(BAD_REQUEST, "latitude는 -90~90 범위여야 합니다.");
    }
    if (longitude < -180 || longitude > 180) {
      throw new ResponseStatusException(BAD_REQUEST, "longitude는 -180~180 범위여야 합니다.");
    }
  }

  private DateRange resolveForecastDateRange(LocalDate startDate, LocalDate endDate) {
    LocalDate today = LocalDate.now();
    LocalDate minDate = today.minusDays(1);
    LocalDate maxDate = today.plusDays(7);
    LocalDate resolvedStartDate = startDate != null ? startDate : minDate;
    LocalDate resolvedEndDate = endDate != null ? endDate : maxDate;

    if (resolvedEndDate.isBefore(resolvedStartDate)) {
      throw new ResponseStatusException(
        BAD_REQUEST,
        "endDate는 startDate보다 빠를 수 없습니다."
      );
    }
    if (resolvedStartDate.isBefore(minDate) || resolvedEndDate.isAfter(maxDate)) {
      throw new ResponseStatusException(
        BAD_REQUEST,
        "조회 가능한 날씨 범위는 어제부터 7일 뒤까지입니다."
      );
    }

    return new DateRange(resolvedStartDate, resolvedEndDate);
  }

  private boolean isValidLocationResult(OpenMeteoGeocodingResult result) {
    return (
      result != null &&
      result.latitude() != null &&
      result.longitude() != null &&
      result.name() != null &&
      !result.name().isBlank()
    );
  }

  private WeatherStatus mapWeatherStatus(Integer weatherCode) {
    int code = weatherCode != null ? weatherCode : -1;
    if (code == 0) {
      return new WeatherStatus(code, "CLEAR", "맑음", "sun");
    }
    if (code >= 1 && code <= 3) {
      return new WeatherStatus(code, "CLOUDY", "흐림", "cloud");
    }
    if (code == 45 || code == 48) {
      return new WeatherStatus(code, "FOG", "안개", "cloud-fog");
    }
    if (
      code == 51 ||
      code == 53 ||
      code == 55 ||
      code == 56 ||
      code == 57 ||
      code == 61 ||
      code == 63 ||
      code == 65 ||
      code == 66 ||
      code == 67 ||
      code == 80 ||
      code == 81 ||
      code == 82
    ) {
      return new WeatherStatus(code, "RAIN", "비", "cloud-rain");
    }
    if (code == 71 || code == 73 || code == 75 || code == 77 || code == 85 || code == 86) {
      return new WeatherStatus(code, "SNOW", "눈", "cloud-snow");
    }
    if (code == 95 || code == 96 || code == 99) {
      return new WeatherStatus(code, "THUNDERSTORM", "뇌우", "cloud-lightning");
    }
    return new WeatherStatus(code, "UNKNOWN", "정보 없음", "cloud");
  }

  private double round(double value) {
    return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).doubleValue();
  }

  private Double getFirstOrNull(List<Double> values) {
    if (values == null || values.isEmpty()) {
      return null;
    }
    return values.get(0);
  }

  private String getFirstTextOrNull(List<String> values) {
    if (values == null || values.isEmpty()) {
      return null;
    }
    return values.get(0);
  }

  private String stripTrailingSlash(String value) {
    if (value == null || value.isBlank()) {
      return "";
    }
    String result = value;
    while (result.endsWith("/")) {
      result = result.substring(0, result.length() - 1);
    }
    return result;
  }

  private String normalizeQuery(String query) {
    return query == null ? "" : query.trim();
  }

  private String trimToNull(String value) {
    if (value == null) {
      return null;
    }
    String trimmed = value.trim();
    return trimmed.isBlank() ? null : trimmed;
  }

  private String firstNonBlank(String first, String second) {
    String normalizedFirst = trimToNull(first);
    if (normalizedFirst != null) {
      return normalizedFirst;
    }
    return trimToNull(second);
  }

  private List<WeatherLocationResponse> searchLocationsFromAlias(
    String query,
    int limit
  ) {
    String normalizedPrefix = normalizeAlias(query);
    if (normalizedPrefix.isBlank()) {
      return List.of();
    }

    try {
      List<WeatherLocationAlias> aliases = weatherLocationAliasRepository.findByNormalizedAliasStartingWithOrderByHitCountDescUpdatedAtDesc(
        normalizedPrefix,
        PageRequest.of(0, Math.max(10, limit * 3))
      );
      if (aliases.isEmpty()) {
        return List.of();
      }

      Map<String, WeatherLocationResponse> deduplicated = new LinkedHashMap<>();
      for (WeatherLocationAlias alias : aliases) {
        String key = buildLocationDedupeKey(
          alias.getLatitude(),
          alias.getLongitude(),
          alias.getCityName(),
          alias.getCountryName(),
          alias.getTimezone()
        );
        deduplicated.putIfAbsent(
          key,
          new WeatherLocationResponse(
            trimToNull(alias.getCityName()),
            trimToNull(alias.getCountryName()),
            alias.getLatitude(),
            alias.getLongitude(),
            trimToNull(alias.getTimezone())
          )
        );
        if (deduplicated.size() >= limit) {
          break;
        }
      }
      return List.copyOf(deduplicated.values());
    } catch (Exception ignored) {
      return List.of();
    }
  }

  private void saveAliasMappings(
    String searchQuery,
    String locationName,
    String country,
    double latitude,
    double longitude,
    String timezone
  ) {
    String queryAlias = trimToNull(searchQuery);
    String cityName = trimToNull(locationName);
    try {
      if (queryAlias == null && cityName == null) {
        return;
      }

      double normalizedLatitude = roundCoordinateForAlias(latitude);
      double normalizedLongitude = roundCoordinateForAlias(longitude);
      Set<String> processedAliases = new java.util.HashSet<>();

      if (queryAlias != null) {
        upsertAlias(
          new UpsertAliasCommand(
            queryAlias,
            cityName,
            country,
            normalizedLatitude,
            normalizedLongitude,
            timezone,
            ALIAS_SOURCE_SELECTION
          ),
          processedAliases
        );
      }

      if (cityName != null && hasKoreanCharacters(cityName)) {
        upsertAlias(
          new UpsertAliasCommand(
            cityName,
            cityName,
            country,
            normalizedLatitude,
            normalizedLongitude,
            timezone,
            ALIAS_SOURCE_SELECTION
          ),
          processedAliases
        );
      }
    } catch (Exception ignored) {
      // Alias 저장 실패로 메인 날씨 조회를 실패시키지 않습니다.
    }
  }

  private record UpsertAliasCommand(
    String alias,
    String cityName,
    String country,
    double latitude,
    double longitude,
    String timezone,
    String source
  ) {}

  private void upsertAlias(
    UpsertAliasCommand cmd,
    Set<String> processedAliases
  ) {
    String normalizedAlias = normalizeAlias(cmd.alias());
    if (normalizedAlias.isBlank()) {
      return;
    }

    String dedupeAliasKey = normalizedAlias + "|" + toCoordinateKey(cmd.latitude()) + "|" + toCoordinateKey(cmd.longitude());
    if (processedAliases.contains(dedupeAliasKey)) {
      return;
    }
    processedAliases.add(dedupeAliasKey);

    var existingAlias = weatherLocationAliasRepository
      .findByNormalizedAliasAndLatitudeAndLongitude(
        normalizedAlias,
        cmd.latitude(),
        cmd.longitude()
      );

    WeatherLocationAlias weatherAlias = existingAlias.orElseGet(() ->
        WeatherLocationAlias.builder()
          .alias(cmd.alias())
          .normalizedAlias(normalizedAlias)
          .cityName(Objects.requireNonNullElse(trimToNull(cmd.cityName()), cmd.alias()))
          .countryName(trimToNull(cmd.country()))
          .latitude(cmd.latitude())
          .longitude(cmd.longitude())
          .timezone(trimToNull(cmd.timezone()))
          .source(cmd.source())
          .build()
      );

    weatherAlias.updateLocationMeta(
      Objects.requireNonNullElse(trimToNull(cmd.cityName()), cmd.alias()),
      trimToNull(cmd.country()),
      trimToNull(cmd.timezone()),
      cmd.source()
    );
    if (existingAlias.isPresent()) {
      weatherAlias.increaseHitCount();
    }
    try {
      weatherLocationAliasRepository.saveAndFlush(weatherAlias);
    } catch (DataIntegrityViolationException ignored) {
      // Concurrent or repeated alias insert can race on the unique key.
      // In that case we keep the main weather response successful and
      // best-effort refresh the existing alias record instead of failing.
      weatherLocationAliasRepository
        .findByNormalizedAliasAndLatitudeAndLongitude(
          normalizedAlias,
          cmd.latitude(),
          cmd.longitude()
        )
        .ifPresent(existing -> {
          existing.updateLocationMeta(
            Objects.requireNonNullElse(trimToNull(cmd.cityName()), cmd.alias()),
            trimToNull(cmd.country()),
            trimToNull(cmd.timezone()),
            cmd.source()
          );
          existing.increaseHitCount();
          try {
            weatherLocationAliasRepository.saveAndFlush(existing);
          } catch (DataIntegrityViolationException ignoredAgain) {
            // Another request updated it first. Alias persistence is best-effort.
          }
        });
    }
  }

  private String normalizeAlias(String value) {
    if (value == null) {
      return "";
    }
    return value.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
  }

  private boolean hasKoreanCharacters(String value) {
    if (value == null) {
      return false;
    }
    for (int i = 0; i < value.length(); i++) {
      char c = value.charAt(i);
      if ((c >= 'ㄱ' && c <= 'ㅣ') || (c >= '가' && c <= '힣')) {
        return true;
      }
    }
    return false;
  }

  private String buildLocationDedupeKey(
    double latitude,
    double longitude,
    String cityName,
    String country,
    String timezone
  ) {
    return "%s|%s|%s|%s|%s".formatted(
        toCoordinateKey(latitude),
        toCoordinateKey(longitude),
        Objects.toString(trimToNull(cityName), ""),
        Objects.toString(trimToNull(country), ""),
        Objects.toString(trimToNull(timezone), "")
      );
  }

  private double roundCoordinateForAlias(double value) {
    return BigDecimal.valueOf(value).setScale(4, RoundingMode.HALF_UP).doubleValue();
  }

  private boolean isValidTodayCache(WeatherTodayResponse cached) {
    if (cached == null) {
      return false;
    }
    return cached.hourlyForecast() != null && !cached.hourlyForecast().isEmpty();
  }

  private boolean isValidForecastCache(WeatherForecastResponse cached) {
    if (cached == null) {
      return false;
    }
    return cached.dailyForecast() != null && !cached.dailyForecast().isEmpty();
  }

  private List<DailyForecast> buildDailyForecast(OpenMeteoDailyWeather daily) {
    if (daily == null || daily.time() == null || daily.time().isEmpty()) {
      return List.of();
    }

    List<DailyForecast> result = new ArrayList<>(daily.time().size());
    for (int index = 0; index < daily.time().size(); index++) {
      result.add(
        new DailyForecast(
          trimToNull(daily.time().get(index)),
          new TodayTemperature(
            round(getValueAt(daily.temperature2mMax(), index, 0.0)),
            round(getValueAt(daily.temperature2mMin(), index, 0.0))
          ),
          mapWeatherStatus(getValueAt(daily.weatherCode(), index)),
          round(getValueAt(daily.precipitationProbabilityMax(), index, 0.0)),
          new SunTimes(
            trimToNull(getTextAt(daily.sunrise(), index)),
            trimToNull(getTextAt(daily.sunset(), index))
          )
        )
      );
    }
    return List.copyOf(result);
  }

  private List<HourlyForecast> buildHourlyForecast(
    String currentTime,
    OpenMeteoHourlyWeather hourly
  ) {
    if (
      hourly == null ||
      hourly.time() == null ||
      hourly.time().isEmpty()
    ) {
      return List.of();
    }

    int startIndex = resolveHourlyStartIndex(currentTime, hourly.time());
    int endExclusive = Math.min(hourly.time().size(), startIndex + 12);
    if (startIndex >= endExclusive) {
      return List.of();
    }

    List<HourlyForecast> result = new ArrayList<>(endExclusive - startIndex);
    for (int index = startIndex; index < endExclusive; index++) {
      WeatherStatus status = mapWeatherStatus(getValueAt(hourly.weatherCode(), index));
      result.add(
        new HourlyForecast(
          trimToNull(hourly.time().get(index)),
          round(getValueAt(hourly.temperature2m(), index, 0.0)),
          round(getValueAt(hourly.precipitationProbability(), index, 0.0)),
          round(getValueAt(hourly.precipitation(), index, 0.0)),
          status
        )
      );
    }
    return List.copyOf(result);
  }

  private List<HourlyForecast> buildHourlyForecastForRange(
    OpenMeteoHourlyWeather hourly
  ) {
    if (
      hourly == null ||
      hourly.time() == null ||
      hourly.time().isEmpty()
    ) {
      return List.of();
    }

    List<HourlyForecast> result = new ArrayList<>(hourly.time().size());
    for (int index = 0; index < hourly.time().size(); index++) {
      WeatherStatus status = mapWeatherStatus(getValueAt(hourly.weatherCode(), index));
      result.add(
        new HourlyForecast(
          trimToNull(hourly.time().get(index)),
          round(getValueAt(hourly.temperature2m(), index, 0.0)),
          round(getValueAt(hourly.precipitationProbability(), index, 0.0)),
          round(getValueAt(hourly.precipitation(), index, 0.0)),
          status
        )
      );
    }
    return List.copyOf(result);
  }

  private int resolveHourlyStartIndex(String currentTime, List<String> hourlyTimes) {
    if (hourlyTimes == null || hourlyTimes.isEmpty()) {
      return 0;
    }
    if (currentTime == null || currentTime.isBlank()) {
      return 0;
    }

    int exactIndex = hourlyTimes.indexOf(currentTime);
    if (exactIndex >= 0) {
      return exactIndex;
    }

    LocalDateTime currentDateTime = parseLocalDateTime(currentTime);
    if (currentDateTime == null) {
      return 0;
    }

    for (int index = 0; index < hourlyTimes.size(); index++) {
      LocalDateTime time = parseLocalDateTime(hourlyTimes.get(index));
      if (time != null && (time.isAfter(currentDateTime) || time.isEqual(currentDateTime))) {
        return index;
      }
    }
    return 0;
  }

  private LocalDateTime parseLocalDateTime(String value) {
    try {
      return LocalDateTime.parse(value);
    } catch (DateTimeParseException ignored) {
      return null;
    }
  }

  private double getValueAt(List<Double> values, int index, double defaultValue) {
    if (values == null || index < 0 || index >= values.size() || values.get(index) == null) {
      return defaultValue;
    }
    return values.get(index);
  }

  private Integer getValueAt(List<Integer> values, int index) {
    if (values == null || index < 0 || index >= values.size()) {
      return null;
    }
    return values.get(index);
  }

  private String getTextAt(List<String> values, int index) {
    if (values == null || index < 0 || index >= values.size()) {
      return null;
    }
    return values.get(index);
  }

  private record DateRange(LocalDate startDate, LocalDate endDate) {}

  private record OpenMeteoGeocodingResponse(List<OpenMeteoGeocodingResult> results) {}

  private record OpenMeteoGeocodingResult(
    String name,
    String country,
    Double latitude,
    Double longitude,
    String timezone
  ) {}

  private record OpenMeteoForecastResponse(
    String timezone,
    OpenMeteoCurrentWeather current,
    OpenMeteoDailyWeather daily,
    OpenMeteoHourlyWeather hourly
  ) {}

  private record OpenMeteoCurrentWeather(
    String time,
    @JsonProperty("temperature_2m") Double temperature2m,
    @JsonProperty("apparent_temperature") Double apparentTemperature,
    @JsonProperty("relative_humidity_2m") Double relativeHumidity2m,
    Double precipitation,
    @JsonProperty("uv_index") Double uvIndex,
    Double visibility,
    @JsonProperty("weather_code") Integer weatherCode,
    @JsonProperty("wind_speed_10m") Double windSpeed10m
  ) {}

  private record OpenMeteoDailyWeather(
    List<String> time,
    @JsonProperty("weather_code") List<Integer> weatherCode,
    @JsonProperty("temperature_2m_max") List<Double> temperature2mMax,
    @JsonProperty("temperature_2m_min") List<Double> temperature2mMin,
    @JsonProperty("precipitation_probability_max") List<Double> precipitationProbabilityMax,
    List<String> sunrise,
    List<String> sunset
  ) {}

  private record OpenMeteoHourlyWeather(
    List<String> time,
    @JsonProperty("temperature_2m") List<Double> temperature2m,
    @JsonProperty("precipitation_probability") List<Double> precipitationProbability,
    List<Double> precipitation,
    @JsonProperty("weather_code") List<Integer> weatherCode
  ) {}
}
