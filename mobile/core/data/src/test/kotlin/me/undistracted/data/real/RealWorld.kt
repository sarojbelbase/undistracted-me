package me.undistracted.data.real

import java.io.File
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.store.FakeDrive
import me.undistracted.data.store.Workspace
import me.undistracted.sync.JsJson
import me.undistracted.sync.runRound

/** What one feature proves against the real extension. One class in `real/<Feature>Real.kt`. */
interface RealFeature {
    suspend fun check(world: RealWorld)
}

/** The repository root: the first folder up from here that holds the device script. */
private val repo: File by lazy {
    generateSequence(File(System.getProperty("user.dir")!!).absoluteFile) { it.parentFile }
        .first { File(it, "mobile/tools/js-device.mjs").isFile }
}

/**
 * A phone on Room and a browser that runs the real `app/sync`, sharing one Drive.
 * [tick] gives a new time, which both use.
 */
class RealWorld(val phone: Workspace, private val tick: () -> Long) : AutoCloseable {
    private val drive = FakeDrive()
    private var ids = 0
    private val process = ProcessBuilder("bun", File(repo, "mobile/tools/js-device.mjs").path)
        .redirectError(ProcessBuilder.Redirect.INHERIT)
        .start()
    private val out = process.outputStream.bufferedWriter()
    private val input = process.inputStream.bufferedReader()

    private fun send(message: JsonObject) {
        out.write(JsJson.write(message))
        out.write("\n")
        out.flush()
    }

    private suspend fun command(cmd: String, vararg args: Pair<String, JsonElement>): JsonObject {
        send(obj("cmd" to str(cmd), "dev" to str("a"), "now" to JsonPrimitive(tick()), *args))
        while (true) {
            val message = JsJson.parse(input.readLine() ?: error("js-device.mjs stopped")) as JsonObject
            message["done"]?.let { done ->
                check((done as JsonObject)["error"] == null) { "$cmd: $done" }
                return done
            }
            send(obj("ok" to answer(message)))
        }
    }

    private suspend fun answer(call: JsonObject): JsonElement {
        fun arg(name: String) = (call.getValue(name) as JsonPrimitive).content
        return when (val name = arg("call")) {
            "list" -> JsonArray(
                drive.list().map {
                    obj("id" to str(it.id), "name" to str(it.name), "md5" to str(it.md5), "at" to JsonPrimitive(it.at))
                },
            )
            "read" -> drive.read(arg("id"))?.let(::str) ?: JsonNull
            "create" -> drive.create(arg("name"), arg("text")).let { obj("id" to str(it.id), "md5" to str(it.md5)) }
            "update" -> drive.update(arg("id"), arg("text"))?.let { obj("id" to str(it.id), "md5" to str(it.md5)) }
                ?: JsonNull
            "remove" -> JsonNull.also { drive.remove(arg("id")) }
            else -> error("unknown call $name")
        }
    }

    /** Both start with nothing and join the account. */
    suspend fun start() {
        command("new")
        sync()
    }

    /** Phone, browser, phone: what either had is then on both. */
    suspend fun sync() {
        syncPhone()
        command("sync")
        syncPhone()
    }

    private suspend fun syncPhone() {
        runRound(drive, phone.sync, tick, { "p${++ids}" })
    }

    /** The text the extension has at a localStorage [key], or for a key with ':' the value. */
    suspend fun read(key: String): JsonElement? =
        command("read", "key" to str(key))["value"]?.takeIf { it !is JsonNull }

    /** A localStorage [key] read as JSON. */
    suspend fun readJson(key: String): JsonElement? =
        read(key)?.let { JsJson.parse((it as JsonPrimitive).content) }

    /** As [read]: the extension changes [key] itself. */
    suspend fun write(key: String, value: JsonElement) {
        command("write", "key" to str(key), "value" to value)
    }

    suspend fun writeJson(key: String, value: JsonElement) = write(key, str(JsJson.write(value)))

    /** What the extension's own readLocal gives for its storage: the values by register path, such as `x/<widget>/<id>`. */
    suspend fun local(): JsonObject = command("local")["values"] as JsonObject

    override fun close() {
        out.close()
        process.destroy()
    }
}

fun str(value: String) = JsonPrimitive(value)

fun obj(vararg pairs: Pair<String, JsonElement>) = JsonObject(pairs.toMap())
