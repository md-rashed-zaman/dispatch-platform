package dev.rashed.dispatch;

import java.time.Duration;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.modulith.events.FailedEventPublications;
import org.springframework.modulith.events.ResubmissionOptions;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Retries event listeners that failed (routing, payments, notifications), instead of waiting for the next restart
 * ({@code republish-outstanding-events-on-restart}). Under load, a database blip left jobs without offers until
 * someone restarted the app (docs/perf/load-test.md). Listeners are safe to run twice (T16).
 *
 * <p>A listener that keeps failing stops being retried after {@code max-attempts}; it stays {@code FAILED} in
 * {@code event_publication} for a person to look at, and the next restart tries it once more.
 */
@Component
class FailedEventRetry {

    private final FailedEventPublications failed;
    private final ResubmissionOptions options;

    FailedEventRetry(
            FailedEventPublications failed,
            @Value("${dispatch.events.retry-after}") Duration retryAfter,
            @Value("${dispatch.events.max-attempts}") int maxAttempts) {
        this.failed = failed;
        this.options = ResubmissionOptions.defaults()
                .withMinAge(retryAfter)
                .withFilter(publication -> publication.getCompletionAttempts() < maxAttempts);
    }

    @Scheduled(fixedDelayString = "${dispatch.events.retry-interval}")
    @SchedulerLock(name = "failed-event-retry", lockAtMostFor = "PT5M")
    void retry() {
        failed.resubmit(options);
    }
}
