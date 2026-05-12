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
    "일반 AI 요약은 상위 이슈에 대해서만 생성할 수 있습니다."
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
