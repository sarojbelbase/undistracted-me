package me.undistracted.app.countdown

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import me.undistracted.design.UmFonts
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmIconButton
import me.undistracted.design.umCard
import me.undistracted.design.R as DesignR

// What the screens of Countdown and Special days share.

internal val SIDE = 20.dp

/** One choice of a held row. */
internal class Option(val words: String, val icon: Int, val danger: Boolean = false, val pick: () -> Unit)

@Composable
internal fun Words(text: String, style: TextStyle, modifier: Modifier = Modifier) {
    BasicText(text, modifier, style)
}

/** Back, the name and one round plus. */
@Composable
internal fun Head(title: String, back: () -> Unit, add: String, onAdd: () -> Unit, loading: Boolean) {
    Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = 12.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        UmIconButton(UmIcons.ArrowLeft, stringResource(DesignR.string.ui_back), back)
        Words(title, UmTheme.type.heading.copy(fontSize = 22.sp, fontWeight = FontWeight.Bold), Modifier.weight(1f).padding(start = 4.dp).semantics { heading() })
        if (!loading) UmIconButton(UmIcons.PlusLg, add, onAdd, accent = true)
    }
}

/** A large number or word with its small line, in the condensed face. */
@Composable
internal fun Figure(big: String, unit: String, size: TextUnit, modifier: Modifier = Modifier, align: Alignment.Horizontal = Alignment.CenterHorizontally) {
    val colors = UmTheme.colors
    val word = big.any { !it.isDigit() }
    Column(modifier, horizontalAlignment = align) {
        Words(
            big,
            UmTheme.type.body.copy(
                fontFamily = UmFonts.condensed(LocalContext.current),
                fontSize = if (word) size * 0.6f else size,
                fontFeatureSettings = "tnum",
                textAlign = if (align == Alignment.Start) TextAlign.Start else TextAlign.Center,
                lineHeight = if (word) size * 0.72f else size * 1.1f,
                color = colors.ink1,
            ),
        )
        if (unit.isNotEmpty()) Words(unit, UmTheme.type.caption.copy(fontSize = 13.sp, color = colors.accent, fontWeight = FontWeight.Bold))
    }
}

/**
 * One sheet that can be pressed. Held, it opens [options], which TalkBack reads as actions.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun Sheet(
    seed: String,
    onClick: (() -> Unit)?,
    modifier: Modifier = Modifier,
    options: List<Option> = emptyList(),
    click: String? = null,
    content: @Composable () -> Unit,
) {
    var menu by remember { mutableStateOf(false) }
    val colors = UmTheme.colors
    Box(modifier.fillMaxWidth()) {
        Box(
            Modifier
                .fillMaxWidth()
                .umCard(seed)
                .combinedClickable(
                    onClickLabel = click,
                    onLongClick = { menu = true }.takeIf { options.isNotEmpty() },
                ) { if (onClick != null) onClick() else menu = true }
                .semantics(mergeDescendants = true) {
                    customActions = options.map { o -> CustomAccessibilityAction(o.words) { o.pick(); true } }
                }
                .heightIn(min = 72.dp)
                .padding(horizontal = 18.dp, vertical = 14.dp),
            Alignment.CenterStart,
        ) { content() }
        DropdownMenu(menu, { menu = false }, containerColor = colors.modalBg) {
            for (option in options) {
                val ink = if (option.danger) colors.danger else colors.ink1
                DropdownMenuItem(
                    text = { Words(option.words, UmTheme.type.body.copy(color = ink, fontWeight = FontWeight.SemiBold)) },
                    leadingIcon = {
                        Icon(painterResource(option.icon), null, Modifier.size(16.dp), tint = if (option.danger) colors.danger else colors.ink3)
                    },
                    onClick = {
                        menu = false
                        option.pick()
                    },
                )
            }
        }
    }
}

/** A row of a sheet: figure, then the name and its one line. */
@Composable
internal fun FigureRow(big: String, unit: String, title: String, line: String, trailing: (@Composable () -> Unit)? = null) {
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
        Figure(big, unit, 40.sp, Modifier.widthIn(min = 76.dp, max = 112.dp))
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
            Words(title, UmTheme.type.body.copy(fontSize = 17.sp, fontWeight = FontWeight.Bold))
            if (line.isNotEmpty()) Words(line, UmTheme.type.caption.copy(fontSize = 13.sp, color = UmTheme.colors.ink3))
        }
        trailing?.invoke()
    }
}
