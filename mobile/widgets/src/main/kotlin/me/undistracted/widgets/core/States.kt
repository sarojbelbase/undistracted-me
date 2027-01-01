package me.undistracted.widgets.core

import androidx.annotation.DrawableRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.ColorFilter
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.LocalContext
import androidx.glance.action.Action
import androidx.glance.appwidget.cornerRadius
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Row
import androidx.glance.layout.Spacer
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import androidx.glance.layout.width
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextAlign
import androidx.glance.text.TextStyle
import androidx.glance.unit.ColorProvider
import me.undistracted.design.Token
import me.undistracted.design.UmIcons
import me.undistracted.design.WidgetTheme
import me.undistracted.widgets.R

// Steps down before a part is left out.
private val TITLE = listOf(13, 12, 11, 10).map { it.sp }
private val LINE = listOf(12, 11, 10).map { it.sp }
private val BUTTON = 12.sp

/**
 * The states every widget shares. Each draws the whole card, and the whole card is the tap.
 * Parts by rank: the icon, the title, the button, the line.
 */
object States {
    @Composable
    fun Empty(
        box: FaceBox,
        theme: WidgetTheme,
        @DrawableRes icon: Int,
        title: String,
        line: String,
        action: String?,
        onClick: Action?,
    ) = State(box, theme, icon, title, line, action, onClick)

    @Composable
    fun Offline(box: FaceBox, theme: WidgetTheme, onClick: Action?) = LocalContext.current.let {
        State(
            box, theme, UmIcons.Globe, it.getString(R.string.w_offline_title), it.getString(R.string.w_offline_line),
            it.getString(R.string.w_try_again), onClick,
        )
    }

    @Composable
    fun SignedOut(box: FaceBox, theme: WidgetTheme, onClick: Action?) = LocalContext.current.let {
        State(
            box, theme, UmIcons.GoogleIcon, it.getString(R.string.w_signed_out_title),
            it.getString(R.string.w_signed_out_line), it.getString(R.string.w_sign_in), onClick,
        )
    }

    @Composable
    fun Gone(box: FaceBox, theme: WidgetTheme, onClick: Action?) = LocalContext.current.let {
        State(
            box, theme, UmIcons.ExclamationTriangleFill, it.getString(R.string.w_gone_title),
            it.getString(R.string.w_gone_line), it.getString(R.string.w_pick_another), onClick,
        )
    }

    @Composable
    fun NeedsSetup(box: FaceBox, theme: WidgetTheme, onClick: Action?) = LocalContext.current.let {
        State(
            box, theme, UmIcons.ListUl, it.getString(R.string.w_setup_title), it.getString(R.string.w_setup_line),
            it.getString(R.string.w_setup_button), onClick,
        )
    }

    /** One text and how many lines it takes, or nothing when a word of it is too wide. */
    private class Fitted(val text: String, val size: TextUnit, val lines: Int, val height: Dp)

    /** [text] at the largest of [sizes] at which it takes [maxLines] and [maxHeight] at most. */
    private fun FaceBox.fitted(text: String, width: Dp, sizes: List<TextUnit>, weight: Int, maxLines: Int, maxHeight: Dp): Fitted? {
        for (size in sizes) {
            val lines = wrap(text, width, size, weight)?.size ?: continue
            if (lines <= maxLines && line(size) * lines <= maxHeight) return Fitted(text, size, lines, line(size) * lines)
        }
        return null
    }

    @Composable
    private fun State(
        box: FaceBox,
        theme: WidgetTheme,
        icon: Int,
        title: String,
        line: String,
        action: String?,
        onClick: Action?,
    ) {
        val description = listOfNotNull(title, line, action).joinToString(". ")
        WidgetCard(theme, box, onClick, description, alignment = Alignment.Center) {
            if (box.shape == Shape.Strip) Across(box, theme, icon, title, line) else Down(box, theme, icon, title, line, action)
        }
    }

    @Composable
    private fun Across(box: FaceBox, theme: WidgetTheme, icon: Int, title: String, line: String) {
        val width = box.innerWidth - 28.dp
        val head = box.fitted(title, width, TITLE, 700, 2, box.innerHeight)
        val rest = head?.let { box.fitted(line, width, LINE, 400, 2, box.innerHeight - it.height) }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(theme, icon, 20.dp)
            if (head != null) {
                Spacer(GlanceModifier.width(8.dp))
                Column {
                    Words(head, theme.color(Token.Ink2), FontWeight.Bold, TextAlign.Start)
                    if (rest != null) Words(rest, theme.color(Token.Ink4), FontWeight.Normal, TextAlign.Start)
                }
            }
        }
    }

    @Composable
    private fun Down(box: FaceBox, theme: WidgetTheme, icon: Int, title: String, line: String, action: String?) {
        val width = box.innerWidth
        val iconSize = if (box.shape == Shape.Tile) 20.dp else 24.dp
        var free = box.innerHeight - iconSize
        val head = box.fitted(title, width, TITLE, 700, 2, free - 8.dp)
        if (head != null) free -= head.height + 8.dp
        // The button is no target of its own: the card is.
        val buttonHeight = box.line(BUTTON) + 16.dp
        val button = action?.takeIf {
            head != null && free >= buttonHeight + 10.dp && TextFit.width(it, BUTTON, 700, box.fontScale) <= width - 28.dp
        }
        if (button != null) free -= buttonHeight + 10.dp
        val rest = head?.let { box.fitted(line, width, LINE, 400, 3, free - 2.dp) }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(theme, icon, iconSize)
            if (head != null) {
                Spacer(GlanceModifier.height(8.dp))
                Words(head, theme.color(Token.Ink2), FontWeight.Bold, TextAlign.Center)
            }
            if (rest != null) {
                Spacer(GlanceModifier.height(2.dp))
                Words(rest, theme.color(Token.Ink4), FontWeight.Normal, TextAlign.Center)
            }
            if (button != null) {
                Spacer(GlanceModifier.height(10.dp))
                Box(
                    GlanceModifier.background(ImageProvider(R.drawable.um_button), colorFilter = ColorFilter.tint(theme.color(Token.Accent)))
                        .cornerRadius(8.dp).padding(horizontal = 14.dp, vertical = 8.dp),
                ) {
                    Text(button, style = TextStyle(color = theme.color(Token.AccentFg), fontSize = BUTTON, fontWeight = FontWeight.Bold), maxLines = 1)
                }
            }
        }
    }

    @Composable
    private fun Icon(theme: WidgetTheme, icon: Int, size: Dp) = Image(
        ImageProvider(icon),
        contentDescription = null,
        modifier = GlanceModifier.size(size),
        colorFilter = ColorFilter.tint(theme.color(Token.Ink4)),
    )

    @Composable
    private fun Words(part: Fitted, color: ColorProvider, weight: FontWeight, align: TextAlign) = Text(
        part.text,
        style = TextStyle(color = color, fontSize = part.size, fontWeight = weight, textAlign = align),
        maxLines = part.lines,
    )
}
