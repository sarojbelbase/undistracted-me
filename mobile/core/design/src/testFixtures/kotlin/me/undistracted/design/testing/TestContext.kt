package me.undistracted.design.testing

import android.content.Context
import androidx.test.core.app.ApplicationProvider

/** The application context of a Robolectric test. */
fun testContext(): Context = ApplicationProvider.getApplicationContext()
