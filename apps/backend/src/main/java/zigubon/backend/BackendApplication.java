package zigubon.backend;

import io.github.cdimascio.dotenv.Dotenv;
import jakarta.annotation.PostConstruct;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BackendApplication {

    @PostConstruct
    public void init() {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Seoul"));
    }

    public static void main(String[] args) {
        String customDir = System.getProperty("dotenv.dir", System.getenv("DOTENV_DIR"));
        System.setProperty("java.net.preferIPv4Stack", "true");

        if (customDir != null && !customDir.isBlank()) {
            loadDotenv(customDir);
        } else if (!loadDotenv("./apps/backend")) {
            loadDotenv(".");
        }

        SpringApplication.run(BackendApplication.class, args);
    }

    private static boolean loadDotenv(String directory) {
        try {
            Path envPath = Paths.get(directory, ".env");
            if (!Files.exists(envPath)) {
                return false;
            }

            Dotenv dotenv = Dotenv.configure()
                    .directory(directory)
                    .ignoreIfMissing()
                    .load();

            if (dotenv != null && dotenv.entries().iterator().hasNext()) {
                dotenv.entries().forEach(entry -> System.setProperty(entry.getKey(), entry.getValue()));
                return true;
            }
        } catch (Exception ignored) {
            // Try next candidate path.
        }

        return false;
    }
}
