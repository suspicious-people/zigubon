package zigubon.backend.domain.chatbot.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import zigubon.backend.domain.ai.dto.response.AiIssueCountryPerspectiveResponse;

@Repository
public class IssueCountryPerspectiveCacheRepository {

  private static final TypeReference<List<AiIssueCountryPerspectiveResponse.Source>> SOURCES_TYPE =
    new TypeReference<>() {};
  private static final TypeReference<List<AiIssueCountryPerspectiveResponse.AnswerSection>> ANSWER_SECTIONS_TYPE =
    new TypeReference<>() {};

  private final NamedParameterJdbcTemplate jdbcTemplate;
  private final ObjectMapper objectMapper;

  public IssueCountryPerspectiveCacheRepository(
    NamedParameterJdbcTemplate jdbcTemplate,
    ObjectMapper objectMapper
  ) {
    this.jdbcTemplate = jdbcTemplate;
    this.objectMapper = objectMapper;
  }

  public Optional<CachedPerspective> find(UUID issueId, String targetCountryCode) {
    String sql = """
      SELECT
        issue_id,
        target_country_code,
        target_country_name,
        answer_text,
        speech_text,
        COALESCE(answer_sections, '[]'::jsonb)::text AS answer_sections_json,
        sources::text AS sources_json,
        source,
        query
      FROM issue_country_perspective_cache
      WHERE issue_id = :issueId
        AND target_country_code = UPPER(:targetCountryCode)
      """;

    return jdbcTemplate
      .query(
        sql,
        Map.of("issueId", issueId, "targetCountryCode", targetCountryCode),
        (rs, rowNum) ->
          new CachedPerspective(
            UUID.fromString(rs.getString("issue_id")),
            rs.getString("target_country_code"),
            rs.getString("target_country_name"),
            rs.getString("answer_text"),
            rs.getString("speech_text"),
            readAnswerSections(
              rs.getString("answer_sections_json"),
              rs.getString("answer_text")
            ),
            readSources(rs.getString("sources_json")),
            rs.getString("source"),
            rs.getString("query")
          )
      )
      .stream()
      .findFirst();
  }

  public void upsert(
    UUID issueId,
    String targetCountryCode,
    String targetCountryName,
    AiIssueCountryPerspectiveResponse response
  ) {
    String sql = """
      INSERT INTO issue_country_perspective_cache (
        issue_id,
        target_country_code,
        target_country_name,
        answer_text,
        speech_text,
        answer_sections,
        sources,
        source,
        query
      )
      VALUES (
        :issueId,
        UPPER(:targetCountryCode),
        :targetCountryName,
        :answerText,
        :speechText,
        CAST(:answerSectionsJson AS jsonb),
        CAST(:sourcesJson AS jsonb),
        :source,
        :query
      )
      ON CONFLICT (issue_id, target_country_code) DO UPDATE
      SET
        target_country_name = EXCLUDED.target_country_name,
        answer_text = EXCLUDED.answer_text,
        speech_text = EXCLUDED.speech_text,
        answer_sections = EXCLUDED.answer_sections,
        sources = EXCLUDED.sources,
        source = EXCLUDED.source,
        query = EXCLUDED.query,
        updated_at = NOW()
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue("issueId", issueId)
        .addValue("targetCountryCode", targetCountryCode)
        .addValue("targetCountryName", targetCountryName)
        .addValue("answerText", response.answerText())
        .addValue("speechText", response.speechText())
        .addValue("answerSectionsJson", writeAnswerSections(response.answerSections()))
        .addValue("sourcesJson", writeSources(response.sources()))
        .addValue("source", response.source())
        .addValue("query", response.query())
    );
  }

  private List<AiIssueCountryPerspectiveResponse.Source> readSources(
    String sourcesJson
  ) {
    if (sourcesJson == null || sourcesJson.isBlank()) {
      return List.of();
    }

    try {
      return objectMapper.readValue(sourcesJson, SOURCES_TYPE);
    } catch (JsonProcessingException exception) {
      return List.of();
    }
  }

  private List<AiIssueCountryPerspectiveResponse.AnswerSection> readAnswerSections(
    String answerSectionsJson,
    String fallbackAnswerText
  ) {
    if (answerSectionsJson == null || answerSectionsJson.isBlank()) {
      return fallbackAnswerSections(fallbackAnswerText);
    }

    try {
      List<AiIssueCountryPerspectiveResponse.AnswerSection> sections =
        objectMapper.readValue(answerSectionsJson, ANSWER_SECTIONS_TYPE);
      return sections == null || sections.isEmpty()
        ? fallbackAnswerSections(fallbackAnswerText)
        : sections;
    } catch (JsonProcessingException exception) {
      return fallbackAnswerSections(fallbackAnswerText);
    }
  }

  private List<AiIssueCountryPerspectiveResponse.AnswerSection> fallbackAnswerSections(
    String fallbackAnswerText
  ) {
    if (fallbackAnswerText == null || fallbackAnswerText.isBlank()) {
      return List.of();
    }

    return List.of(
      new AiIssueCountryPerspectiveResponse.AnswerSection(
        "CONCLUSION",
        "결론",
        fallbackAnswerText
      )
    );
  }

  private String writeSources(List<AiIssueCountryPerspectiveResponse.Source> sources) {
    try {
      return objectMapper.writeValueAsString(sources == null ? List.of() : sources);
    } catch (JsonProcessingException exception) {
      return "[]";
    }
  }

  private String writeAnswerSections(
    List<AiIssueCountryPerspectiveResponse.AnswerSection> answerSections
  ) {
    try {
      return objectMapper.writeValueAsString(
        answerSections == null ? List.of() : answerSections
      );
    } catch (JsonProcessingException exception) {
      return "[]";
    }
  }

  public record CachedPerspective(
    UUID issueId,
    String targetCountryCode,
    String targetCountryName,
    String answerText,
    String speechText,
    List<AiIssueCountryPerspectiveResponse.AnswerSection> answerSections,
    List<AiIssueCountryPerspectiveResponse.Source> sources,
    String source,
    String query
  ) {}
}
