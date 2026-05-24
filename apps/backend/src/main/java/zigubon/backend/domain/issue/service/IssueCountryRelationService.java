package zigubon.backend.domain.issue.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class IssueCountryRelationService {

  private static final int ARTICLE_CONTENT_SCAN_LIMIT = 2400;
  private static final BigDecimal MIN_INFERRED_SCORE = BigDecimal.valueOf(40);

  private final NamedParameterJdbcTemplate jdbcTemplate;

  public IssueCountryRelationService(NamedParameterJdbcTemplate jdbcTemplate) {
    this.jdbcTemplate = jdbcTemplate;
  }

  @Transactional
  public void refreshIssueCountriesForFeed(
    Collection<UUID> rootIssueIds,
    Collection<UUID> subIssueIds
  ) {
    Set<UUID> candidateIssueIds = new HashSet<>();
    candidateIssueIds.addAll(rootIssueIds);
    candidateIssueIds.addAll(subIssueIds);
    if (candidateIssueIds.isEmpty()) {
      return;
    }

    Map<UUID, IssueRelationTarget> targetById = findIssueRelationTargets(
      candidateIssueIds
    );
    Map<UUID, List<ArticleEvidenceRow>> articlesByIssue = findEvidenceArticles(
      candidateIssueIds
    );
    List<CountryAliasRow> aliases = findCountryAliases();
    Map<String, CountryRow> countryByCode = findCountriesByCode();

    for (List<ArticleEvidenceRow> articles : articlesByIssue.values()) {
      for (ArticleEvidenceRow article : articles) {
        for (ArticleCountryDetection detection : detectArticleCountries(
          article,
          aliases
        )) {
          upsertArticleCountry(detection);
        }
      }
    }

    Set<UUID> processIssueIds = new HashSet<>();
    for (IssueRelationTarget target : targetById.values()) {
      if (isRootIssue(target) || articlesByIssue.containsKey(target.id())) {
        processIssueIds.add(target.id());
      }
    }
    if (processIssueIds.isEmpty()) {
      return;
    }

    Map<UUID, Map<Long, IssueCountryAccumulator>> relationByIssue =
      new HashMap<>();
    for (ExplicitIssueCountryAggregate aggregate :
      findExplicitIssueCountryAggregates(processIssueIds)) {
      relationByIssue
        .computeIfAbsent(aggregate.issueId(), ignored -> new LinkedHashMap<>())
        .put(
          aggregate.countryId(),
          IssueCountryAccumulator.fromExplicit(aggregate)
        );
    }

    for (UUID issueId : processIssueIds) {
      IssueRelationTarget target = targetById.get(issueId);
      if (target == null) {
        continue;
      }

      String inferenceSubject = buildInferenceSubject(
        target,
        articlesByIssue.getOrDefault(issueId, List.of())
      );
      for (InferredCountryCandidate candidate :
        inferCountries(inferenceSubject, countryByCode)) {
        if (candidate.score().compareTo(MIN_INFERRED_SCORE) < 0) {
          continue;
        }
        relationByIssue
          .computeIfAbsent(issueId, ignored -> new LinkedHashMap<>())
          .merge(
            candidate.countryId(),
            IssueCountryAccumulator.fromInferred(candidate),
            IssueCountryAccumulator::merge
          );
      }
    }

    replaceIssueCountries(processIssueIds, relationByIssue);
  }

  @Transactional
  public void replaceIssueCountriesFromAi(
    UUID issueId,
    Collection<AiIssueCountrySelection> selections
  ) {
    jdbcTemplate.update(
      "DELETE FROM issue_countries WHERE issue_id = :issueId",
      new MapSqlParameterSource("issueId", issueId)
    );
    if (issueId == null || selections == null || selections.isEmpty()) {
      return;
    }

    Map<String, CountryRow> countryByCode = findCountriesByCode(
      selections.stream().map(AiIssueCountrySelection::countryCode).toList()
    );
    if (countryByCode.isEmpty()) {
      return;
    }

    String insertSql = """
      INSERT INTO issue_countries (
        issue_id,
        country_id,
        role,
        score,
        evidence_article_count,
        source_count,
        evidence_type,
        reason,
        created_at,
        updated_at
      )
      VALUES (
        :issueId,
        :countryId,
        :role,
        :score,
        :evidenceArticleCount,
        :sourceCount,
        :evidenceType,
        :reason,
        NOW(),
        NOW()
      )
      ON CONFLICT (issue_id, country_id) DO UPDATE
      SET
        role = EXCLUDED.role,
        score = EXCLUDED.score,
        evidence_article_count = EXCLUDED.evidence_article_count,
        source_count = EXCLUDED.source_count,
        evidence_type = EXCLUDED.evidence_type,
        reason = EXCLUDED.reason,
        updated_at = NOW()
      """;

    for (AiIssueCountrySelection selection : selections) {
      CountryRow country = countryByCode.get(normalizeCountryCode(selection.countryCode()));
      if (country == null) {
        continue;
      }
      BigDecimal score = clampScore(selection.score());
      jdbcTemplate.update(
        insertSql,
        new MapSqlParameterSource()
          .addValue("issueId", issueId)
          .addValue("countryId", country.id())
          .addValue("role", normalizeRole(selection.role()))
          .addValue("score", score)
          .addValue("evidenceArticleCount", selection.evidenceArticleCount())
          .addValue("sourceCount", selection.sourceCount())
          .addValue("evidenceType", normalizeEvidenceType(selection.evidenceType()))
          .addValue("reason", selection.reason())
      );

      List<UUID> supportingArticleIds =
        selection.supportingArticleIds() == null
          ? List.of()
          : selection.supportingArticleIds();
      for (UUID articleId : supportingArticleIds) {
        if (articleId == null) {
          continue;
        }
        upsertIssueCountryArticle(issueId, country.id(), articleId);
      }
    }
  }

  private void upsertIssueCountryArticle(
    UUID issueId,
    long countryId,
    UUID articleId
  ) {
    String sql = """
      INSERT INTO issue_country_articles (
        issue_id,
        country_id,
        article_id,
        created_at
      )
      VALUES (
        :issueId,
        :countryId,
        :articleId,
        NOW()
      )
      ON CONFLICT (issue_id, country_id, article_id) DO NOTHING
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue("issueId", issueId)
        .addValue("countryId", countryId)
        .addValue("articleId", articleId)
    );
  }

  private Map<UUID, IssueRelationTarget> findIssueRelationTargets(
    Collection<UUID> issueIds
  ) {
    String sql = """
      SELECT id, parent_id, issue_type, title_ko
      FROM issues
      WHERE id IN (:issueIds)
      """;

    Map<UUID, IssueRelationTarget> targetById = new HashMap<>();
    jdbcTemplate
      .query(
        sql,
        new MapSqlParameterSource("issueIds", issueIds),
        (rs, rowNum) -> new IssueRelationTarget(
          rs.getObject("id", UUID.class),
          rs.getObject("parent_id", UUID.class),
          rs.getString("issue_type"),
          rs.getString("title_ko")
        )
      )
      .forEach(target -> targetById.put(target.id(), target));
    return targetById;
  }

  private Map<UUID, List<ArticleEvidenceRow>> findEvidenceArticles(
    Collection<UUID> issueIds
  ) {
    String sql = """
      SELECT
        issue_summary_articles.issue_id,
        GREATEST(
          0.45,
          1.0 - ((issue_summary_articles.source_rank - 1) * 0.05)
        ) AS cluster_score,
        articles.id AS article_id,
        articles.original_title,
        articles.translated_title_ko,
        LEFT(COALESCE(articles.original_content, ''), :contentLimit) AS original_content,
        articles.category,
        articles.source_id
      FROM issue_summary_articles
      JOIN articles ON articles.id = issue_summary_articles.article_id
      WHERE issue_summary_articles.issue_id IN (:issueIds)
      ORDER BY issue_summary_articles.issue_id, issue_summary_articles.source_rank
      """;

    Map<UUID, List<ArticleEvidenceRow>> articlesByIssue = new HashMap<>();
    jdbcTemplate
      .query(
        sql,
        new MapSqlParameterSource()
          .addValue("issueIds", issueIds)
          .addValue("contentLimit", ARTICLE_CONTENT_SCAN_LIMIT),
        (rs, rowNum) -> new ArticleEvidenceRow(
          rs.getObject("issue_id", UUID.class),
          rs.getBigDecimal("cluster_score"),
          rs.getObject("article_id", UUID.class),
          rs.getString("original_title"),
          rs.getString("translated_title_ko"),
          rs.getString("original_content"),
          rs.getString("category"),
          rs.getLong("source_id")
        )
      )
      .forEach(article ->
        articlesByIssue
          .computeIfAbsent(article.issueId(), ignored -> new ArrayList<>())
          .add(article)
      );
    return articlesByIssue;
  }

  private List<CountryAliasRow> findCountryAliases() {
    String sql = """
      SELECT
        country_aliases.country_id,
        countries.iso3 AS country_code,
        country_aliases.alias,
        country_aliases.normalized_alias,
        country_aliases.alias_type,
        country_aliases.weight
      FROM country_aliases
      JOIN countries ON countries.id = country_aliases.country_id
      ORDER BY country_aliases.weight DESC, LENGTH(country_aliases.alias) DESC
      """;

    return jdbcTemplate.query(
      sql,
      Map.of(),
      (rs, rowNum) -> new CountryAliasRow(
        rs.getLong("country_id"),
        rs.getString("country_code"),
        rs.getString("alias"),
        rs.getString("normalized_alias"),
        rs.getString("alias_type"),
        rs.getBigDecimal("weight")
      )
    );
  }

  private Map<String, CountryRow> findCountriesByCode() {
    return findCountriesByCode(
      List.of(
        "KOR",
        "USA",
        "JPN",
        "SAU",
        "CHN",
        "PRK",
        "RUS",
        "IRN",
        "ISR",
        "TWN",
        "NLD",
        "VNM",
        "IND",
        "DEU",
        "GBR",
        "BRA",
        "AUS",
        "NOR",
        "EGY"
      )
    );
  }

  private Map<String, CountryRow> findCountriesByCode(Collection<String> countryCodes) {
    Set<String> normalizedCodes = new HashSet<>();
    for (String countryCode : countryCodes) {
      String normalizedCode = normalizeCountryCode(countryCode);
      if (!normalizedCode.isBlank()) {
        normalizedCodes.add(normalizedCode);
      }
    }
    if (normalizedCodes.isEmpty()) {
      return Map.of();
    }

    String sql = """
      SELECT id, iso3, name_ko
      FROM countries
      WHERE UPPER(iso3) IN (:countryCodes)
      """;

    Map<String, CountryRow> countryByCode = new HashMap<>();
    jdbcTemplate
      .query(
        sql,
        new MapSqlParameterSource("countryCodes", normalizedCodes),
        (rs, rowNum) -> new CountryRow(
          rs.getLong("id"),
          rs.getString("iso3"),
          rs.getString("name_ko")
        )
      )
      .forEach(country -> countryByCode.put(country.countryCode(), country));
    return countryByCode;
  }

  private String normalizeCountryCode(String countryCode) {
    return countryCode == null ? "" : countryCode.trim().toUpperCase();
  }

  private String normalizeRole(String role) {
    String normalized = role == null ? "" : role.trim().toUpperCase();
    return switch (normalized) {
      case "PRIMARY", "AFFECTED", "MENTIONED" -> normalized;
      default -> "AFFECTED";
    };
  }

  private String normalizeEvidenceType(String evidenceType) {
    String normalized = evidenceType == null ? "" : evidenceType.trim().toUpperCase();
    return switch (normalized) {
      case "EXPLICIT", "INFERRED", "MIXED" -> normalized;
      default -> "INFERRED";
    };
  }

  private BigDecimal clampScore(BigDecimal score) {
    BigDecimal normalized = score == null ? BigDecimal.valueOf(50) : score;
    return normalized
      .max(BigDecimal.ZERO)
      .min(BigDecimal.valueOf(100))
      .setScale(4, RoundingMode.HALF_UP);
  }

  private List<ArticleCountryDetection> detectArticleCountries(
    ArticleEvidenceRow article,
    List<CountryAliasRow> aliases
  ) {
    Map<Long, ArticleCountryDetection> bestDetectionByCountry = new HashMap<>();
    String originalTitle = normalizeForSearch(article.originalTitle());
    String translatedTitle = normalizeForSearch(article.translatedTitleKo());
    String content = normalizeForSearch(article.originalContent());
    String category = normalizeForSearch(article.category());

    for (CountryAliasRow alias : aliases) {
      AliasMatchStrength strength = findAliasMatchStrength(
        alias,
        originalTitle,
        translatedTitle,
        content,
        category
      );
      if (strength == null) {
        continue;
      }

      BigDecimal score = BigDecimal
        .valueOf(35)
        .add(
          alias
            .weight()
            .multiply(BigDecimal.valueOf(strength.fieldWeight()))
            .multiply(BigDecimal.valueOf(60))
        )
        .min(BigDecimal.valueOf(100))
        .setScale(4, RoundingMode.HALF_UP);
      String role = strength.titleMatched()
        ? "PRIMARY"
        : score.compareTo(BigDecimal.valueOf(62)) >= 0 ? "AFFECTED" : "MENTIONED";

      ArticleCountryDetection detection = new ArticleCountryDetection(
        article.articleId(),
        alias.countryId(),
        role,
        score
      );
      bestDetectionByCountry.merge(
        alias.countryId(),
        detection,
        (current, next) -> next.score().compareTo(current.score()) > 0
          ? next
          : current
      );
    }

    return List.copyOf(bestDetectionByCountry.values());
  }

  private AliasMatchStrength findAliasMatchStrength(
    CountryAliasRow alias,
    String originalTitle,
    String translatedTitle,
    String content,
    String category
  ) {
    String normalizedAlias = normalizeForSearch(alias.normalizedAlias());
    if (normalizedAlias.isBlank()) {
      normalizedAlias = normalizeForSearch(alias.alias());
    }
    if (normalizedAlias.isBlank()) {
      return null;
    }

    if (
      containsNormalizedAlias(originalTitle, normalizedAlias) ||
      containsNormalizedAlias(translatedTitle, normalizedAlias)
    ) {
      return new AliasMatchStrength(1.0, true);
    }
    if (containsNormalizedAlias(content, normalizedAlias)) {
      return new AliasMatchStrength(0.82, false);
    }
    if (containsNormalizedAlias(category, normalizedAlias)) {
      return new AliasMatchStrength(0.38, false);
    }
    return null;
  }

  private boolean containsNormalizedAlias(String text, String alias) {
    if (text == null || text.isBlank()) {
      return false;
    }
    if (alias.codePoints().anyMatch(codePoint -> codePoint > 127)) {
      return text.contains(alias);
    }
    return (" " + text + " ").contains(" " + alias + " ");
  }

  private String normalizeForSearch(String value) {
    if (value == null || value.isBlank()) {
      return "";
    }

    StringBuilder builder = new StringBuilder(value.length());
    for (int index = 0; index < value.length(); index++) {
      char character = Character.toLowerCase(value.charAt(index));
      if (Character.isLetterOrDigit(character)) {
        builder.append(character);
      } else {
        builder.append(' ');
      }
    }
    return builder.toString().replaceAll("\\s+", " ").trim();
  }

  private void upsertArticleCountry(ArticleCountryDetection detection) {
    String sql = """
      INSERT INTO article_countries (article_id, country_id, role, score)
      VALUES (:articleId, :countryId, :role, :score)
      ON CONFLICT (article_id, country_id) DO UPDATE
      SET
        role = CASE
          WHEN EXCLUDED.score >= article_countries.score THEN EXCLUDED.role
          ELSE article_countries.role
        END,
        score = GREATEST(article_countries.score, EXCLUDED.score)
      """;

    jdbcTemplate.update(
      sql,
      new MapSqlParameterSource()
        .addValue("articleId", detection.articleId())
        .addValue("countryId", detection.countryId())
        .addValue("role", detection.role())
        .addValue("score", detection.score())
    );
  }

  private List<ExplicitIssueCountryAggregate> findExplicitIssueCountryAggregates(
    Collection<UUID> issueIds
  ) {
    String sql = """
      SELECT
        issue_summary_articles.issue_id,
        article_countries.country_id,
        countries.iso3 AS country_code,
        countries.name_ko AS country_name,
        MIN(
          CASE article_countries.role
            WHEN 'PRIMARY' THEN 1
            WHEN 'AFFECTED' THEN 2
            ELSE 3
          END
        ) AS role_rank,
        LEAST(
          100.0,
          (
            SUM(
              article_countries.score *
              CASE article_countries.role
                WHEN 'PRIMARY' THEN 1.0
                WHEN 'AFFECTED' THEN 0.82
                ELSE 0.65
              END *
              GREATEST(
                0.45,
                1.0 - ((issue_summary_articles.source_rank - 1) * 0.05)
              )
            ) / GREATEST(COUNT(DISTINCT issue_summary_articles.article_id), 1)
          ) +
          LEAST(COUNT(DISTINCT issue_summary_articles.article_id) * 3.0, 15.0) +
          LEAST(COUNT(DISTINCT articles.source_id) * 2.0, 10.0)
        ) AS score,
        COUNT(DISTINCT issue_summary_articles.article_id) AS evidence_article_count,
        COUNT(DISTINCT articles.source_id) AS source_count
      FROM issue_summary_articles
      JOIN article_countries
        ON article_countries.article_id = issue_summary_articles.article_id
      JOIN articles ON articles.id = issue_summary_articles.article_id
      JOIN countries ON countries.id = article_countries.country_id
      WHERE issue_summary_articles.issue_id IN (:issueIds)
      GROUP BY
        issue_summary_articles.issue_id,
        article_countries.country_id,
        countries.iso3,
        countries.name_ko
      """;

    return jdbcTemplate.query(
      sql,
      new MapSqlParameterSource("issueIds", issueIds),
      (rs, rowNum) -> new ExplicitIssueCountryAggregate(
        rs.getObject("issue_id", UUID.class),
        rs.getLong("country_id"),
        rs.getString("country_code"),
        rs.getString("country_name"),
        roleFromRank(rs.getInt("role_rank")),
        rs.getBigDecimal("score").setScale(4, RoundingMode.HALF_UP),
        rs.getInt("evidence_article_count"),
        rs.getInt("source_count")
      )
    );
  }

  private String buildInferenceSubject(
    IssueRelationTarget target,
    List<ArticleEvidenceRow> articles
  ) {
    StringBuilder builder = new StringBuilder(target.title());
    articles.stream().limit(5).forEach(article -> {
      builder.append(' ').append(article.originalTitle());
      builder.append(' ').append(article.translatedTitleKo());
      builder.append(' ').append(article.category());
    });
    return builder.toString();
  }

  private List<InferredCountryCandidate> inferCountries(
    String subject,
    Map<String, CountryRow> countryByCode
  ) {
    String normalizedSubject = normalizeForSearch(subject);
    List<InferredCountryCandidate> candidates = new ArrayList<>();

    if (matchesAny(normalizedSubject, "반도체", "chip", "semiconductor")) {
      addCandidate(candidates, countryByCode, "CHN", "PRIMARY", 58,
        "반도체 수출 규제와 공급망 이슈의 핵심 대상 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "TWN", "AFFECTED", 54,
        "반도체 생산 거점과 공급망 연결성이 높아 관련 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "KOR", "AFFECTED", 50,
        "반도체 공급망과 제조 생태계 관점에서 함께 영향을 받을 수 있습니다.");
      addCandidate(candidates, countryByCode, "JPN", "AFFECTED", 48,
        "반도체 소재와 장비 공급망 관점에서 관련 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "USA", "AFFECTED", 48,
        "반도체 기술·수출 통제 정책과 연결되는 국가로 추론됩니다.");
    }

    if (
      matchesAny(
        normalizedSubject,
        "원유",
        "opec",
        "호르무즈",
        "에너지",
        "oil",
        "energy"
      )
    ) {
      addCandidate(candidates, countryByCode, "SAU", "PRIMARY", 56,
        "원유와 에너지 공급 이슈에서 주요 산유국으로 추론됩니다.");
      addCandidate(candidates, countryByCode, "IRN", "AFFECTED", 50,
        "호르무즈 해협과 중동 에너지 리스크 관점에서 관련 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "USA", "AFFECTED", 45,
        "에너지 가격과 제재·안보 정책의 영향권에 있는 국가로 추론됩니다.");
    }

    if (
      matchesAny(
        normalizedSubject,
        "북한",
        "미사일",
        "핵",
        "north korea",
        "missile",
        "nuclear"
      )
    ) {
      addCandidate(candidates, countryByCode, "PRK", "PRIMARY", 60,
        "북한·미사일·핵 이슈의 직접 당사국으로 추론됩니다.");
      addCandidate(candidates, countryByCode, "KOR", "AFFECTED", 54,
        "한반도 안보 영향권에 있는 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "JPN", "AFFECTED", 48,
        "미사일·안보 영향권에 있는 주변 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "USA", "AFFECTED", 48,
        "동맹 안보 정책과 제재 대응 관점에서 관련 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "CHN", "AFFECTED", 42,
        "한반도 외교·안보 구도에서 관련 국가로 추론됩니다.");
    }

    if (matchesAny(normalizedSubject, "엔화", "일본 금리", "yen", "boj")) {
      addCandidate(candidates, countryByCode, "JPN", "PRIMARY", 56,
        "엔화와 일본 금리 흐름의 직접 관련 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "USA", "AFFECTED", 44,
        "미국 금리와 달러 흐름이 일본 금융시장에 영향을 줄 수 있습니다.");
      addCandidate(candidates, countryByCode, "KOR", "AFFECTED", 42,
        "환율과 수출 경쟁 환경에서 함께 관찰할 국가로 추론됩니다.");
    }

    if (matchesAny(normalizedSubject, "대만해협", "taiwan strait")) {
      addCandidate(candidates, countryByCode, "CHN", "PRIMARY", 60,
        "대만해협 긴장의 핵심 당사국으로 추론됩니다.");
      addCandidate(candidates, countryByCode, "TWN", "PRIMARY", 60,
        "대만해협 긴장의 직접 당사국으로 추론됩니다.");
      addCandidate(candidates, countryByCode, "USA", "AFFECTED", 50,
        "인도태평양 안보 정책과 연결되는 국가로 추론됩니다.");
      addCandidate(candidates, countryByCode, "JPN", "AFFECTED", 44,
        "동아시아 안보 영향권에 있는 국가로 추론됩니다.");
    }

    return candidates;
  }

  private boolean matchesAny(String subject, String... keywords) {
    for (String keyword : keywords) {
      if (containsNormalizedAlias(subject, normalizeForSearch(keyword))) {
        return true;
      }
    }
    return false;
  }

  private void addCandidate(
    List<InferredCountryCandidate> candidates,
    Map<String, CountryRow> countryByCode,
    String countryCode,
    String role,
    int score,
    String reason
  ) {
    CountryRow country = countryByCode.get(countryCode);
    if (country == null) {
      return;
    }
    candidates.add(
      new InferredCountryCandidate(
        country.id(),
        country.countryCode(),
        country.name(),
        role,
        BigDecimal.valueOf(score),
        reason
      )
    );
  }

  private void replaceIssueCountries(
    Collection<UUID> issueIds,
    Map<UUID, Map<Long, IssueCountryAccumulator>> relationByIssue
  ) {
    jdbcTemplate.update(
      "DELETE FROM issue_countries WHERE issue_id IN (:issueIds)",
      new MapSqlParameterSource("issueIds", issueIds)
    );

    String insertSql = """
      INSERT INTO issue_countries (
        issue_id,
        country_id,
        role,
        score,
        evidence_article_count,
        source_count,
        evidence_type,
        reason,
        created_at,
        updated_at
      )
      VALUES (
        :issueId,
        :countryId,
        :role,
        :score,
        :evidenceArticleCount,
        :sourceCount,
        :evidenceType,
        :reason,
        NOW(),
        NOW()
      )
      """;

    for (Map.Entry<UUID, Map<Long, IssueCountryAccumulator>> issueEntry :
      relationByIssue.entrySet()) {
      for (IssueCountryAccumulator relation : issueEntry.getValue().values()) {
        jdbcTemplate.update(
          insertSql,
          new MapSqlParameterSource()
            .addValue("issueId", issueEntry.getKey())
            .addValue("countryId", relation.countryId())
            .addValue("role", relation.role())
            .addValue("score", relation.score())
            .addValue(
              "evidenceArticleCount",
              relation.evidenceArticleCount()
            )
            .addValue("sourceCount", relation.sourceCount())
            .addValue("evidenceType", relation.evidenceType())
            .addValue("reason", relation.reason())
        );
      }
    }
  }

  private boolean isRootIssue(IssueRelationTarget target) {
    return "ROOT".equalsIgnoreCase(target.issueType());
  }

  private String roleFromRank(int rank) {
    return switch (rank) {
      case 1 -> "PRIMARY";
      case 2 -> "AFFECTED";
      default -> "MENTIONED";
    };
  }

  private static int rolePriority(String role) {
    return switch (role) {
      case "PRIMARY" -> 1;
      case "AFFECTED" -> 2;
      default -> 3;
    };
  }

  private record IssueRelationTarget(
    UUID id,
    UUID parentId,
    String issueType,
    String title
  ) {}

  private record ArticleEvidenceRow(
    UUID issueId,
    BigDecimal clusterScore,
    UUID articleId,
    String originalTitle,
    String translatedTitleKo,
    String originalContent,
    String category,
    long sourceId
  ) {}

  private record CountryAliasRow(
    long countryId,
    String countryCode,
    String alias,
    String normalizedAlias,
    String aliasType,
    BigDecimal weight
  ) {}

  private record CountryRow(long id, String countryCode, String name) {}

  private record AliasMatchStrength(double fieldWeight, boolean titleMatched) {}

  private record ArticleCountryDetection(
    UUID articleId,
    long countryId,
    String role,
    BigDecimal score
  ) {}

  private record ExplicitIssueCountryAggregate(
    UUID issueId,
    long countryId,
    String countryCode,
    String countryName,
    String role,
    BigDecimal score,
    int evidenceArticleCount,
    int sourceCount
  ) {}

  private record InferredCountryCandidate(
    long countryId,
    String countryCode,
    String countryName,
    String role,
    BigDecimal score,
    String reason
  ) {}

  private record IssueCountryAccumulator(
    long countryId,
    String role,
    BigDecimal score,
    int evidenceArticleCount,
    int sourceCount,
    String evidenceType,
    String reason
  ) {
    static IssueCountryAccumulator fromExplicit(
      ExplicitIssueCountryAggregate aggregate
    ) {
      return new IssueCountryAccumulator(
        aggregate.countryId(),
        aggregate.role(),
        aggregate.score(),
        aggregate.evidenceArticleCount(),
        aggregate.sourceCount(),
        "EXPLICIT",
        null
      );
    }

    static IssueCountryAccumulator fromInferred(
      InferredCountryCandidate candidate
    ) {
      return new IssueCountryAccumulator(
        candidate.countryId(),
        candidate.role(),
        candidate.score(),
        0,
        0,
        "INFERRED",
        null
      );
    }

    IssueCountryAccumulator merge(IssueCountryAccumulator other) {
      String mergedRole =
        rolePriority(role) <= rolePriority(other.role) ? role : other.role;
      BigDecimal mergedScore = score
        .max(other.score)
        .add(BigDecimal.valueOf(5))
        .min(BigDecimal.valueOf(100))
        .setScale(4, RoundingMode.HALF_UP);
      String mergedEvidenceType =
        evidenceArticleCount > 0 || other.evidenceArticleCount > 0
          ? "MIXED"
          : "INFERRED";
      return new IssueCountryAccumulator(
        countryId,
        mergedRole,
        mergedScore,
        Math.max(evidenceArticleCount, other.evidenceArticleCount),
        Math.max(sourceCount, other.sourceCount),
        mergedEvidenceType,
        null
      );
    }
  }

  public record AiIssueCountrySelection(
    String countryCode,
    String role,
    BigDecimal score,
    int evidenceArticleCount,
    int sourceCount,
    String evidenceType,
    String reason,
    List<UUID> supportingArticleIds
  ) {}
}
