package me.undistracted.app.share

import android.app.Activity
import android.os.Bundle

/**
 * Where shared and selected text will be saved to Pocket (task T3.10). Until
 * then `bool/share_on` keeps it off. What other apps send is untrusted, and
 * nothing of it is read here.
 */
class ShareActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        finish()
    }
}
