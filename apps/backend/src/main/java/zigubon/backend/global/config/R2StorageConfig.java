package zigubon.backend.global.config;

import java.net.URI;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;

@Configuration
@ConditionalOnProperty(prefix = "app.r2", name = "enabled", havingValue = "true")
@ConditionalOnExpression(
  "'${app.r2.account-id:}' != '' && '${app.r2.access-key-id:}' != '' && '${app.r2.secret-access-key:}' != '' && '${app.r2.bucket-name:}' != ''"
)
public class R2StorageConfig {

  @Bean
  public S3Client r2S3Client(R2StorageProperties properties) {
    AwsBasicCredentials credentials = AwsBasicCredentials.create(
      properties.getAccessKeyId(),
      properties.getSecretAccessKey()
    );

    return S3Client
      .builder()
      .endpointOverride(URI.create(properties.getEndpoint()))
      .credentialsProvider(StaticCredentialsProvider.create(credentials))
      .region(Region.of("auto"))
      .build();
  }
}
