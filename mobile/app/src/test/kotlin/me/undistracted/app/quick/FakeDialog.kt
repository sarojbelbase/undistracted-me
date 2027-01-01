package me.undistracted.app.quick

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import me.undistracted.app.FeatureEntry
import me.undistracted.app.R
import me.undistracted.data.store.Workspace
import me.undistracted.design.UmIcons
import me.undistracted.design.ui.UmField
import me.undistracted.design.ui.UmStep
import me.undistracted.design.ui.UmStepDialog

/** A feature with a dialog that has one field and says what it was opened with. */
internal object FakeDialog : FeatureEntry {
    override val id = "fake"
    override val title = R.string.expense_title
    override val icon = UmIcons.WalletFill

    @Composable
    override fun Dialog(ws: Workspace, itemId: String?, close: () -> Unit) {
        val instance = LocalWidgetInstance.current
        var text by rememberSaveable { mutableStateOf("") }
        UmStepDialog(
            title = "Add expense",
            steps = listOf(
                UmStep("Entry") {
                    UmField(text, { text = it }, "Note", placeholder = "What was it for?")
                    Text("profile ${ws.profileId}, item $itemId, list $instance")
                },
            ),
            onClose = close,
            submit = "Add",
            dirty = text.isNotEmpty(),
            icon = icon,
        )
    }
}
