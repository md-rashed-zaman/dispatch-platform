package dev.rashed.dispatch.workorder;

import dev.rashed.dispatch.shared.CursorPage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Assigned work", description = "Jobs assigned to you, the technician")
@RestController
class AssignedWorkController {

    private final AssignedWorkService work;

    AssignedWorkController(AssignedWorkService work) {
        this.work = work;
    }

    @Operation(summary = "Your jobs, any status, newest first")
    @GetMapping("/api/me/jobs")
    CursorPage<JobSummary> myJobs(
            @Parameter(description = "Page size, 1 to 100") @RequestParam(defaultValue = "20") @Min(1) @Max(100)
                    int limit,
            @Parameter(description = "The \"next\" value from the previous page; leave out for the first page")
                    @RequestParam(required = false)
                    String after) {
        return work.myJobs(limit, after);
    }

    @Operation(
            summary = "One of your jobs, with its checklist",
            description = "rejectionReason says why the company sent it back, while it's back in progress."
                    + " 404 for a job that isn't yours.")
    @GetMapping("/api/me/jobs/{id}")
    ResponseEntity<WorkOrderView> myJob(@PathVariable UUID id) {
        return withETag(work.myJob(id));
    }

    @Operation(summary = "Start work on a job assigned to you")
    @PostMapping("/api/work-orders/{id}/start")
    ResponseEntity<WorkOrderView> start(@PathVariable UUID id) {
        return withETag(work.start(id));
    }

    /** Notes are optional: "Replaced the drum; test page attached." */
    record SubmitRequest(@Size(max = 2000) String notes) {}

    @Operation(summary = "Submit finished work for the company to approve, with optional notes")
    @PostMapping("/api/work-orders/{id}/submit")
    ResponseEntity<WorkOrderView> submit(
            @PathVariable UUID id, @Valid @RequestBody(required = false) SubmitRequest request) {
        return withETag(work.submit(id, request == null ? null : request.notes()));
    }

    private static ResponseEntity<WorkOrderView> withETag(WorkOrderView view) {
        return ResponseEntity.ok().eTag(String.valueOf(view.version())).body(view);
    }
}
