package zigubon.backend.domain.issue.service;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;
import zigubon.backend.domain.issue.dto.request.IssueDetailEnsureRequest;
import zigubon.backend.domain.issue.dto.response.IssueCountryResponse;
import zigubon.backend.domain.issue.dto.response.IssueDetailEnsureResponse;
import zigubon.backend.domain.issue.dto.response.IssueDetailSectionResponse;
import zigubon.backend.domain.issue.dto.response.IssueDetailSummaryResponse;
import zigubon.backend.domain.issue.dto.response.PersonalizedIssueSummaryResponse;
import zigubon.backend.domain.issue.dto.response.IssueSummaryGenerationResponse;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository;
import zigubon.backend.domain.issue.repository.CountryIssueFeedRepository.IssueSummaryDetailRow;
import zigubon.backend.global.exception.BusinessException;

@Service
public class IssueDetailEnsureService {

  private static final String SECTION_SUMMARY = "SUMMARY";
  private static final String SECTION_BACKGROUND = "BACKGROUND";
  private static final String SECTION_RELATED_COUNTRIES = "RELATED_COUNTRIES";
  private static final String SECTION_PERSONALIZED = "PERSONALIZED";

  private final IssueSummaryGenerationService issueSummaryGenerationService;
  private final CountryIssueFeedService countryIssueFeedService;
  private final PersonalizedIssueSummaryService personalizedIssueSummaryService;
  private final CountryIssueFeedRepository countryIssueFeedRepository;

  public IssueDetailEnsureService(
    IssueSummaryGenerationService issueSummaryGenerationService,
    CountryIssueFeedService countryIssueFeedService,
    PersonalizedIssueSummaryService personalizedIssueSummaryService,
    CountryIssueFeedRepository countryIssueFeedRepository
  ) {
    this.issueSummaryGenerationService = issueSummaryGenerationService;
    this.countryIssueFeedService = countryIssueFeedService;
    this.personalizedIssueSummaryService = personalizedIssueSummaryService;
    this.countryIssueFeedRepository = countryIssueFeedRepository;
  }

  public IssueDetailEnsureResponse ensureIssueDetail(
    UUID issueId,
    IssueDetailEnsureRequest request,
    String requestId,
    String traceId,
    String userId
  ) {
    IssueDetailEnsureRequest safeRequest = request == null
      ? new IssueDetailEnsureRequest(null, null, false, null)
      : request;
    Set<String> sections = normalizeSections(safeRequest);
    List<IssueDetailSectionResponse> sectionResults = new ArrayList<>();
    List<IssueCountryResponse> relatedCountries = List.of();
    PersonalizedIssueSummaryResponse personalizedSummary = null;

    boolean summaryRequired =
      sections.contains(SECTION_SUMMARY) ||
      sections.contains(SECTION_BACKGROUND) ||
      sections.contains(SECTION_RELATED_COUNTRIES);
    if (summaryRequired) {
      sectionResults.add(
        ensureSummary(
          issueId,
          Boolean.TRUE.equals(safeRequest.force()),
          requestId,
          traceId,
          userId
        )
      );
    }

    IssueDetailSummaryResponse summary = findIssueDetailSummary(issueId);

    if (sections.contains(SECTION_RELATED_COUNTRIES)) {
      try {
        relatedCountries = countryIssueFeedService.generateIssueRelatedCountries(
          issueId,
          safeRequest.countryCode(),
          requestId,
          traceId,
          userId
        );
        sectionResults.add(
          new IssueDetailSectionResponse(
            SECTION_RELATED_COUNTRIES,
            "READY",
            "READY"
          )
        );
      } catch (BusinessException exception) {
        sectionResults.add(
          new IssueDetailSectionResponse(
            SECTION_RELATED_COUNTRIES,
            "FAILED",
            exception.getErrorCode().getCode()
          )
        );
      }
    }

    if (sections.contains(SECTION_PERSONALIZED)) {
      if (!hasText(userId)) {
        sectionResults.add(
          new IssueDetailSectionResponse(
            SECTION_PERSONALIZED,
            "LOGIN_REQUIRED",
            "LOGIN_REQUIRED"
          )
        );
      } else {
        try {
          personalizedSummary =
            personalizedIssueSummaryService.getOrCreatePersonalizedSummary(
              issueId,
              UUID.fromString(userId),
              safeRequest.personaId(),
              requestId,
              traceId
            );
          sectionResults.add(
            new IssueDetailSectionResponse(
              SECTION_PERSONALIZED,
              "READY",
              personalizedSummary.cached() ? "CACHED" : "GENERATED"
            )
          );
        } catch (BusinessException exception) {
          sectionResults.add(
            new IssueDetailSectionResponse(
              SECTION_PERSONALIZED,
              "FAILED",
              exception.getErrorCode().getCode()
            )
          );
        }
      }
    }

    return new IssueDetailEnsureResponse(
      issueId.toString(),
      summary,
      relatedCountries,
      personalizedSummary,
      sectionResults
    );
  }

  private IssueDetailSectionResponse ensureSummary(
    UUID issueId,
    boolean force,
    String requestId,
    String traceId,
    String userId
  ) {
    try {
      if (force) {
        IssueSummaryGenerationResponse response =
          issueSummaryGenerationService.generateIssueSummary(
            issueId,
            requestId,
            traceId,
            userId
          );
        return new IssueDetailSectionResponse(
          SECTION_SUMMARY,
          response.status(),
          "FORCED"
        );
      }

      IssueSummaryGenerationService.IssueSummaryEnsureResult result =
        issueSummaryGenerationService.ensureIssueSummary(
          issueId,
          requestId,
          traceId,
          userId
        );
      return new IssueDetailSectionResponse(
        SECTION_SUMMARY,
        result.status(),
        result.reason()
      );
    } catch (BusinessException exception) {
      return new IssueDetailSectionResponse(
        SECTION_SUMMARY,
        "FAILED",
        exception.getErrorCode().getCode()
      );
    }
  }

  private IssueDetailSummaryResponse findIssueDetailSummary(UUID issueId) {
    return countryIssueFeedRepository
      .findIssueSummaryDetail(issueId)
      .map(this::toIssueDetailSummaryResponse)
      .orElse(null);
  }

  private IssueDetailSummaryResponse toIssueDetailSummaryResponse(
    IssueSummaryDetailRow row
  ) {
    return new IssueDetailSummaryResponse(
      row.id().toString(),
      row.issueType(),
      row.summary(),
      row.background(),
      row.keywords(),
      row.status(),
      row.promptVersion(),
      row.model(),
      row.fallbackType(),
      row.sourceArticleCount(),
      row.usedArticleCount()
    );
  }

  private Set<String> normalizeSections(IssueDetailEnsureRequest request) {
    List<String> requestedSections = request == null ? null : request.sections();
    if (requestedSections == null || requestedSections.isEmpty()) {
      return new LinkedHashSet<>(
        List.of(SECTION_SUMMARY, SECTION_BACKGROUND, SECTION_RELATED_COUNTRIES)
      );
    }

    Set<String> sections = new LinkedHashSet<>();
    for (String section : requestedSections) {
      if (!hasText(section)) {
        continue;
      }
      String normalized = section.trim().toUpperCase(Locale.ROOT);
      if ("RELATED".equals(normalized) || "COUNTRIES".equals(normalized)) {
        normalized = SECTION_RELATED_COUNTRIES;
      }
      if (
        SECTION_SUMMARY.equals(normalized) ||
        SECTION_BACKGROUND.equals(normalized) ||
        SECTION_RELATED_COUNTRIES.equals(normalized) ||
        SECTION_PERSONALIZED.equals(normalized)
      ) {
        sections.add(normalized);
      }
    }

    if (sections.isEmpty()) {
      sections.add(SECTION_SUMMARY);
      sections.add(SECTION_BACKGROUND);
      sections.add(SECTION_RELATED_COUNTRIES);
    }
    return sections;
  }

  private boolean hasText(String value) {
    return value != null && !value.isBlank();
  }
}
