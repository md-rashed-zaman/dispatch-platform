package dev.rashed.dispatch.media;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.time.Duration;
import org.junit.jupiter.api.Test;

/** Presigned URLs are for browsers: they name the public endpoint when there is one, the app's otherwise. */
class StorageConfigTest {

    @Test
    void presignedUrlsNameWhereBrowsersReachStorage() {
        var inside = URI.create("http://localhost:8333");
        var outside = URI.create("https://demo-5173.app.github.dev");

        assertThat(presignedGet(new StorageProperties(inside, outside, "us-east-1", "b", "k", "s", false)))
                .startsWith("https://demo-5173.app.github.dev/b/photo.jpg?");
        assertThat(presignedGet(new StorageProperties(inside, null, "us-east-1", "b", "k", "s", false)))
                .startsWith("http://localhost:8333/b/photo.jpg?");
    }

    private static String presignedGet(StorageProperties storage) {
        try (var presigner = new StorageConfig().s3Presigner(storage)) {
            return presigner
                    .presignGetObject(r -> r.signatureDuration(Duration.ofMinutes(5))
                            .getObjectRequest(g -> g.bucket("b").key("photo.jpg")))
                    .url()
                    .toString();
        }
    }
}
