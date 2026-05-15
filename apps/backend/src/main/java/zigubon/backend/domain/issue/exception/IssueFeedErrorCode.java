package zigubon.backend.domain.issue.exception;

import org.springframework.http.HttpStatus;
import zigubon.backend.global.exception.ErrorCode;

public enum IssueFeedErrorCode implements ErrorCode {
  COUNTRY_NOT_FOUND(
    "COUNTRY_NOT_FOUND",
    HttpStatus.NOT_FOUND,
    "존재하지 않는 국가 코드입니다."
  ),
  ISSUE_NOT_FOUND(
    "ISSUE_NOT_FOUND",
    HttpStatus.NOT_FOUND,
    "존재하지 않는 이슈입니다."
  ),
  ISSUE_SUMMARY_SOURCE_NOT_FOUND(
    "ISSUE_SUMMARY_SOURCE_NOT_FOUND",
    HttpStatus.BAD_REQUEST,
    "요약에 사용할 근거 기사가 없습니다."
  ),
  ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND(
    "ISSUE_SUMMARY_RELEVANT_SOURCE_NOT_FOUND",
    HttpStatus.BAD_REQUEST,
    "이슈와 관련된 요약 근거 기사가 없습니다."
  ),
  ISSUE_SUMMARY_UNSUPPORTED_ISSUE_TYPE(
    "ISSUE_SUMMARY_UNSUPPORTED_ISSUE_TYPE",
    HttpStatus.BAD_REQUEST,
    "요약 생성을 지원하지 않는 이슈 유형입니다."
  ),
  ISSUE_SUMMARY_AI_FALLBACK_NOT_CACHEABLE(
    "ISSUE_SUMMARY_AI_FALLBACK_NOT_CACHEABLE",
    HttpStatus.SERVICE_UNAVAILABLE,
    "AI 요약 서버가 정상 요약 대신 대체 응답을 반환했습니다."
  ),
  PIPELINE_RUN_NOT_FOUND(
    "PIPELINE_RUN_NOT_FOUND",
    HttpStatus.NOT_FOUND,
    "존재하지 않는 pipeline run입니다."
  );

  private final String code;
  private final HttpStatus status;
  private final String message;

  IssueFeedErrorCode(String code, HttpStatus status, String message) {
    this.code = code;
    this.status = status;
    this.message = message;
  }

  @Override
  public HttpStatus getStatus() {
    return status;
  }

  @Override
  public String getCode() {
    return code;
  }

  @Override
  public String getMessage() {
    return message;
  }
}
