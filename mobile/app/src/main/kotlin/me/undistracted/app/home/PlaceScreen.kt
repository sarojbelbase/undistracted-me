package me.undistracted.app.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
import me.undistracted.app.R
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmEmpty

/** The frame of a place: its name and what is in it. */
@Composable
internal fun PlaceScreen(title: Int, content: @Composable ColumnScope.() -> Unit) {
    // The room at the bottom keeps the last sheet off the bar.
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 96.dp),
    ) {
        PlaceTitle(title)
        content()
    }
}

/** A place with nothing in it yet: its name, and what will be there in the middle of the rest. */
@Composable
internal fun EmptyPlace(title: Int, empty: Int, text: Int, icon: Int) {
    Column(Modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 12.dp)) {
        PlaceTitle(title)
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState()), Arrangement.Center) {
            UmEmpty(stringResource(empty), text = stringResource(text), icon = icon)
        }
    }
}

@Composable
private fun PlaceTitle(title: Int) {
    BasicText(
        stringResource(title),
        Modifier.padding(bottom = 12.dp).semantics { heading() },
        UmTheme.type.page,
    )
}

/** The empty half of a wide screen. */
@Composable
internal fun PickOne(text: Int = R.string.pick_one) {
    Box(Modifier.fillMaxSize(), Alignment.Center) { UmEmpty(stringResource(text)) }
}
