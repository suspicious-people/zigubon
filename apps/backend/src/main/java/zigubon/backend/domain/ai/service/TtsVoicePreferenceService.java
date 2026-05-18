package zigubon.backend.domain.ai.service;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import zigubon.backend.domain.ai.dto.response.TtsVoiceSettingsResponse;
import zigubon.backend.domain.ai.dto.response.TtsVoiceSettingsResponse.TtsVoiceOptionResponse;

@Service
public class TtsVoicePreferenceService {

  private static final String USER_ID_PARAM = "userId";

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public TtsVoicePreferenceService(NamedParameterJdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  @Transactional(readOnly = true)
  public TtsVoiceSettingsResponse getSettings(UUID userId) {
    List<TtsVoiceOptionResponse> voices = findActiveVoiceOptions();
    String selectedVoiceKey = findSelectedVoiceKey(userId)
      .or(this::findDefaultVoiceKey)
      .or(() -> voices.stream().map(TtsVoiceOptionResponse::voiceKey).findFirst())
      .orElse(null);

    return new TtsVoiceSettingsResponse(voices, selectedVoiceKey);
  }

  @Transactional
  public TtsVoiceSettingsResponse updatePreference(UUID userId, String voiceKey) {
    String normalizedVoiceKey = normalizeVoiceKey(voiceKey).orElseThrow(() ->
      badRequest("voiceKey is required.")
    );
    Long voiceOptionId = findActiveVoiceOptionId(normalizedVoiceKey).orElseThrow(() ->
      badRequest("지원하지 않는 음성입니다.")
    );
    if (!existsUser(userId)) {
      throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Login required.");
    }

    jdbcTemplate.update(
      """
        INSERT INTO user_tts_voice_preferences (
          user_id,
          voice_option_id,
          created_at,
          updated_at
        )
        VALUES (
          :userId,
          :voiceOptionId,
          NOW(),
          NOW()
        )
        ON CONFLICT (user_id) DO UPDATE
        SET
          voice_option_id = EXCLUDED.voice_option_id,
          updated_at = NOW()
        """,
      new MapSqlParameterSource()
        .addValue(USER_ID_PARAM, userId)
        .addValue("voiceOptionId", voiceOptionId)
    );

    return getSettings(userId);
  }

  @Transactional(readOnly = true)
  public String resolveSpeechVoice(String requestedVoice, String userId) {
    Optional<String> normalizedRequestedVoice = normalizeVoiceKey(requestedVoice);
    if (normalizedRequestedVoice.isPresent()) {
      return findProviderVoiceIdByVoiceKey(normalizedRequestedVoice.get())
        .orElse(requestedVoice.trim());
    }

    return parseUserId(userId)
      .flatMap(this::findSelectedVoiceKey)
      .or(this::findDefaultVoiceKey)
      .flatMap(this::findProviderVoiceIdByVoiceKey)
      .orElse(null);
  }

  private List<TtsVoiceOptionResponse> findActiveVoiceOptions() {
    return jdbcTemplate.query(
      """
        SELECT voice_key, display_name_ko, description_ko, is_default
        FROM tts_voice_options
        WHERE is_active = TRUE
        ORDER BY sort_order, id
        """,
      Map.of(),
      (rs, rowNum) -> new TtsVoiceOptionResponse(
        rs.getString("voice_key"),
        rs.getString("display_name_ko"),
        rs.getString("description_ko"),
        rs.getBoolean("is_default")
      )
    );
  }

  private Optional<String> findSelectedVoiceKey(UUID userId) {
    if (userId == null) {
      return Optional.empty();
    }

    try {
      return Optional.ofNullable(
        jdbcTemplate.queryForObject(
          """
            SELECT tvo.voice_key
            FROM user_tts_voice_preferences utvp
            JOIN tts_voice_options tvo ON tvo.id = utvp.voice_option_id
            WHERE utvp.user_id = :userId
              AND tvo.is_active = TRUE
            """,
          Map.of(USER_ID_PARAM, userId),
          String.class
        )
      );
    } catch (EmptyResultDataAccessException exception) {
      return Optional.empty();
    }
  }

  private Optional<String> findDefaultVoiceKey() {
    try {
      return Optional.ofNullable(
        jdbcTemplate.queryForObject(
          """
            SELECT voice_key
            FROM tts_voice_options
            WHERE is_active = TRUE
              AND is_default = TRUE
            ORDER BY sort_order, id
            LIMIT 1
            """,
          Map.of(),
          String.class
        )
      );
    } catch (EmptyResultDataAccessException exception) {
      return Optional.empty();
    }
  }

  private Optional<Long> findActiveVoiceOptionId(String voiceKey) {
    try {
      return Optional.ofNullable(
        jdbcTemplate.queryForObject(
          """
            SELECT id
            FROM tts_voice_options
            WHERE voice_key = :voiceKey
              AND is_active = TRUE
            """,
          Map.of("voiceKey", voiceKey),
          Long.class
        )
      );
    } catch (EmptyResultDataAccessException exception) {
      return Optional.empty();
    }
  }

  private boolean existsUser(UUID userId) {
    if (userId == null) {
      return false;
    }

    Boolean exists = jdbcTemplate.queryForObject(
      """
        SELECT EXISTS (
          SELECT 1
          FROM users
          WHERE id = :userId
            AND status = 'ACTIVE'
        )
        """,
      Map.of(USER_ID_PARAM, userId),
      Boolean.class
    );
    return Boolean.TRUE.equals(exists);
  }

  private Optional<String> findProviderVoiceIdByVoiceKey(String voiceKey) {
    try {
      return Optional.ofNullable(
        jdbcTemplate.queryForObject(
          """
            SELECT provider_voice_id
            FROM tts_voice_options
            WHERE voice_key = :voiceKey
              AND is_active = TRUE
            """,
          Map.of("voiceKey", voiceKey),
          String.class
        )
      );
    } catch (EmptyResultDataAccessException exception) {
      return Optional.empty();
    }
  }

  private Optional<String> normalizeVoiceKey(String value) {
    if (value == null) {
      return Optional.empty();
    }

    String normalized = value.trim();
    if (normalized.isBlank()) {
      return Optional.empty();
    }

    return Optional.of(normalized.toLowerCase(Locale.ROOT));
  }

  private Optional<UUID> parseUserId(String value) {
    if (value == null || value.isBlank()) {
      return Optional.empty();
    }

    try {
      return Optional.of(UUID.fromString(value));
    } catch (IllegalArgumentException exception) {
      return Optional.empty();
    }
  }

  private ResponseStatusException badRequest(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }
}
