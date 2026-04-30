package zigubon.backend.domain.issue.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record SubIssueFeedItemResponse(
  String id,
  String title,
  String summary,
  BigDecimal hotScore,
  List<ArticleSummaryResponse> summaryArticles
) {}
