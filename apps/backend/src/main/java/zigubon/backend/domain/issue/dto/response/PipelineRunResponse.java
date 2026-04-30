package zigubon.backend.domain.issue.dto.response;

import java.time.OffsetDateTime;

public record PipelineRunResponse(String id, OffsetDateTime runAt) {}
