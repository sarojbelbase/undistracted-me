package me.undistracted.model.expense

import java.math.BigDecimal
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ExpenseAmountTest {
    private fun reads(text: String, amount: String) =
        assertEquals(text, BigDecimal(amount).setScale(2), parseAmount(text))

    @Test
    fun aNepaliKeyboardAndCommasAreRead() {
        reads("१२५०", "1250")
        reads("१२,५०", "12.5")
        reads("12,50", "12.5")
        reads("12,5", "12.5")
        reads("1,250", "1250")
        reads("1,25,000", "125000")
        reads("1,250,000", "1250000")
        reads("1,250.75", "1250.75")
        reads("12.505", "12.51")
        reads(" 12 ", "12")
        reads(".5", "0.5")
        reads(",50", "0.5")
        reads("5.", "5")
    }

    @Test
    fun whatIsNoAmountAboveZeroIsNothing() {
        listOf("", "abc", "0", "-5", "0.001", "1.2.3", "1,2345", "12,", "1,2,3", "1.250,50", "1e5", "NaN", "+5")
            .forEach { assertNull(it, parseAmount(it)) }
    }

    @Test
    fun nearTheLimitFrom450() {
        assertFalse(nearLimit(449))
        assertTrue(nearLimit(450))
        assertTrue(nearLimit(900))
    }
}
