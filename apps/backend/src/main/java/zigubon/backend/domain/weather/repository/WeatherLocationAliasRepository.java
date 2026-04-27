package zigubon.backend.domain.weather.repository;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import zigubon.backend.domain.weather.entity.WeatherLocationAlias;

public interface WeatherLocationAliasRepository extends JpaRepository<WeatherLocationAlias, Long> {
  Optional<WeatherLocationAlias> findByNormalizedAliasAndLatitudeAndLongitude(
    String normalizedAlias,
    double latitude,
    double longitude
  );

  Optional<WeatherLocationAlias> findFirstByNormalizedAliasOrderByHitCountDescUpdatedAtDesc(
    String normalizedAlias
  );

  List<WeatherLocationAlias> findByNormalizedAliasStartingWithOrderByHitCountDescUpdatedAtDesc(
    String normalizedAliasPrefix,
    Pageable pageable
  );
}
