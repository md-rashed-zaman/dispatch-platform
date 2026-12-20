package dev.rashed.dispatch.technician;

import dev.rashed.dispatch.shared.Skill;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.jspecify.annotations.Nullable;

record UpdateTechnicianProfileRequest(
        // Every verified technician's skills go into the AI prompts of every company (SkillCatalog): bounded here
        @NotEmpty @Size(max = 20)
        List<@NotNull @Size(max = Skill.MAX_LENGTH) @Pattern(regexp = Skill.PATTERN) String> skills,

        @Min(1) @Max(Technician.MAX_SERVICE_RADIUS_KM) int serviceRadiusKm,
        @Nullable @Size(max = 500) String bio) {}
