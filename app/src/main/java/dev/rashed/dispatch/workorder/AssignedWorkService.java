package dev.rashed.dispatch.workorder;

import dev.rashed.dispatch.identity.CurrentUser;
import dev.rashed.dispatch.shared.Cursor;
import dev.rashed.dispatch.shared.CursorPage;
import dev.rashed.dispatch.shared.InvalidCursorException;
import dev.rashed.dispatch.shared.Money;
import dev.rashed.dispatch.shared.NotFoundException;
import dev.rashed.dispatch.shared.TimeWindow;
import dev.rashed.dispatch.tenancy.TenantContext;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Consumer;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The assigned technician's side of the lifecycle: list and read their jobs, start one, submit it for
 * approval. Like accepting an
 * offer (ADR 0005), the caller is checked as the technician, then the change runs as the work order's
 * tenant through the normal domain methods.
 */
@Service
@PreAuthorize("hasRole('TECHNICIAN')")
public class AssignedWorkService {

    // Native, like the offers: technicians have no tenant, so Hibernate's tenant filter would hide everything.
    // Explicitly the caller's jobs; row-level security enforces the same thing again.
    private static final String JOBS = """
            SELECT id, title, status, site_address, window_starts_at, window_ends_at, budget_minor,
                   budget_currency, rejection_reason, created_at
            FROM work_order
            WHERE technician_id = :technicianId
            """;

    private final WorkOrderAccess access;
    private final WorkOrderRepository workOrders;
    private final JdbcClient jdbc;
    private final TransactionTemplate transaction;
    private final TransactionTemplate readOnly;
    private final boolean fundingRequired;

    AssignedWorkService(
            WorkOrderAccess access,
            WorkOrderRepository workOrders,
            JdbcClient jdbc,
            PlatformTransactionManager transactionManager,
            @Value("${dispatch.payments.required}") boolean fundingRequired) {
        this.access = access;
        this.workOrders = workOrders;
        this.jdbc = jdbc;
        this.transaction = new TransactionTemplate(transactionManager);
        this.readOnly = new TransactionTemplate(transactionManager);
        this.readOnly.setReadOnly(true);
        this.fundingRequired = fundingRequired;
    }

    /**
     * Every job assigned to the caller, whatever its status, newest first.
     *
     * @param after the {@code next} cursor of the previous page, or null for the first page
     */
    public CursorPage<JobSummary> myJobs(int limit, @Nullable String after) {
        var technicianId = CurrentUser.current()
                .map(CurrentUser::technicianId)
                .orElseThrow(() -> new AccessDeniedException("This account has no technician profile"));
        var sql = JOBS
                + (after == null ? "" : "  AND (created_at, id) < (:afterCreatedAt, :afterId)\n")
                + "ORDER BY created_at DESC, id DESC\nLIMIT :limit";
        var params = new HashMap<String, Object>();
        params.put("technicianId", technicianId);
        params.put("limit", limit + 1);
        if (after != null) {
            var cursor = Cursor.decode(after);
            params.put("afterCreatedAt", Timestamp.from(createdAtOf(cursor)));
            params.put("afterId", cursor.id());
        }
        var rows = Objects.requireNonNull(readOnly.execute(status ->
                jdbc.sql(sql).params(params).query(AssignedWorkService::summary).list()));
        return CursorPage.of(rows, limit, r -> new Cursor(r.createdAt().toString(), r.id()));
    }

    /** One of the caller's jobs, with its checklist and why it was sent back, if it was. */
    public WorkOrderView myJob(UUID workOrderId) {
        var ref = access.forCaller(workOrderId).orElseThrow(() -> new NotFoundException("Work order", workOrderId));
        return TenantContext.callAs(
                ref.tenantId(),
                () -> Objects.requireNonNull(readOnly.execute(status ->
                        WorkOrderView.of(workOrders.findById(workOrderId).orElseThrow()))));
    }

    public WorkOrderView start(UUID workOrderId) {
        return change(workOrderId, workOrder -> workOrder.start(fundingRequired));
    }

    public WorkOrderView submit(UUID workOrderId, @Nullable String notes) {
        return change(workOrderId, workOrder -> workOrder.submit(notes));
    }

    private WorkOrderView change(UUID workOrderId, Consumer<WorkOrder> action) {
        // Only the assigned technician finds it; anyone else gets 404, like another tenant's work order.
        var ref = access.forCaller(workOrderId).orElseThrow(() -> new NotFoundException("Work order", workOrderId));
        return TenantContext.callAs(
                ref.tenantId(),
                () -> Objects.requireNonNull(transaction.execute(status -> {
                    var workOrder = workOrders.findById(workOrderId).orElseThrow();
                    action.accept(workOrder);
                    return WorkOrderView.of(workOrders.saveAndFlush(workOrder));
                })));
    }

    private static Instant createdAtOf(Cursor cursor) {
        try {
            return Instant.parse(cursor.sortValue());
        } catch (DateTimeParseException e) {
            throw new InvalidCursorException();
        }
    }

    private static JobSummary summary(ResultSet rs, int rowNum) throws SQLException {
        return new JobSummary(
                rs.getObject("id", UUID.class),
                rs.getString("title"),
                WorkOrderStatus.valueOf(rs.getString("status")),
                rs.getString("site_address"),
                new TimeWindow(
                        rs.getTimestamp("window_starts_at").toInstant(),
                        rs.getTimestamp("window_ends_at").toInstant()),
                new Money(rs.getLong("budget_minor"), rs.getString("budget_currency")),
                rs.getString("rejection_reason"),
                rs.getTimestamp("created_at").toInstant());
    }
}
