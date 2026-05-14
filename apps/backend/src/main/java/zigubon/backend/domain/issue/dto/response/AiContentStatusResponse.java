package zigubon.backend.domain.issue.dto.response;

public record AiContentStatusResponse(String status, String displayMessage) {
  public static final String READY = "READY";
  public static final String PENDING = "PENDING";
  public static final String PROCESSING = "PROCESSING";
  public static final String FAILED = "FAILED";
  public static final String SKIPPED = "SKIPPED";

  public static AiContentStatusResponse ready(String displayMessage) {
    return new AiContentStatusResponse(READY, displayMessage);
  }

  public static AiContentStatusResponse pending(String displayMessage) {
    return new AiContentStatusResponse(PENDING, displayMessage);
  }

  public static AiContentStatusResponse processing(String displayMessage) {
    return new AiContentStatusResponse(PROCESSING, displayMessage);
  }

  public static AiContentStatusResponse failed(String displayMessage) {
    return new AiContentStatusResponse(FAILED, displayMessage);
  }

  public static AiContentStatusResponse skipped(String displayMessage) {
    return new AiContentStatusResponse(SKIPPED, displayMessage);
  }
}
