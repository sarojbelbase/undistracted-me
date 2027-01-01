plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.ksp) apply false
    alias(libs.plugins.roborazzi) apply false
}

val androidModules = listOf(":core:data", ":core:design", ":widgets", ":app")

// Screenshot tests hold a lot of native memory, so one test run goes at a time.
abstract class TestSlot : BuildService<BuildServiceParameters.None>

val testSlot = gradle.sharedServices.registerIfAbsent("testSlot", TestSlot::class) { maxParallelUsages.set(1) }

subprojects {
    tasks.withType<Test>().configureEach {
        usesService(testSlot)
        // A fresh process now and then gives that memory back.
        forkEvery = 3
        maxHeapSize = "2g"
    }
}

tasks.register("checkFast") {
    group = "verification"
    description = "Tests the pure Kotlin modules and compiles all modules."
    dependsOn(":core:sync:test", ":core:model:test")
    dependsOn(androidModules.map { "$it:compileDebugKotlin" })
}

tasks.register("checkAll") {
    group = "verification"
    description = "All unit tests, lint, picture compare and the debug APK."
    dependsOn(":core:sync:test", ":core:model:test")
    dependsOn(androidModules.map { "$it:testDebugUnitTest" })
    dependsOn(androidModules.map { "$it:lintDebug" })
    dependsOn(listOf(":core:design", ":widgets", ":app").map { "$it:verifyRoborazziDebug" })
    dependsOn(":app:assembleDebug")
    // Debug sees test libraries that release does not.
    dependsOn(androidModules.map { "$it:compileReleaseKotlin" })
}
