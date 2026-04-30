package zigubon.backend.domain.ai.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import zigubon.backend.global.entity.BaseTimeEntity;

@Getter
@Entity
@Builder
@AllArgsConstructor(access = AccessLevel.PRIVATE)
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

  @Builder.Default
  @Column(name = "hit_count", nullable = false)
  private int hitCount = 0;

  public void increaseHitCount() {
    this.hitCount += 1;
  }
}
