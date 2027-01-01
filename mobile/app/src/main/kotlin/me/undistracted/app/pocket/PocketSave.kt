package me.undistracted.app.pocket

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.Toast
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import me.undistracted.app.R
import me.undistracted.data.pocket.PocketRepo
import me.undistracted.data.pocket.Saved
import me.undistracted.model.pocket.PocketItem
import me.undistracted.model.pocket.classifyKind
import me.undistracted.model.pocket.cleanText
import me.undistracted.model.pocket.cleanUrl
import me.undistracted.model.pocket.hostFromUrl
import me.undistracted.model.pocket.isSingleHttpUrl

private const val MAX_TITLE = 300
private val LINK = Regex("https?://[^\\s<>\"']+", RegexOption.IGNORE_CASE)

/** An address that may be handed to a browser: http or https and nothing else. */
internal fun isWebLink(text: String): Boolean = isSingleHttpUrl(text)

/**
 * The item made of [raw], and whether it was cut to 20,000 characters. `null` when nothing is
 * left. A text that is one link is a link. A link inside other text is kept as its page, except
 * in code. Everything else, as an `intent:` address, stays plain text.
 */
internal fun newItem(
    raw: String,
    now: Long,
    id: String,
    title: String = "",
    folderId: String? = null,
    cleanLinks: Boolean = true,
): Pair<PocketItem, Boolean>? {
    val cleaned = cleanText(raw)
    if (cleaned.text.isEmpty()) return null
    val kind = classifyKind(cleaned.text)
    fun clean(url: String) = if (cleanLinks) cleanUrl(url) else url
    val whole = kind == "link" && isWebLink(cleaned.text)
    val text = if (whole) clean(cleaned.text) else cleaned.text
    val source = when {
        whole -> text
        kind == "code" -> ""
        else -> LINK.find(text)?.value?.trimEnd('.', ',', ')', ']', ';', ':', '!', '?')
            ?.takeIf(::isWebLink)?.let(::clean).orEmpty()
    }
    val item = PocketItem(
        id = id,
        kind = kind,
        text = text,
        title = if (source.isEmpty()) "" else title.replace(Regex("\\s+"), " ").trim().take(MAX_TITLE),
        host = if (source.isEmpty()) "" else hostFromUrl(source),
        sourceUrl = source,
        favicon = "",
        folderIds = listOfNotNull(folderId),
        createdAt = now,
        updatedAt = now,
        deletedAt = null,
        json = JsonObject(emptyMap()),
    )
    return item to cleaned.truncated
}

// The repo keeps no defaults, so these are the ones of the extension.
internal suspend fun PocketRepo.flag(field: String, unset: Boolean): Boolean =
    (pref(field).first() as? JsonPrimitive)?.booleanOrNull ?: unset

/** The folder new saves go to, if it is still there. */
internal suspend fun PocketRepo.defaultFolder(): String? {
    val id = (pref("defaultFolderId").first() as? JsonPrimitive)?.contentOrNull
    return id?.takeIf { wanted -> folders.first().any { it.id == wanted } }
}

/** The one way a typed, pasted or shared text is saved. `null` when there was nothing to save. */
internal suspend fun PocketRepo.save(
    raw: String,
    now: Long,
    id: String,
    title: String = "",
    folderId: String? = null,
): Saved? {
    val (item, truncated) = newItem(raw, now, id, title, folderId, flag("cleanLinks", true)) ?: return null
    return add(item, flag("skipDuplicates", true)).copy(truncated = truncated)
}

internal fun copyText(context: Context, text: String) {
    context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Pocket", text))
    // From Android 13 the system says it itself.
    if (Build.VERSION.SDK_INT < 33) Toast.makeText(context, R.string.pocket_copied, Toast.LENGTH_SHORT).show()
}

internal fun openLink(context: Context, url: String) {
    if (!isWebLink(url)) return
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        .addCategory(Intent.CATEGORY_BROWSABLE)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    // A phone with no browser.
    runCatching { context.startActivity(intent) }
}
