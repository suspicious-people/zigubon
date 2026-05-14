package zigubon.backend.domain.issue.dto.response;

import java.util.List;

public record PipelineRunTimelineResponse(List<PipelineRunResponse> runs) {}
