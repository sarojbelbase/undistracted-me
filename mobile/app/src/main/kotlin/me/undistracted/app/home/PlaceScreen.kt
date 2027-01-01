package me.undistracted.app.home

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.app.R
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmEmpty

/** The frame of a place: its name and what is in it. */
@Composable
internal fun PlaceScreen(title: Int, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 12.dp)) {
        BasicText(
            stringResource(title),
            Modifier.padding(bottom = 8.dp).semantics { heading() },
            UmTheme.type.heading.copy(fontSize = 22.sp),
        )
        content()
    }
}

/** The empty half of a wide screen. */
@Composable
internal fun PickOne() {
    Box(Modifier.fillMaxSize(), Alignment.Center) { UmEmpty(stringResource(R.string.pick_one)) }
}
