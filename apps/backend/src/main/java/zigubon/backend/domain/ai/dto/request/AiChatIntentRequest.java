package zigubon.backend.domain.ai.dto.request;

import java.util.List;
import java.util.Objects;

public record AiChatIntentRequest(String message, AiChatIntentContext context) {
  public AiChatIntentRequest {
    message = message == null ? "" : message.trim();
  }

  public AiChatIntentContext normalizedContext() {
    return context == null ? AiChatIntentContext.empty() : context;
  }

  public record AiChatIntentContext(
    String previous_intent,
    String previous_weather_location_name,
    String active_country_id,
    String selected_country_id,
    String selected_issue_id,
    String selected_sub_issue_id,
    String current_date,
    String current_date_time,
    String active_modal_type,
    String active_panel_type,
    List<ContextIssueItem> visible_issue_list,
    List<ContextSubIssueItem> visible_sub_issue_list
  ) {
    public AiChatIntentContext {
      previous_intent = normalize(previous_intent);
      previous_weather_location_name = normalize(previous_weather_location_name);
      active_country_id = normalize(active_country_id);
      selected_country_id = normalize(selected_country_id);
      selected_issue_id = normalize(selected_issue_id);
      selected_sub_issue_id = normalize(selected_sub_issue_id);
      current_date = normalize(current_date);
      current_date_time = normalize(current_date_time);
      active_modal_type = normalize(active_modal_type);
      active_panel_type = normalize(active_panel_type);
      visible_issue_list = normalizeIssueList(visible_issue_list);
      visible_sub_issue_list = normalizeSubIssueList(visible_sub_issue_list);
    }

    private static AiChatIntentContext empty() {
      return new AiChatIntentContext(
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        List.of(),
        List.of()
      );
    }
  }

  public record ContextIssueItem(
    Integer index,
    String issue_id,
    String title_ko,
    String country_id
  ) {
    public ContextIssueItem {
      issue_id = normalize(issue_id);
      title_ko = normalize(title_ko);
      country_id = normalize(country_id);
    }

    private boolean isUsable() {
      return (
        index != null &&
        index > 0 &&
        issue_id != null &&
        title_ko != null &&
        country_id != null
      );
    }
  }

  public record ContextSubIssueItem(
    Integer index,
    String sub_issue_id,
    String title_ko,
    String parent_issue_id
  ) {
    public ContextSubIssueItem {
      sub_issue_id = normalize(sub_issue_id);
      title_ko = normalize(title_ko);
      parent_issue_id = normalize(parent_issue_id);
    }

    private boolean isUsable() {
      return (
        index != null &&
        index > 0 &&
        sub_issue_id != null &&
        title_ko != null &&
        parent_issue_id != null
      );
    }
  }

  private static List<ContextIssueItem> normalizeIssueList(
    List<ContextIssueItem> items
  ) {
    if (items == null || items.isEmpty()) {
      return List.of();
    }

    return items
      .stream()
      .filter(Objects::nonNull)
      .filter(ContextIssueItem::isUsable)
      .limit(10)
      .toList();
  }

  private static List<ContextSubIssueItem> normalizeSubIssueList(
    List<ContextSubIssueItem> items
  ) {
    if (items == null || items.isEmpty()) {
      return List.of();
    }

    return items
      .stream()
      .filter(Objects::nonNull)
      .filter(ContextSubIssueItem::isUsable)
      .limit(10)
      .toList();
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }

    String normalized = value.trim();
    return normalized.isBlank() ? null : normalized;
  }
}
