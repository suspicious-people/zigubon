package zigubon.backend.domain.ping.dto.response;

public record PingResponse(
        String message,
        String timestamp
) {
}
