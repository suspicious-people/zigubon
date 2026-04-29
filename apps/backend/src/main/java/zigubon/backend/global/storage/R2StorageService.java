package zigubon.backend.global.storage;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import zigubon.backend.global.config.R2StorageProperties;

@Service
@ConditionalOnBean(S3Client.class)
@RequiredArgsConstructor
public class R2StorageService {

  private final S3Client s3Client;
  private final R2StorageProperties properties;

  public byte[] getObject(String objectKey) {
    GetObjectRequest request = GetObjectRequest
      .builder()
      .bucket(properties.getBucketName())
      .key(objectKey)
      .build();

    return s3Client.getObjectAsBytes(request).asByteArray();
  }

  public void putObject(String objectKey, byte[] content, String contentType) {
    PutObjectRequest request = PutObjectRequest
      .builder()
      .bucket(properties.getBucketName())
      .key(objectKey)
      .contentType(contentType)
      .cacheControl("public, max-age=31536000, immutable")
      .build();

    s3Client.putObject(request, RequestBody.fromBytes(content));
  }

  public String getPublicUrl(String objectKey) {
    String publicUrl = properties.getPublicUrl();
    if (publicUrl == null || publicUrl.isBlank()) {
      return "/" + objectKey;
    }

    String normalizedPublicUrl = publicUrl.endsWith("/")
      ? publicUrl.substring(0, publicUrl.length() - 1)
      : publicUrl;

    return normalizedPublicUrl + "/" + objectKey;
  }
}
