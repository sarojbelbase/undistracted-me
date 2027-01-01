package me.undistracted.app

import me.undistracted.app.notes.Edited
import me.undistracted.app.notes.Kind
import me.undistracted.app.notes.Look
import me.undistracted.app.notes.NoteHistory
import me.undistracted.app.notes.addLink
import me.undistracted.app.notes.continued
import me.undistracted.app.notes.htmlToNote
import me.undistracted.app.notes.rowOf
import me.undistracted.app.notes.setKind
import me.undistracted.app.notes.styles
import me.undistracted.app.notes.toggleCode
import me.undistracted.app.notes.toggleMark
import me.undistracted.model.notes.Note
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NoteSignsTest {
    private fun looks(text: String) = styles(text).map { it.look to text.substring(it.from, it.to) }.toSet()

    @Test
    fun signsAreDressedAndTheWordsBetweenThem() {
        val found = looks("Title\n**bold** and *it* ==mark== ++under++ ~~gone~~ `a*b*`\n- [x] done\n## Head\n> said\n```\n**code**\n```")
        assertTrue(Look.Title to "Title" in found)
        for (want in listOf(Look.Bold to "bold", Look.Italic to "it", Look.Highlight to "mark", Look.Underline to "under",
            Look.Strike to "gone", Look.Code to "a*b*", Look.Done to "done", Look.H2 to "## Head", Look.Quote to "said",
            Look.Marker to "- [x] ", Look.Code to "**code**", Look.Sign to "**", Look.Sign to "## ")) {
            assertTrue("$want", want in found)
        }
    }

    @Test
    fun textThatOnlyLooksLikeSignsStaysPlain() {
        val found = looks("x\n2*3 a==b i++ snake_case_name \\*not\\* https://a.com/x_y_z")
        assertEquals(setOf(Look.Title, Look.Link), found.map { it.first }.toSet())
    }

    private fun enter(text: String): String {
        val at = text.indexOf('|')
        val typed = text.substring(0, at) + "\n" + text.substring(at + 1)
        val next = continued(typed, at) ?: Edited(typed, at + 1)
        return next.text.substring(0, next.from) + "|" + next.text.substring(next.from)
    }

    @Test
    fun enterGoesOnWithAList() {
        assertEquals("- milk\n- |", enter("- milk|"))
        assertEquals("  * a\n  * |", enter("  * a|"))
        assertEquals("9. a\n10. |", enter("9. a|"))
        assertEquals("- [x] a\n- [ ] |", enter("- [x] a|"))
        assertEquals("[ ] a\n[ ] |", enter("[ ] a|"))
        assertEquals("> a\n> |", enter("> a|"))
        assertEquals("- mi\n- |lk", enter("- mi|lk"))
        assertEquals("# a\n|", enter("# a|"))
        assertEquals("```\n- a\n|", enter("```\n- a|"))
    }

    @Test
    fun enterOnAnEmptyItemEndsTheList() {
        assertEquals("- a\n|", enter("- a\n- |"))
        assertEquals("|\nb", enter("1. |\nb"))
        assertEquals("|", enter("- [ ] |"))
    }

    @Test
    fun buttonsAddAndTakeAwayTheirSigns() {
        assertEquals(Edited("a **word** b", 4, 8), toggleMark(Edited("a word b", 2, 6), "**"))
        assertEquals(Edited("a word b", 2, 6), toggleMark(Edited("a **word** b", 4, 8), "**"))
        assertEquals("a ***word*** b", toggleMark(Edited("a **word** b", 4, 8), "*").text)
        assertEquals("a **word** b", toggleMark(Edited("a ***word*** b", 5, 9), "*").text)
        // The cursor in a word takes the word, and nothing takes an empty pair.
        assertEquals("==word==", toggleMark(Edited("word", 2), "==").text)
        assertEquals(Edited("a ~~~~", 4), toggleMark(Edited("a ", 2), "~~"))
        // Signs stay inside their line and behind the sign of the line.
        assertEquals("- **a**\n- **b**", toggleMark(Edited("- a\n- b", 0, 7), "**").text)

        assertEquals(Edited("# a", 3), setKind(Edited("a", 1), Kind.H1))
        assertEquals(Edited("a", 1), setKind(Edited("# a", 3), Kind.H1))
        assertEquals("1. a\n2. b", setKind(Edited("- a\nb", 0, 5), Kind.Number).text)
        assertEquals("- [ ] a", setKind(Edited("- a", 3), Kind.Check).text)
        assertEquals("  - [ ] a", setKind(Edited("  - a", 5), Kind.Check).text)
        assertEquals("```\na\nb\n```", toggleCode(Edited("a\nb", 0, 3)).text)
        assertEquals("a\nb", toggleCode(Edited("```\na\nb\n```", 4, 7)).text)
        assertEquals("`a`", toggleCode(Edited("a", 0, 1)).text)
        assertEquals("see [here](https://a.com)", addLink(Edited("see here", 4, 8), "https://a.com", "here").text)
        assertEquals("https://a.com", addLink(Edited("", 0), "https://a.com", "").text)
    }

    @Test
    fun formattedTextBecomesSigns() {
        assertEquals("**Bold** and *it* ++under++ ~~gone~~ ==mark==", htmlToNote("<p><b>Bold</b> and <i>it</i> <u>under</u> <s>gone</s> <mark>mark</mark></p>"))
        assertEquals("## Head\n- one\n- two\n  1. deep", htmlToNote("<h2>Head</h2><ul><li>one</li><li>two<ol><li>deep</li></ol></li></ul>"))
        assertEquals("- [x] done\n- [ ] not", htmlToNote("<ul><li><input type=checkbox checked> done<li aria-checked=\"false\"><p>not</p></ul>"))
        assertEquals("> a\n> b", htmlToNote("<blockquote><p>a</p><p>b</p></blockquote>"))
        assertEquals("```\nif a:\n    b()\n```", htmlToNote("<div><button>Copy code</button><pre><code>if a:\n    b()\n</code></pre></div>"))
        assertEquals("[words](https://a.com) and page", htmlToNote("<p><a href='https://a.com'><u>words</u></a> and <a href='/x'>page</a></p>"))
        assertEquals("a\tb\nc\td", htmlToNote("<table><tbody><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></tbody></table>"))
        assertEquals("a\n\nb", htmlToNote("<p>a</p><p><br></p><p>b</p>"))
        assertEquals("plain", htmlToNote("<b style=\"font-weight:normal\"><span style=\"font-weight:400\">plain</span></b>"))
        assertEquals("**see**", htmlToNote("<span style=\"font-weight:700\">see</span>"))
        assertEquals("- one\n  - two", htmlToNote(
            "<p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>&middot; </span>one</p>" +
                "<p class=MsoListParagraph style='mso-list:l0 level2 lfo1'><span style='mso-list:Ignore'>o </span>two</p>",
        ))
        // Signs that were only text stay text, and a line that looks like a list is not one.
        assertEquals("2*3 & <x>", htmlToNote("<p>2*3 &amp; &lt;x&gt;</p>"))
        assertEquals("\\- not a list", htmlToNote("<p>- not a list</p>"))
        assertEquals("", htmlToNote("<style>p{}</style><script>x()</script>"))
    }

    @Test
    fun aRowReadsWithoutSigns() {
        val row = rowOf("notes", Note("1", "# **Shop**\n- [ ] milk\n\n> _now_", 0), "Untitled note")
        assertEquals("Shop" to "milk · now", row.title to row.detail)
        assertEquals("body only" to "", rowOf("notes", Note("1", "\nbody only", 0), "x").let { it.title to it.detail })
        assertEquals("x", rowOf("notes", Note("1", "```\n```", 0), "x").title)
    }

    @Test
    fun undoGoesBackOneGoAtATime() {
        var time = 0L
        val history = NoteHistory { time }
        // "ab", a space, "c": the letters of one go are one step.
        history.record(Edited("", 0), 1)
        history.record(Edited("a", 1), 2)
        history.record(Edited("ab", 2), 3, word = true)
        history.record(Edited("ab ", 3), 4)
        time = 10_000
        history.record(Edited("ab c", 4), 5)
        var now = Edited("ab cd", 5)
        val back = mutableListOf<String>()
        while (history.canUndo) now = history.undo(now)!!.also { back += it.text }
        assertEquals(listOf("ab c", "ab", ""), back)
        assertEquals("ab", history.redo(now)!!.text)
        history.record(now, 1)
        assertFalse(history.canRedo)
        history.clear()
        assertNull(history.undo(now))
    }

    /** A key in a note of 20,000 characters: the styling must fit in one frame. */
    @Test
    fun aKeyInALongNoteIsStyledWithinAFrame() {
        val line = "- [ ] **bold** *it* a==b https://example.com/a_b `code` words and words\n"
        val notes = listOf(
            line.repeat(20_000 / line.length),
            // One line with thousands of signs that are never closed.
            "** a ".repeat(4_000),
        )
        for (note in notes) {
            var typed = note
            val times = (0 until 60).map {
                typed += "a"
                val start = System.nanoTime()
                styles(typed)
                (System.nanoTime() - start) / 1_000_000.0
            }.drop(30).sorted()
            assertTrue("median ${times[times.size / 2]} ms", times[times.size / 2] < 16)
        }
    }
}
