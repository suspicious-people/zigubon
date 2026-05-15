package zigubon.backend.domain.issue.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record IssueCountryResponse(
  String countryCode,
  String countryName,
  String role,
  BigDecimal score,
  Integer evidenceArticleCount,
  Integer sourceCount,
  String evidenceType,
  String description,
  List<ArticleSummaryResponse> articles
) {}
