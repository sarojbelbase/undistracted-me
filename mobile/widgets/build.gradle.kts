plugins {
    alias(libs.plugins.android.library)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.roborazzi)
}

android {
    namespace = "me.undistracted.widgets"
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }
    defaultConfig { minSdk = 26 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }
    buildFeatures { compose = true }
    testFixtures { enable = true }
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all {
                it.systemProperty("robolectric.graphicsMode", "NATIVE")
                it.systemProperty("robolectric.pixelCopyRenderMode", "hardware")
                // -Pwrite makes PickerPreviewTest write the preview pictures in place of comparing them.
                it.systemProperty("um.write", providers.gradleProperty("write").isPresent)
            }
        }
    }
}

roborazzi {
    outputDir.set(file("src/test/pictures"))
}

dependencies {
    api(project(":core:data"))
    api(project(":core:design"))
    api(libs.androidx.glance.appwidget)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.core.ktx)
    implementation(libs.coil.compose)

    testFixturesImplementation(testFixtures(project(":core:design")))
    testFixturesImplementation(platform(libs.compose.bom))
    testFixturesImplementation(libs.androidx.glance.appwidget)
    testFixturesImplementation(libs.androidx.test.core)
    testFixturesImplementation(libs.robolectric)
    testImplementation(testFixtures(project(":core:design")))
    testImplementation(libs.junit)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.test.core)
    testImplementation(libs.androidx.test.ext.junit)
    testImplementation(libs.compose.ui.test.junit4)
    testImplementation(libs.roborazzi)
    testImplementation(libs.roborazzi.compose)
    testImplementation(libs.roborazzi.junit.rule)
    debugImplementation(libs.compose.ui.test.manifest)
}
