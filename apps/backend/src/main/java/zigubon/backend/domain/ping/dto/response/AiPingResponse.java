package zigubon.backend.domain.ping.dto.response;

public record AiPingResponse(
        boolean reachable,
        Integer httpStatus,
        String aiStatus,
        String aiService,
        String detail,
        String checkedAt
) {
}
