package zigubon.backend.domain.issue.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummarySourceArticleRow;

class CountryIssueFeedRepositoryTest {

  @Test
  @SuppressWarnings("unchecked")
  void findCurrentIssueSummarySourceArticlesExpandsWithScopedHnswQuery() {
    NamedParameterJdbcTemplate jdbcTemplate = mock(
      NamedParameterJdbcTemplate.class
    );
    CountryIssueFeedRepository repository = new CountryIssueFeedRepository(
      jdbcTemplate,
      true,
      false,
      2,
      7,
      120
    );
    UUID issueId = UUID.randomUUID();
    IssueSummarySourceArticleRow baseArticle = article(
      UUID.randomUUID(),
      "기존 후보",
      "0.91",
      "0.84"
    );
    IssueSummarySourceArticleRow expansionArticle = article(
      UUID.randomUUID(),
      "확장 후보",
      "0.00",
      "0.93"
    );

    when(
      jdbcTemplate.query(
        anyString(),
        any(SqlParameterSource.class),
        any(RowMapper.class)
      )
    )
      .thenReturn(List.of(baseArticle))
      .thenReturn(List.of(baseArticle, expansionArticle));
    when(
      jdbcTemplate.queryForObject(
        anyString(),
        any(SqlParameterSource.class),
        eq(String.class)
      )
    )
      .thenReturn("120");

    List<IssueSummarySourceArticleRow> result =
      repository.findCurrentIssueSummarySourceArticles(issueId, 100);

    assertThat(result).containsExactly(baseArticle, expansionArticle);

    ArgumentCaptor<String> sqlCaptor = ArgumentCaptor.forClass(String.class);
    ArgumentCaptor<SqlParameterSource> paramsCaptor = ArgumentCaptor.forClass(
      SqlParameterSource.class
    );
    verify(jdbcTemplate, times(2))
      .query(
        sqlCaptor.capture(),
        paramsCaptor.capture(),
        any(RowMapper.class)
      );

    String expansionSql = sqlCaptor.getAllValues().get(1);
    assertThat(expansionSql)
      .contains("0::double precision AS cluster_score")
      .contains("issue_vector.representative_country_id IS NULL")
      .contains(
        "article_countries.country_id = issue_vector.representative_country_id"
      )
      .contains(
        "articles.original_language = issue_vector.representative_language_code"
      )
      .contains("ORDER BY articles.embedding <=> issue_vector.embedding")
      .contains("LIMIT :limit")
      .doesNotContain("ORDER BY 1 -");

    SqlParameterSource expansionParams = paramsCaptor.getAllValues().get(1);
    assertThat(expansionParams.getValue("issueId")).isEqualTo(issueId);
    assertThat(expansionParams.getValue("lookbackDays")).isEqualTo(7);
    assertThat(expansionParams.getValue("limit")).isEqualTo(2);
    assertThat(expansionParams.getValue("excludedArticleIds"))
      .isEqualTo(List.of(baseArticle.id()));

    ArgumentCaptor<SqlParameterSource> efParamsCaptor = ArgumentCaptor.forClass(
      SqlParameterSource.class
    );
    verify(jdbcTemplate)
      .queryForObject(
        eq("SELECT set_config('hnsw.ef_search', CAST(:efSearch AS text), true)"),
        efParamsCaptor.capture(),
        eq(String.class)
      );
    assertThat(efParamsCaptor.getValue().getValue("efSearch")).isEqualTo(120);
  }

  @Test
  @SuppressWarnings("unchecked")
  void findCurrentIssueSummarySourceArticlesDoesNotExpandWhenDisabled() {
    NamedParameterJdbcTemplate jdbcTemplate = mock(
      NamedParameterJdbcTemplate.class
    );
    CountryIssueFeedRepository repository = new CountryIssueFeedRepository(
      jdbcTemplate,
      false,
      false,
      2,
      7,
      120
    );
    IssueSummarySourceArticleRow baseArticle = article(
      UUID.randomUUID(),
      "기존 후보",
      "0.91",
      "0.84"
    );

    when(
      jdbcTemplate.query(
        anyString(),
        any(SqlParameterSource.class),
        any(RowMapper.class)
      )
    )
      .thenReturn(List.of(baseArticle));

    List<IssueSummarySourceArticleRow> result =
      repository.findCurrentIssueSummarySourceArticles(UUID.randomUUID(), 100);

    assertThat(result).containsExactly(baseArticle);
    verify(jdbcTemplate)
      .query(anyString(), any(SqlParameterSource.class), any(RowMapper.class));
    verify(jdbcTemplate, never())
      .queryForObject(anyString(), any(SqlParameterSource.class), eq(String.class));
  }

  @Test
  @SuppressWarnings("unchecked")
  void findCurrentIssueSummarySourceArticlesDoesNotExpandSubIssuesByDefault() {
    NamedParameterJdbcTemplate jdbcTemplate = mock(
      NamedParameterJdbcTemplate.class
    );
    CountryIssueFeedRepository repository = new CountryIssueFeedRepository(
      jdbcTemplate,
      true,
      false,
      2,
      7,
      120
    );
    IssueSummarySourceArticleRow baseArticle = article(
      UUID.randomUUID(),
      "기존 후보",
      "0.91",
      "0.84"
    );

    when(
      jdbcTemplate.query(
        anyString(),
        any(SqlParameterSource.class),
        any(RowMapper.class)
      )
    )
      .thenReturn(List.of(baseArticle));
    when(
      jdbcTemplate.queryForObject(
        eq("SELECT issue_type FROM issues WHERE id = :issueId"),
        any(SqlParameterSource.class),
        eq(String.class)
      )
    )
      .thenReturn("SUB");

    List<IssueSummarySourceArticleRow> result =
      repository.findCurrentIssueSummarySourceArticles(UUID.randomUUID(), 100);

    assertThat(result).containsExactly(baseArticle);
    verify(jdbcTemplate)
      .query(anyString(), any(SqlParameterSource.class), any(RowMapper.class));
    verify(jdbcTemplate, never())
      .queryForObject(
        eq("SELECT set_config('hnsw.ef_search', CAST(:efSearch AS text), true)"),
        any(SqlParameterSource.class),
        eq(String.class)
      );
  }

  @Test
  @SuppressWarnings("unchecked")
  void findCurrentIssueSummarySourceArticlesCanExpandSubIssuesWhenEnabled() {
    NamedParameterJdbcTemplate jdbcTemplate = mock(
      NamedParameterJdbcTemplate.class
    );
    CountryIssueFeedRepository repository = new CountryIssueFeedRepository(
      jdbcTemplate,
      true,
      true,
      2,
      7,
      120
    );
    IssueSummarySourceArticleRow baseArticle = article(
      UUID.randomUUID(),
      "기존 후보",
      "0.91",
      "0.84"
    );
    IssueSummarySourceArticleRow expansionArticle = article(
      UUID.randomUUID(),
      "확장 후보",
      "0.00",
      "0.93"
    );

    when(
      jdbcTemplate.query(
        anyString(),
        any(SqlParameterSource.class),
        any(RowMapper.class)
      )
    )
      .thenReturn(List.of(baseArticle))
      .thenReturn(List.of(expansionArticle));
    when(
      jdbcTemplate.queryForObject(
        anyString(),
        any(SqlParameterSource.class),
        eq(String.class)
      )
    )
      .thenReturn("SUB")
      .thenReturn("120");

    List<IssueSummarySourceArticleRow> result =
      repository.findCurrentIssueSummarySourceArticles(UUID.randomUUID(), 100);

    assertThat(result).containsExactly(baseArticle, expansionArticle);
    verify(jdbcTemplate, times(2))
      .query(anyString(), any(SqlParameterSource.class), any(RowMapper.class));
  }

  private IssueSummarySourceArticleRow article(
    UUID articleId,
    String title,
    String clusterScore,
    String vectorSimilarity
  ) {
    return new IssueSummarySourceArticleRow(
      articleId,
      title,
      title + " 본문",
      "https://example.com/" + articleId,
      "example",
      OffsetDateTime.parse("2026-05-15T00:00:00+09:00"),
      "ko",
      "economy",
      new BigDecimal(clusterScore),
      new BigDecimal(vectorSimilarity)
    );
  }
}
