package zigubon.backend.domain.ai.dto.response;

import java.util.List;

public record TtsVoiceSettingsResponse(
  List<TtsVoiceOptionResponse> voices,
  String selectedVoiceKey
) {
  public record TtsVoiceOptionResponse(
    String voiceKey,
    String displayNameKo,
    String descriptionKo,
    boolean defaultVoice
  ) {}
}
