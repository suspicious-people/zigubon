package zigubon.backend.domain.ai.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import zigubon.backend.global.entity.BaseTimeEntity;

@Getter
@Entity
@Table(name = "tts_audio_caches")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TtsAudioCache extends BaseTimeEntity {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "cache_key", nullable = false, length = 64, unique = true)
  private String cacheKey;

  @Column(name = "input_text", nullable = false, columnDefinition = "TEXT")
  private String inputText;

  @Column(name = "normalized_input", nullable = false, columnDefinition = "TEXT")
  private String normalizedInput;

  @Column(name = "model", nullable = false, length = 80)
  private String model;

  @Column(name = "voice", nullable = false, length = 40)
  private String voice;

  @Column(name = "response_format", nullable = false, length = 20)
  private String responseFormat;

  @Column(name = "instructions", columnDefinition = "TEXT")
  private String instructions;

  @Column(name = "content_type", nullable = false, length = 80)
  private String contentType;

  @Column(name = "object_key", nullable = false, length = 500)
  private String objectKey;

  @Column(name = "file_url", nullable = false, columnDefinition = "TEXT")
  private String fileUrl;

  @Column(name = "byte_size", nullable = false)
  private long byteSize;

  @Column(name = "hit_count", nullable = false)
  private int hitCount;

  private TtsAudioCache(
    String cacheKey,
    String inputText,
    String normalizedInput,
    String model,
    String voice,
    String responseFormat,
    String instructions,
    String contentType,
    String objectKey,
    String fileUrl,
    long byteSize
  ) {
    this.cacheKey = cacheKey;
    this.inputText = inputText;
    this.normalizedInput = normalizedInput;
    this.model = model;
    this.voice = voice;
    this.responseFormat = responseFormat;
    this.instructions = instructions;
    this.contentType = contentType;
    this.objectKey = objectKey;
    this.fileUrl = fileUrl;
    this.byteSize = byteSize;
    this.hitCount = 0;
  }

  public static TtsAudioCache create(
    String cacheKey,
    String inputText,
    String normalizedInput,
    String model,
    String voice,
    String responseFormat,
    String instructions,
    String contentType,
    String objectKey,
    String fileUrl,
    long byteSize
  ) {
    return new TtsAudioCache(
      cacheKey,
      inputText,
      normalizedInput,
      model,
      voice,
      responseFormat,
      instructions,
      contentType,
      objectKey,
      fileUrl,
      byteSize
    );
  }

  public void increaseHitCount() {
    this.hitCount += 1;
  }
}
