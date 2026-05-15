package zigubon.backend.domain.ai.dto.request;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record AiNewsSummaryRequest(
  String issue_id,
  String issue_type,
  String title,
  List<String> keywords,
  String country_code,
  String country_name,
  Integer article_count,
  BigDecimal hot_score,
  List<AiNewsSummaryArticleRequest> articles
) {
  public AiNewsSummaryRequest {
    issue_id = normalize(issue_id);
    issue_type = normalize(issue_type);
    title = normalize(title);
    keywords = keywords == null ? List.of() : List.copyOf(keywords);
    country_code = normalize(country_code);
    country_name = normalize(country_name);
    articles = articles == null ? List.of() : List.copyOf(articles);
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }

  public record AiNewsSummaryArticleRequest(
    String id,
    String title,
    String content,
    String url,
    String source_name,
    OffsetDateTime published_at,
    String language,
    String category,
    BigDecimal cluster_score,
    BigDecimal vector_similarity
  ) {
    public AiNewsSummaryArticleRequest {
      id = normalize(id);
      title = normalize(title);
      content = normalize(content);
      url = normalize(url);
      source_name = normalize(source_name);
      language = normalize(language);
      category = normalize(category);
    }
  }
}
