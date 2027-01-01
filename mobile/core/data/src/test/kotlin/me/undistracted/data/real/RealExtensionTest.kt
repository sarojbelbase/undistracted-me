package me.undistracted.data.real

import java.io.File
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.featureData
import me.undistracted.data.repo.Item
import me.undistracted.data.repo.ItemCodecForTests
import me.undistracted.data.repo.ListRepo
import me.undistracted.data.store.StoreTestBase
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private const val FOLDER = "src/test/kotlin/me/undistracted/data/real"

class RealExtensionTest : StoreTestBase() {
    /** Every `<Feature>Real.kt` next to this file, made by its class name. */
    private val features: List<RealFeature> by lazy {
        val files = checkNotNull(File(FOLDER).list()) { "no $FOLDER in ${System.getProperty("user.dir")}" }
        val slots = featureData.map { it.javaClass.simpleName.removeSuffix("Data") }.toSet()
        files.filter { it.endsWith("Real.kt") }.sorted().map { file ->
            val name = file.removeSuffix(".kt")
            assertTrue("$file is named after no feature", name.removeSuffix("Real") in slots)
            Class.forName("me.undistracted.data.real.$name").getDeclaredConstructor().newInstance() as RealFeature
        }
    }

    private fun world(profile: String = "home") = RealWorld(open(profile)) { ++now }

    private fun items(vararg ids: String) = JsonArray(ids.map { obj("id" to str(it), "title" to str("t$it")) })

    private fun idsOf(list: JsonElement?) =
        (list as JsonArray).map { (((it as JsonObject)["id"]) as JsonPrimitive).content }

    @Test
    fun `every feature holds against the real extension`() = runBlocking {
        for (feature in features) {
            world(feature.javaClass.simpleName).use {
                it.start()
                feature.check(it)
            }
        }
    }

    @Test
    fun `a list saved by the phone is in the extension's storage in the same order`() = runBlocking {
        world().use { world ->
            world.start()
            for ((at, key, newestFirst) in listOf(Triple("tk", "local_tasks", true), Triple("rt", "um_routines", false))) {
                val repo = ListRepo(world.phone, at, ItemCodecForTests, newestFirst)
                for (id in listOf("1", "2", "3", "4")) repo.save(Item(id, "t$id"))
                world.sync()
                assertEquals(repo.now().map { it.id }, idsOf(world.readJson(key)))

                val order = repo.now().map { it.id }
                repo.save(Item("2", "changed"))
                world.sync()
                assertEquals(order, idsOf(world.readJson(key)))
                val changed = (world.readJson(key) as JsonArray)[order.indexOf("2")] as JsonObject
                assertEquals(str("changed"), changed["title"])

                repo.remove("2")
                world.sync()
                assertEquals(repo.now().map { it.id }, idsOf(world.readJson(key)))

                repo.restore(Item("2", "t2"))
                world.sync()
                assertEquals(repo.now().map { it.id }, idsOf(world.readJson(key)))
                assertEquals(if (newestFirst) listOf("4", "3", "2", "1") else listOf("1", "2", "3", "4"), idsOf(world.readJson(key)))
            }
        }
    }

    @Test
    fun `a list made in the extension is read by the phone in the same order`() = runBlocking {
        world().use { world ->
            world.start()
            val newest = ListRepo(world.phone, "tk", ItemCodecForTests, newestFirst = true)
            val plain = ListRepo(world.phone, "rt", ItemCodecForTests, newestFirst = false)
            world.writeJson("local_tasks", items("c", "a", "b"))
            world.writeJson("um_routines", items("c", "a", "b"))
            world.sync()
            assertEquals(listOf("c", "a", "b"), newest.now().map { it.id })
            assertEquals(listOf("c", "a", "b"), plain.now().map { it.id })

            // Added, moved and removed there.
            world.writeJson("local_tasks", items("d", "b", "c"))
            world.writeJson("um_routines", items("b", "c", "d"))
            world.sync()
            assertEquals(listOf("d", "b", "c"), newest.now().map { it.id })
            assertEquals(listOf("b", "c", "d"), plain.now().map { it.id })
        }
    }

    @Test
    fun `settings go both ways`() = runBlocking {
        world().use { world ->
            world.start()
            val settings = world.phone.settings
            val panels = settings.app("focusPanels") { it as JsonObject }.first()
            settings.setApp("accent", str("Rose"))
            settings.setApp("focusPanels", JsonObject(panels + ("stock" to JsonPrimitive(false))))
            settings.setWidget("expense", "currency", str("NPR"))
            world.sync()

            fun state(all: JsonElement?) = (all as JsonObject).getValue("state") as JsonObject
            val app = state(world.readJson("undistracted_settings"))
            assertEquals(str("Rose"), app["accent"])
            assertEquals(JsonObject(panels + ("stock" to JsonPrimitive(false))), app["focusPanels"])
            val own = state(world.readJson("widget_instances")).getValue("widgetSettings") as JsonObject
            assertEquals(obj("currency" to str("NPR")), own["expense"])

            val changed = JsonObject(app + ("accent" to str("Blueberry")) + ("focusPanels" to JsonObject(panels)))
            world.writeJson("undistracted_settings", obj("state" to changed, "version" to JsonPrimitive(4)))
            world.sync()
            assertEquals(str("Blueberry"), settings.app("accent") { it }.first())
            assertEquals(JsonObject(panels), settings.app("focusPanels") { it }.first())
        }
    }
}
