package zigubon.backend.global.exception;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import zigubon.backend.global.dto.ApiResponse;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

  @ExceptionHandler(BusinessException.class)
  public ResponseEntity<Object> handleBusinessException(
    BusinessException e,
    HttpServletRequest request
  ) {
    ErrorCode errorCode = e.getErrorCode();
    if (isSseRequest(request)) {
      log.warn(
        "BusinessException on SSE. uri={} code={}",
        request.getRequestURI(),
        errorCode.getCode()
      );
      return ResponseEntity.status(errorCode.getStatus()).build();
    }

    if (errorCode.getStatus().is4xxClientError()) {
      if (errorCode.getStatus().value() == 401) {
        log.debug(
          "BusinessException. uri={} code={} status={} message={}",
          request.getRequestURI(),
          errorCode.getCode(),
          errorCode.getStatus().value(),
          errorCode.getMessage()
        );
      } else {
        log.warn(
          "BusinessException. uri={} code={} status={} message={}",
          request.getRequestURI(),
          errorCode.getCode(),
          errorCode.getStatus().value(),
          errorCode.getMessage()
        );
      }
    } else {
      log.error("BusinessException", e);
    }
    String message = e.getMessage() != null
      ? e.getMessage()
      : errorCode.getMessage();
    return ResponseEntity
      .status(errorCode.getStatus())
      .contentType(MediaType.APPLICATION_JSON)
      .body(ApiResponse.error(errorCode.getCode(), message));
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<Object> handleValidationException(
    MethodArgumentNotValidException e,
    HttpServletRequest request
  ) {
    if (isSseRequest(request)) {
      log.warn(
        "ValidationException on SSE. uri={} message={}",
        request.getRequestURI(),
        e.getMessage()
      );
      return ResponseEntity.badRequest().build();
    }

    log.error("ValidationException", e);
    String errorMessage = e
      .getBindingResult()
      .getAllErrors()
      .get(0)
      .getDefaultMessage();
    return ResponseEntity.badRequest().body(
      ApiResponse.error("VAL-001", errorMessage)
    );
  }

  @ExceptionHandler(ResponseStatusException.class)
  public ResponseEntity<Object> handleResponseStatusException(
    ResponseStatusException e,
    HttpServletRequest request
  ) {
    if (isSseRequest(request)) {
      log.warn(
        "ResponseStatusException on SSE. uri={} status={}",
        request.getRequestURI(),
        e.getStatusCode()
      );
      return ResponseEntity.status(e.getStatusCode()).build();
    }

    String reason = e.getReason() != null ? e.getReason() : "Request failed.";
    return ResponseEntity.status(e.getStatusCode()).body(
      ApiResponse.error("HTTP-" + e.getStatusCode().value(), reason)
    );
  }

  @ExceptionHandler(
    org.springframework.web.context.request.async
      .AsyncRequestNotUsableException.class
  )
  public ResponseEntity<Void> handleAsyncRequestNotUsableException(
    org.springframework.web.context.request.async.AsyncRequestNotUsableException e
  ) {
    log.debug("Client disconnected during async request: {}", e.getMessage());
    return null;
  }

  @ExceptionHandler(NoResourceFoundException.class)
  public ResponseEntity<Object> handleNoResourceFoundException(
    NoResourceFoundException e,
    HttpServletRequest request
  ) {
    if (isSseRequest(request)) {
      return ResponseEntity.notFound().build();
    }
    log.warn("No static resource. uri={}", request.getRequestURI());
    return ResponseEntity.status(404).body(
      ApiResponse.error("HTTP-404", "Not Found")
    );
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<Object> handleException(
    Exception e,
    HttpServletRequest request
  ) {
    if (e == null) {
      return ResponseEntity.internalServerError().body(
        ApiResponse.error("SYS-001", "An internal server error occurred.")
      );
    }

    if (isClientAbortException(e)) {
      log.debug(
        "Client disconnected. uri={} message={}",
        request.getRequestURI(),
        e.getMessage()
      );
      return ResponseEntity.noContent().build();
    }

    if (isSseRequest(request)) {
      log.warn(
        "Unhandled exception on SSE. uri={} message={}",
        request.getRequestURI(),
        e.getMessage()
      );
      return ResponseEntity.internalServerError().build();
    }

    log.error("Exception", e);
    return ResponseEntity.internalServerError().body(
      ApiResponse.error("SYS-001", "An internal server error occurred.")
    );
  }

  private boolean isSseRequest(HttpServletRequest request) {
    String accept = request.getHeader("Accept");
    if (accept != null && accept.contains(MediaType.TEXT_EVENT_STREAM_VALUE)) {
      return true;
    }

    Object producible = request.getAttribute(
      HandlerMapping.PRODUCIBLE_MEDIA_TYPES_ATTRIBUTE
    );
    if (producible instanceof Set<?> mediaTypes) {
      for (Object mediaType : mediaTypes) {
        if (
          mediaType instanceof MediaType value &&
          value.includes(MediaType.TEXT_EVENT_STREAM)
        ) {
          return true;
        }
      }
    }

    String uri = request.getRequestURI();
    return uri != null && uri.contains("/api/market-data/realtime/sse");
  }

  private boolean isClientAbortException(Throwable throwable) {
    Throwable current = throwable;
    while (current != null) {
      String message = current.getMessage();
      if (message != null) {
        String lower = message.toLowerCase();
        if (
          lower.contains("broken pipe") ||
          lower.contains("connection reset by peer") ||
          message.contains("현재 연결은 사용자의 호스트 시스템의 소프트웨어")
        ) {
          return true;
        }
      }
      current = current.getCause();
    }
    return false;
  }
}
