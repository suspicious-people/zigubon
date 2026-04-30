package zigubon.backend.global.ai;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class AiServiceUrlResolver {

  private final String normalizedBaseUrl;

  public AiServiceUrlResolver(
    @Value("${AI_SERVICE_BASE_URL:http://localhost:8000}") String aiServiceBaseUrl
  ) {
    String temp = aiServiceBaseUrl != null ? aiServiceBaseUrl : "";
    while (temp.endsWith("/")) {
      temp = temp.substring(0, temp.length() - 1);
    }
    this.normalizedBaseUrl = temp;
  }

  public String baseUrl() {
    return normalizedBaseUrl;
  }

  public String buildUrl(String path) {
    if (path == null || path.isBlank()) {
      return normalizedBaseUrl;
    }

    return path.startsWith("/")
      ? normalizedBaseUrl + path
      : normalizedBaseUrl + "/" + path;
  }
}
