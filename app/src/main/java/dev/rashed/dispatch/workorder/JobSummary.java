package dev.rashed.dispatch.workorder;

import dev.rashed.dispatch.shared.Money;
import dev.rashed.dispatch.shared.TimeWindow;
import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * One of a technician's jobs in their list. Like {@link WorkOrderSummary}, plus why the company sent it back,
 * so the list can say so without opening each job.
 */
public record JobSummary(
        UUID id,
        String title,
        WorkOrderStatus status,
        String siteAddress,
        TimeWindow timeWindow,
        Money budget,
        @Nullable String rejectionReason,
        Instant createdAt) {}
