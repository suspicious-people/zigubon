package zigubon.backend.domain.ai.exception;

import org.springframework.http.HttpStatus;
import zigubon.backend.global.exception.ErrorCode;

public enum AiErrorCode implements ErrorCode {
  AI_BAD_REQUEST("AI-400", HttpStatus.BAD_REQUEST, "AI request is invalid."),
  AI_UPSTREAM_TIMEOUT(
    "AI-504",
    HttpStatus.GATEWAY_TIMEOUT,
    "AI service request timed out."
  ),
  AI_UPSTREAM_UNAVAILABLE(
    "AI-503",
    HttpStatus.SERVICE_UNAVAILABLE,
    "AI service is unavailable."
  ),
  AI_UPSTREAM_INVALID_RESPONSE(
    "AI-502",
    HttpStatus.BAD_GATEWAY,
    "AI service returned an invalid response."
  ),
  AI_UPSTREAM_ERROR(
    "AI-500",
    HttpStatus.BAD_GATEWAY,
    "AI service request failed."
  );

  private final String code;
  private final HttpStatus status;
  private final String message;

  AiErrorCode(String code, HttpStatus status, String message) {
    this.code = code;
    this.status = status;
    this.message = message;
  }

  @Override
  public String getCode() {
    return code;
  }

  @Override
  public HttpStatus getStatus() {
    return status;
  }

  @Override
  public String getMessage() {
    return message;
  }
}
