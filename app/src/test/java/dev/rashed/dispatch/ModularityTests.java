package dev.rashed.dispatch;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.methods;

import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.scheduling.annotation.Async;
import org.springframework.transaction.event.TransactionalEventListener;

class ModularityTests {

    // Fails the build if a module uses another module's internals or modules depend on each other in a cycle.
    @Test
    void modulesRespectBoundaries() {
        ApplicationModules.of(DispatchApplication.class).verify();
    }

    // Spring Modulith records every transactional listener in its event publication table, in a new transaction.
    // A synchronous one does that on the committing thread, which still holds its connection: two connections
    // per request, and under load the pool deadlocked until its timeout (docs/perf/load-test.md).
    @Test
    void transactionalEventListenersRunOnTheirOwnThread() {
        var classes = new ClassFileImporter()
                .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("dev.rashed.dispatch");
        methods()
                .that()
                .areMetaAnnotatedWith(TransactionalEventListener.class)
                .should()
                .beMetaAnnotatedWith(Async.class)
                .because("a synchronous one needs a second connection while it holds the first")
                .check(classes);
    }
}
