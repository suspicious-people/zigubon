package zigubon.backend.domain.issue.controller;

import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import zigubon.backend.domain.issue.dto.response.CountryCatalogResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueFeedResponse;
import zigubon.backend.domain.issue.dto.response.CountryIssueOverviewResponse;
import zigubon.backend.domain.issue.dto.response.CountryPerspectiveSearchCountryResponse;
import zigubon.backend.domain.issue.service.CountryIssueFeedService;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping("/api/countries")
public class CountryIssueFeedController {

  private final CountryIssueFeedService countryIssueFeedService;

  public CountryIssueFeedController(CountryIssueFeedService countryIssueFeedService) {
    this.countryIssueFeedService = countryIssueFeedService;
  }

  @GetMapping
  public ApiResponse<List<CountryCatalogResponse>> getActiveCountries() {
    return ApiResponse.success(countryIssueFeedService.getActiveCountries());
  }

  @GetMapping("/perspective-search")
  public ApiResponse<List<CountryPerspectiveSearchCountryResponse>> getPerspectiveSearchCountries() {
    return ApiResponse.success(
      countryIssueFeedService.getPerspectiveSearchCountries()
    );
  }

  @GetMapping("/issues/overview")
  public ApiResponse<List<CountryIssueOverviewResponse>> getCountryIssueOverview(
    @RequestParam(value = "pipelineRunId", required = false) Long pipelineRunId,
    @RequestParam(value = "asOf", required = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    OffsetDateTime asOf
  ) {
    return ApiResponse.success(
      countryIssueFeedService.getCountryIssueOverview(pipelineRunId, asOf)
    );
  }

  @GetMapping("/{countryCode}/issues")
  public ApiResponse<CountryIssueFeedResponse> getCountryIssues(
    @PathVariable String countryCode,
    @RequestParam(value = "pipelineRunId", required = false) Long pipelineRunId,
    @RequestParam(value = "asOf", required = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    OffsetDateTime asOf
  ) {
    return ApiResponse.success(
      countryIssueFeedService.getCountryIssueFeed(
        countryCode,
        pipelineRunId,
        asOf
      )
    );
  }
}
