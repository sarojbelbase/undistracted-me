plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
    `java-test-fixtures`
}

kotlin { jvmToolchain(21) }

dependencies {
    api(libs.kotlinx.serialization.json)
    api(libs.kotlinx.coroutines.core)
    implementation(libs.okhttp)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.okhttp.mockwebserver)
    testImplementation(libs.kotest.property)
}

// Real extension devices (bun mobile/tools/js-device.mjs) and Kotlin devices on one fake Drive.
// Run: mobile/tools/gw :core:sync:liveTest -Pseeds=200, or -Pseed=<n> for one.
val liveTest: SourceSet by sourceSets.creating {
    compileClasspath += sourceSets.main.get().output + sourceSets.test.get().output
    runtimeClasspath += output + compileClasspath
}

configurations[liveTest.implementationConfigurationName].extendsFrom(configurations.testImplementation.get())
configurations[liveTest.runtimeOnlyConfigurationName].extendsFrom(configurations.testRuntimeOnly.get())

tasks.register<Test>("liveTest") {
    group = "verification"
    description = "Extension devices and phones sync through one Drive."
    testClassesDirs = liveTest.output.classesDirs
    classpath = liveTest.runtimeClasspath
    systemProperty("seeds", providers.gradleProperty("seeds").getOrElse("200"))
    providers.gradleProperty("seed").orNull?.let { systemProperty("seed", it) }
    systemProperty("repo", rootDir.parentFile.absolutePath)
    // The extension's code is not a Gradle input, so always run.
    outputs.upToDateWhen { false }
}
