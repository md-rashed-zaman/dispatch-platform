package dev.rashed.dispatch.technician;

import dev.rashed.dispatch.shared.NotFoundException;
import java.util.UUID;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.context.event.EventListener;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Technician profiles, cache-aside (T23): a read looks in Redis first and loads from the database on a miss;
 * an update writes the database, and the cached copy is dropped once that commits.
 */
@Service
public class TechnicianProfiles {

    public static final String CACHE = "technician-profiles";

    private final TechnicianRepository technicians;
    private final CacheManager caches;

    TechnicianProfiles(TechnicianRepository technicians, CacheManager caches) {
        this.technicians = technicians;
        this.caches = caches;
    }

    /**
     * sync: when many requests miss at once (just evicted, just expired), one loads it from the database and the
     * others wait for that result, instead of all hitting the database (per instance).
     */
    @Cacheable(cacheNames = CACHE, key = "#id", sync = true)
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public TechnicianProfile find(UUID id) {
        return technicians
                .findById(id)
                .map(TechnicianProfile::of)
                .orElseThrow(() -> new NotFoundException("Technician", id));
    }

    /** Uncached on purpose: an authorization check must see a suspension at once, not when the cache expires. */
    @Transactional(readOnly = true)
    public boolean isVerified(UUID id) {
        return technicians
                .findById(id)
                .map(t -> t.status() == TechnicianStatus.VERIFIED)
                .orElse(false);
    }

    @PreAuthorize("hasRole('TECHNICIAN')")
    @Transactional
    public TechnicianProfile update(UUID technicianId, UpdateTechnicianProfileRequest request) {
        var technician =
                technicians.findById(technicianId).orElseThrow(() -> new NotFoundException("Technician", technicianId));
        technician.updateProfile(request.skills(), request.serviceRadiusKm(), request.bio());
        return TechnicianProfile.of(technicians.save(technician)); // publishes TechnicianUpdated
    }

    /**
     * After commit, not before: dropping the copy earlier would let a read in between put the old profile back
     * for a whole TTL. A read that started before the commit can still do that (it read the old row, then
     * writes it after our evict); the TTL bounds how long that copy can live. Not @TransactionalEventListener:
     * Spring Modulith would record it in a second transaction while this one still holds its connection, which
     * deadlocked the pool under load (docs/perf/load-test.md).
     */
    @EventListener
    void on(TechnicianUpdated event) {
        var cache = caches.getCache(CACHE);
        if (cache == null) {
            return;
        }
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            cache.evict(event.technicianId()); // no transaction: the change is already stored
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                cache.evict(event.technicianId());
            }
        });
    }
}
