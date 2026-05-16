package zigubon.backend.domain.issue.dto.request;

import java.util.List;

public record IssueDetailEnsureRequest(
  String countryCode,
  List<String> sections,
  Boolean force,
  String personaId
) {}
