package zigubon.backend.domain.issue.controller;

import java.time.OffsetDateTime;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import zigubon.backend.domain.issue.dto.response.PipelineRunTimelineResponse;
import zigubon.backend.domain.issue.service.CountryIssueFeedService;
import zigubon.backend.global.dto.ApiResponse;

@RestController
@RequestMapping({ "/api/pipeline-runs", "/api/v1/pipeline-runs" })
public class PipelineRunController {

  private final CountryIssueFeedService countryIssueFeedService;

  public PipelineRunController(CountryIssueFeedService countryIssueFeedService) {
    this.countryIssueFeedService = countryIssueFeedService;
  }

  @GetMapping("/timeline")
  public ApiResponse<PipelineRunTimelineResponse> getPipelineRunTimeline(
    @RequestParam(value = "from", required = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    OffsetDateTime from,
    @RequestParam(value = "to", required = false)
    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    OffsetDateTime to
  ) {
    return ApiResponse.success(
      countryIssueFeedService.getPipelineRunTimeline(from, to)
    );
  }
}
