package zigubon.backend.domain.issue.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record IssueFeedItemResponse(
  String id,
  String title,
  String summary,
  String background,
  IssueSummaryStatusResponse summaryStatus,
  BigDecimal hotScore,
  List<IssueCountryResponse> relatedCountries,
  List<ArticleSummaryResponse> summaryArticles,
  List<SubIssueFeedItemResponse> subIssues
) {}
