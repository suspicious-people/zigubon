package zigubon.backend.domain.weather.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import zigubon.backend.global.entity.BaseTimeEntity;

@Getter
@Entity
@Table(name = "weather_location_aliases")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class WeatherLocationAlias extends BaseTimeEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "alias", nullable = false, length = 200)
  private String alias;

  @Column(name = "normalized_alias", nullable = false, length = 200)
  private String normalizedAlias;

  @Column(name = "city_name", nullable = false, length = 200)
  private String cityName;

  @Column(name = "country_name", length = 200)
  private String countryName;

  @Column(name = "latitude", nullable = false)
  private double latitude;

  @Column(name = "longitude", nullable = false)
  private double longitude;

  @Column(name = "timezone", length = 120)
  private String timezone;

  @Column(name = "source", nullable = false, length = 30)
  private String source;

  @Column(name = "hit_count", nullable = false)
  private int hitCount;

  private WeatherLocationAlias(
    String alias,
    String normalizedAlias,
    String cityName,
    String countryName,
    double latitude,
    double longitude,
    String timezone,
    String source
  ) {
    this.alias = alias;
    this.normalizedAlias = normalizedAlias;
    this.cityName = cityName;
    this.countryName = countryName;
    this.latitude = latitude;
    this.longitude = longitude;
    this.timezone = timezone;
    this.source = source;
    this.hitCount = 1;
  }

  public static WeatherLocationAlias create(
    String alias,
    String normalizedAlias,
    String cityName,
    String countryName,
    double latitude,
    double longitude,
    String timezone,
    String source
  ) {
    return new WeatherLocationAlias(
      alias,
      normalizedAlias,
      cityName,
      countryName,
      latitude,
      longitude,
      timezone,
      source
    );
  }

  public void updateLocationMeta(
    String cityName,
    String countryName,
    String timezone,
    String source
  ) {
    this.cityName = cityName;
    this.countryName = countryName;
    this.timezone = timezone;
    this.source = source;
  }

  public void increaseHitCount() {
    this.hitCount += 1;
  }
}
