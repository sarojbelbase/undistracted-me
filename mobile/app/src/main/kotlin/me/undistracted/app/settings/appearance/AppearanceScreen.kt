package me.undistracted.app.settings.appearance

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import me.undistracted.app.PHONE_MODE
import me.undistracted.app.R
import me.undistracted.app.graph
import me.undistracted.app.settings.accounts.SettingsPage
import me.undistracted.design.Look
import me.undistracted.design.UmIcons
import me.undistracted.design.UmTheme
import me.undistracted.design.ui.UmLocked
import me.undistracted.design.ui.UmOption
import me.undistracted.design.ui.UmRow
import me.undistracted.design.ui.UmSection
import me.undistracted.design.ui.UmSegmented
import me.undistracted.design.ui.UmToggle
import me.undistracted.design.umCard
import me.undistracted.model.shared.Accent
import me.undistracted.model.shared.Palette
import me.undistracted.model.shared.Shared
import me.undistracted.widgets.core.WidgetPreviewBox

internal data class AppearanceState(val look: Look, val own: Boolean, val dark: Boolean)

internal sealed interface AppearanceAct {
    /** [key] is `mode`, `cardStyle`, `accent` or `palette`. */
    data class Pick(val key: String, val value: String) : AppearanceAct
    data class Own(val on: Boolean) : AppearanceAct
}

private class Style(val id: String, val name: Int, val hint: Int)

private val STYLES = listOf(
    Style("paper", R.string.appearance_paper, R.string.appearance_paper_hint),
    Style("glass", R.string.appearance_glass, R.string.appearance_glass_hint),
    Style("retro", R.string.appearance_retro, R.string.appearance_retro_hint),
    Style("solid", R.string.appearance_solid, R.string.appearance_solid_hint),
)

@Composable
internal fun AppearanceRoute(back: () -> Unit) {
    val graph = LocalContext.current.graph
    val source = graph.lookSource
    val look by source.look.collectAsStateWithLifecycle()
    val own by source.own.collectAsStateWithLifecycle()
    AppearanceScreen(
        AppearanceState(look, own, UmTheme.dark),
        // Outlives the page, so a choice is kept and drawn however fast one leaves.
        act = { act ->
            graph.scope.launch {
                when (act) {
                    is AppearanceAct.Pick -> source.set(act.key, act.value)
                    is AppearanceAct.Own -> source.setOwn(act.on)
                }
            }
        },
        back = back,
    )
}

/** [face] draws a real widget in a look. */
@Composable
internal fun AppearanceScreen(
    state: AppearanceState,
    act: (AppearanceAct) -> Unit,
    back: () -> Unit,
    face: @Composable (Look, Modifier) -> Unit = { look, modifier -> WidgetPreviewBox("expense", look, modifier) },
) {
    val look = state.look
    // A preview is given the mode in use, as it knows no "auto".
    val shown = look.copy(mode = if (state.dark) "dark" else "light")
    val pick = { key: String, value: String -> act(AppearanceAct.Pick(key, value)) }
    SettingsPage(R.string.appearance_title, back) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
            face(shown, Modifier.weight(1f).height(PREVIEW))
            AppCard(Modifier.weight(1f))
        }
        Theme(state, pick)
        Styles(shown, pick, face)
        if (look.cardStyle == "solid") Colors(look.palette, state.dark, pick)
        Accents(look, state.dark, pick)
        Phone(state, act)
    }
}

private val PREVIEW = 132.dp

/** A bit of the app in the look in use: a card, words and a button. It does nothing. */
@Composable
private fun AppCard(modifier: Modifier) {
    val colors = UmTheme.colors
    val said = stringResource(R.string.appearance_preview)
    Column(
        modifier.umCard("appearance").padding(14.dp).clearAndSetSemantics { contentDescription = said },
        Arrangement.spacedBy(8.dp),
    ) {
        BasicText(stringResource(R.string.appearance_card_title), style = UmTheme.type.rowTitle)
        BasicText(stringResource(R.string.appearance_card_line), style = UmTheme.type.caption)
        Box(Modifier.background(colors.accent, RoundedCornerShape(8.dp)).padding(horizontal = 14.dp, vertical = 7.dp)) {
            BasicText(stringResource(R.string.appearance_card_button), style = UmTheme.type.label.copy(color = colors.accentFg))
        }
    }
}

@Composable
private fun Theme(state: AppearanceState, pick: (String, String) -> Unit) {
    val title = stringResource(R.string.appearance_theme)
    val mode = state.look.mode
    val follows = mode == PHONE_MODE
    val why = stringResource(R.string.appearance_theme_locked)
    val hint = when {
        follows -> why
        mode == "dark" -> stringResource(R.string.appearance_dark_hint)
        mode == "auto" -> stringResource(R.string.appearance_auto_hint)
        else -> stringResource(R.string.appearance_light_hint)
    }
    Column {
        UmRow(title, description = hint)
        UmLocked(follows, title, why) {
            UmSegmented(
                listOf(
                    UmOption("light", stringResource(R.string.appearance_light)),
                    UmOption("auto", stringResource(R.string.appearance_auto)),
                    UmOption("dark", stringResource(R.string.appearance_dark)),
                ),
                mode,
                { pick("mode", it) },
                title,
            )
        }
    }
}

/** Four cards, each with a real widget in its style. */
@Composable
private fun Styles(shown: Look, pick: (String, String) -> Unit, face: @Composable (Look, Modifier) -> Unit) {
    UmSection(stringResource(R.string.appearance_style)) {
        Column(Modifier.selectableGroup(), Arrangement.spacedBy(12.dp)) {
            STYLES.chunked(2).forEach { pair ->
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
                    pair.forEach { style ->
                        val name = stringResource(style.name)
                        val hint = stringResource(style.hint)
                        val on = shown.cardStyle == style.id
                        val colors = UmTheme.colors
                        Box(
                            Modifier
                                .weight(1f)
                                .border(if (on) 2.dp else 1.dp, if (on) colors.pick else colors.divider, RoundedCornerShape(14.dp)),
                        ) {
                            Column(Modifier.padding(8.dp).clearAndSetSemantics {}, Arrangement.spacedBy(4.dp)) {
                                face(shown.copy(cardStyle = style.id), Modifier.fillMaxWidth().height(110.dp))
                                BasicText(name, style = UmTheme.type.rowTitle)
                                BasicText(hint, style = UmTheme.type.caption)
                            }
                            // On top, so a tap on the preview picks the style too.
                            Box(
                                Modifier
                                    .matchParentSize()
                                    .selectable(on, role = Role.RadioButton) { pick("cardStyle", style.id) }
                                    .semantics { contentDescription = "$name. $hint" },
                            )
                        }
                    }
                }
            }
        }
    }
}

/** The palettes of Solid, each as its own small page. */
@Composable
private fun Colors(picked: String, dark: Boolean, pick: (String, String) -> Unit) {
    UmSection(stringResource(R.string.appearance_colors)) {
        FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
            Shared.palettes.forEach { PalettePage(it, dark, it.id == picked) { pick("palette", it.id) } }
        }
    }
}

private fun hex(value: String) = Color(("ff" + value.removePrefix("#")).toLong(16).toInt())

@Composable
private fun PalettePage(palette: Palette, dark: Boolean, on: Boolean, choose: () -> Unit) {
    val tone = if (dark) palette.dark else palette.light
    val colors = UmTheme.colors
    Column(
        Modifier
            .width(96.dp)
            .selectable(on, role = Role.RadioButton, onClick = choose)
            .border(if (on) 2.dp else 1.dp, if (on) colors.pick else colors.divider, RoundedCornerShape(12.dp))
            .padding(6.dp),
        Arrangement.spacedBy(4.dp),
        Alignment.CenterHorizontally,
    ) {
        Box(Modifier.fillMaxWidth().background(hex(tone.ground), RoundedCornerShape(8.dp)).padding(8.dp)) {
            Row(
                Modifier.fillMaxWidth().background(hex(tone.surface), RoundedCornerShape(5.dp)).padding(6.dp),
                Arrangement.SpaceBetween,
                Alignment.CenterVertically,
            ) {
                Box(Modifier.size(30.dp, 5.dp).background(hex(tone.ink), CircleShape))
                Box(Modifier.size(12.dp).background(hex(tone.accent), CircleShape))
            }
        }
        BasicText(palette.name, style = UmTheme.type.caption)
    }
}

@Composable
private fun Accents(look: Look, dark: Boolean, pick: (String, String) -> Unit) {
    val title = stringResource(R.string.appearance_accent)
    val why = when (look.cardStyle) {
        "retro" -> stringResource(R.string.appearance_accent_retro)
        "solid" -> stringResource(R.string.appearance_accent_solid)
        else -> null
    }
    UmSection(title) {
        BasicText(why ?: stringResource(R.string.appearance_accent_hint), style = UmTheme.type.caption)
        UmLocked(why != null, title, why.orEmpty()) {
            FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(4.dp), Arrangement.spacedBy(4.dp)) {
                Shared.accents.forEach { Swatch(it, dark, it.name == look.accent) { pick("accent", it.name) } }
            }
        }
    }
}

@Composable
private fun Swatch(accent: Accent, dark: Boolean, on: Boolean, choose: () -> Unit) {
    val colors = UmTheme.colors
    Box(
        Modifier
            .size(48.dp)
            .selectable(on, role = Role.RadioButton, onClick = choose)
            .semantics { contentDescription = accent.name }
            .border(2.dp, if (on) colors.ink1 else Color.Transparent, CircleShape)
            .padding(6.dp)
            .background(hex(if (dark) accent.darkHex else accent.hex), CircleShape),
        Alignment.Center,
    ) {
        if (on) Icon(painterResource(UmIcons.Check2), null, Modifier.size(18.dp), hex(if (dark) accent.darkFg else accent.fg))
    }
}

/** The look of this phone only. */
@Composable
private fun Phone(state: AppearanceState, act: (AppearanceAct) -> Unit) {
    val own = stringResource(R.string.appearance_own)
    UmRow(own, description = stringResource(R.string.appearance_own_hint)) {
        UmToggle(state.own, { act(AppearanceAct.Own(it)) }, own)
    }
    if (!state.own) return
    val follow = stringResource(R.string.appearance_follow)
    UmRow(follow, description = stringResource(R.string.appearance_follow_hint)) {
        UmToggle(
            state.look.mode == PHONE_MODE,
            // Off keeps what is on screen.
            { on -> act(AppearanceAct.Pick("mode", if (on) PHONE_MODE else if (state.dark) "dark" else "light")) },
            follow,
        )
    }
}
