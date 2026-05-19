package zigubon.backend.domain.issue.dto.response;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record IssueFeedItemResponse(
  String id,
  String title,
  String summary,
  String background,
  List<String> keywords,
  OffsetDateTime firstDetectedAt,
  OffsetDateTime lastDetectedAt,
  IssueSummaryStatusResponse summaryStatus,
  BigDecimal hotScore,
  List<IssueCountryResponse> relatedCountries,
  List<ArticleSummaryResponse> summaryArticles,
  List<SubIssueFeedItemResponse> subIssues
) {
  public IssueFeedItemResponse(
    String id,
    String title,
    String summary,
    String background,
    IssueSummaryStatusResponse summaryStatus,
    BigDecimal hotScore,
    List<IssueCountryResponse> relatedCountries,
    List<ArticleSummaryResponse> summaryArticles,
    List<SubIssueFeedItemResponse> subIssues
  ) {
    this(
      id,
      title,
      summary,
      background,
      List.of(),
      null,
      null,
      summaryStatus,
      hotScore,
      relatedCountries,
      summaryArticles,
      subIssues
    );
  }
}
