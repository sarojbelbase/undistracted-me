package me.undistracted.app.notes

private const val STEPS = 100
private const val PAUSE_MS = 1_500L

/**
 * Undo and redo of an editor. The field's own history is lost at every change made by a
 * button, so the editor keeps this one.
 */
internal class NoteHistory(private val now: () -> Long) {
    private val done = ArrayList<Edited>()
    private val undone = ArrayList<Edited>()
    private var cursor = -1
    private var at = 0L

    var onChange: () -> Unit = {}
    val canUndo get() = done.isNotEmpty()
    val canRedo get() = undone.isNotEmpty()

    /**
     * [before] is the field before a change that left the cursor at [end]. Typing in one go,
     * with no new word and no pause, is one step. [step] makes a step of its own.
     */
    fun record(before: Edited, end: Int, word: Boolean = false, step: Boolean = false) {
        val joins = !step && !word && before.from == cursor && before.from == before.to && now() - at < PAUSE_MS
        if (!joins) {
            done += before
            if (done.size > STEPS) done.removeAt(0)
        }
        undone.clear()
        cursor = if (step) -1 else end
        at = now()
        onChange()
    }

    fun undo(current: Edited): Edited? = move(done, undone, current)

    fun redo(current: Edited): Edited? = move(undone, done, current)

    /** The text came from somewhere else, so the old steps would bring old text back. */
    fun clear() {
        done.clear()
        undone.clear()
        cursor = -1
        onChange()
    }

    private fun move(from: ArrayList<Edited>, to: ArrayList<Edited>, current: Edited): Edited? {
        val next = from.removeLastOrNull() ?: return null
        to += current
        cursor = -1
        onChange()
        return next
    }
}
