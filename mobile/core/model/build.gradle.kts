plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
}

kotlin { jvmToolchain(21) }

dependencies {
    api(project(":core:sync"))
    testImplementation(libs.junit)
    testImplementation(testFixtures(project(":core:sync")))
}
