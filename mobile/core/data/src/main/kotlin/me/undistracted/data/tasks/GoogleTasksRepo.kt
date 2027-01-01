package me.undistracted.data.tasks

import java.util.concurrent.ConcurrentHashMap
import kotlin.time.Duration
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import me.undistracted.data.Loadable
import me.undistracted.data.Problem
import me.undistracted.data.Refresher
import me.undistracted.data.google.GoogleFeature
import me.undistracted.data.google.GoogleTokens
import me.undistracted.data.google.TokenState
import me.undistracted.data.net.ApiClient
import me.undistracted.data.store.Workspace
import me.undistracted.model.tasks.TASKS_FRESH_MS
import me.undistracted.model.tasks.Task
import me.undistracted.model.tasks.TaskPatch
import me.undistracted.model.tasks.addBody
import me.undistracted.model.tasks.cleanPatch
import me.undistracted.model.tasks.completeBody
import me.undistracted.model.tasks.dueToRfc3339
import me.undistracted.model.tasks.gatherGoogleTasks
import me.undistracted.model.tasks.normalizeTask
import me.undistracted.model.tasks.patchBody
import me.undistracted.model.tasks.patched
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl

private const val TASKS_URL = "https://tasks.googleapis.com/tasks/v1"
private const val CACHE_KEY = "google_tasks"
private const val DEFAULT_LIST = "@default"

/**
 * What one change does: the list with it and the request for it. There is no way back: a change
 * Google does not take is left out, and the ones still waiting are put on the last answer again.
 */
private class Change(
    val apply: (List<Task>) -> List<Task>,
    val method: String,
    /** Read when the request is sent: by then a draft has its real id. */
    val path: () -> List<String>,
    val body: JsonObject?,
    /** What the answer adds to the list, as the real task for a draft. */
    val answered: (List<Task>, String) -> List<Task> = { list, _ -> list },
)

private fun List<Task>.swap(id: String, task: Task) = map { if (it.id == id) task else it }

private fun List<Task>.with(waiting: List<Change>) = waiting.fold(this) { list, change -> change.apply(list) }

/**
 * Google tasks, as app/widgets/tasks/googleTasksStore.js. They live in the cache only and never in a
 * register. A change shows at once and is undone when Google does not take it. Nothing is logged.
 *
 * A change gives `null` when it is done and the [Problem] when it is undone.
 */
class GoogleTasks(
    private val ws: Workspace,
    private val api: ApiClient,
    private val tokens: GoogleTokens,
    private val now: () -> Long,
    private val base: HttpUrl = TASKS_URL.toHttpUrl(),
) : Refresher {
    override val key = "tasks"

    private val failed = MutableStateFlow<Problem?>(null)
    private val refreshing = Mutex()
    private val cached = Mutex()

    // Guarded by [cached].
    private var account = 0
    private var changes = 0
    private var pending = 0
    private var last = CompletableDeferred(Unit)
    private var drafts = 0
    /** The id Google gave each task that was added here, by the id of its draft. */
    private val added = ConcurrentHashMap<String, String>()
    private val waiting = mutableListOf<Change>()
    /** The list without the changes in [waiting]. */
    private var confirmed = emptyList<Task>()

    @Volatile private var triedAt: Long? = null

    /** The list as last known, when Google last answered and what went wrong since. */
    val state: Flow<Loadable<List<Task>>> = combine(ws.cache.watch(CACHE_KEY), failed) { saved, problem ->
        Loadable(saved?.let { parse(it.json) }, saved?.at?.takeIf { it > 0 }, problem)
    }

    override suspend fun isDue(now: Long): Boolean = !recent(ws.cache.get(CACHE_KEY)?.at, now) && !recent(triedAt, now)

    override suspend fun refresh() {
        refresh(force = false)
    }

    /** Signed out: nothing of that account stays. */
    suspend fun clear() = cached.withLock {
        account++
        triedAt = null
        waiting.clear()
        added.clear()
        failed.value = null
        ws.cache.remove(CACHE_KEY)
    }

    /** Asks Google when the list is old or [force] is set. `null` when all is well. */
    suspend fun refresh(force: Boolean): Problem? = refreshing.withLock {
        if (!force && !isDue(now())) failed.value else ask()
    }

    private suspend fun ask(): Problem? {
        while (true) {
            val (mine, before) = cached.withLock { account to changes }
            val token = when (val got = token(renew = false)) {
                is Token.Ok -> got.value
                is Token.No -> {
                    // No account is nothing gone wrong: the list of that account goes.
                    if (got.gone) clear() else failed.value = got.problem
                    return got.problem
                }
            }
            val loaded = load(token)
            var wait: CompletableDeferred<Unit>? = null
            cached.withLock {
                if (account != mine) return Problem.SignedOut
                // Something was changed meanwhile: this answer may be older than that.
                if (changes != before || pending > 0) {
                    wait = last
                } else {
                    // Without internet nothing was tried.
                    if (loaded.problem != Problem.Offline) triedAt = now()
                    loaded.list?.let { list -> write(list + read().filter { it.listId in loaded.missing }, now()) }
                    failed.value = loaded.problem
                }
            }
            wait?.await() ?: return loaded.problem
        }
    }

    /** A new task in the default list. [due] is "YYYY-MM-DD". A blank title does nothing. */
    suspend fun add(title: String, notes: String? = null, due: String? = null): Problem? {
        val clean = cleanPatch(TaskPatch(title, notes, due)) ?: return null
        return change {
            val rfc = dueToRfc3339(clean.due)
            val id = "new-${now()}-${++drafts}"
            val draft = Task(id, clean.title!!, false, rfc, clean.notes?.ifEmpty { null }, DEFAULT_LIST)
            Change(
                apply = { listOf(draft) + it },
                method = "POST",
                path = { listOf("lists", DEFAULT_LIST, "tasks") },
                body = addBody(draft.title, draft.notes, rfc),
                answered = { list, body ->
                    val made = runCatching { Json.parseToJsonElement(body) as JsonObject }.getOrNull()
                        ?.let { normalizeTask(it, DEFAULT_LIST) }
                    if (made == null) return@Change list
                    added[id] = made.id
                    list.swap(id, made)
                },
            )
        }
    }

    /** Ticks or unticks what the list shows now. */
    suspend fun toggle(id: String): Problem? = change {
        val task = it.firstOrNull { t -> t.id == current(id) } ?: return@change null
        tick(task, !task.completed)
    }

    /**
     * Makes the task [done] or not, as the last tap said. Nothing is sent when it is so already.
     * [shown] runs once the list shows the change, before Google is asked.
     */
    suspend fun setDone(id: String, done: Boolean, shown: suspend () -> Unit = {}): Problem? = change(shown) {
        val task = it.firstOrNull { t -> t.id == current(id) && t.completed != done } ?: return@change null
        tick(task, done)
    }

    private fun tick(task: Task, done: Boolean) =
        patch(task, completeBody(done, now())) { it.copy(completed = done) }

    suspend fun update(id: String, patch: TaskPatch): Problem? {
        val clean = cleanPatch(patch) ?: return null
        val shown = clean.copy(due = clean.due?.let { dueToRfc3339(it).orEmpty() })
        return change {
            val task = it.firstOrNull { t -> t.id == current(id) } ?: return@change null
            val changed = task.patched(shown)
            if (changed == task) null else patch(task, patchBody(clean)) { t -> t.patched(shown) }
        }
    }

    suspend fun remove(id: String): Problem? = change { list ->
        val task = list.firstOrNull { it.id == current(id) } ?: return@change null
        Change(
            apply = { all -> all.filterNot { it.id == current(id) } },
            method = "DELETE",
            path = { listOf("lists", task.listId, "tasks", current(id)) },
            body = null,
        )
    }

    private fun current(id: String) = added[id] ?: id

    private fun patch(old: Task, body: JsonObject, edit: (Task) -> Task) = Change(
        apply = { list -> list.map { if (it.id == current(old.id)) edit(it) else it } },
        method = "PATCH",
        path = { listOf("lists", old.listId, "tasks", current(old.id)) },
        body = body,
    )

    /** Shows the change, then sends it after the ones before it. */
    private suspend fun change(shown: suspend () -> Unit = {}, plan: (List<Task>) -> Change?): Problem? {
        val mine: Int
        val change: Change
        val before: CompletableDeferred<Unit>
        val done = CompletableDeferred<Unit>()
        cached.withLock {
            val list = read()
            change = plan(list) ?: return null
            if (waiting.isEmpty()) confirmed = list
            waiting += change
            write(change.apply(list))
            mine = account
            changes++
            pending++
            before = last
            last = done
        }
        var sent = false
        try {
            shown()
            before.await()
            val answer = if (cached.withLock { account != mine }) {
                Loadable(null, null, Problem.SignedOut)
            } else {
                send(change)
            }
            cached.withLock {
                if (account == mine) {
                    waiting -= change
                    if (answer.problem == null) {
                        confirmed = change.answered(change.apply(confirmed), answer.value.orEmpty())
                    }
                    write(confirmed.with(waiting))
                }
            }
            sent = true
            return answer.problem
        } finally {
            withContext(NonCancellable) {
                cached.withLock {
                    pending--
                    // Cut off on the way: what Google has is unknown, so ask again soon.
                    if (!sent && account == mine) {
                        waiting -= change
                        write(confirmed.with(waiting), at = 0)
                    }
                }
                done.complete(Unit)
            }
        }
    }

    private suspend fun send(change: Change): Loadable<String> {
        val url = url(change.path())
        return authorized { api.send(change.method, url, change.body?.toString(), it) }
    }

    private class Loaded(val list: List<Task>?, val missing: List<String>, val problem: Problem?)

    /** The tasks of every list and the ids of the lists that did not answer. */
    private suspend fun load(token: String): Loaded {
        var current = token
        suspend fun ask(url: HttpUrl): Loadable<String> {
            val first = api.get(url, Duration.ZERO, current)
            if (first.problem != Problem.SignedOut) return first
            current = (token(renew = true) as? Token.Ok)?.value ?: return first
            return api.get(url, Duration.ZERO, current)
        }
        val lists = ask(url(listOf("users", "@me", "lists"), "maxResults" to "100"))
        if (lists.problem == Problem.Offline) return Loaded(null, emptyList(), Problem.Offline)
        val ids = lists.value?.let { items(it) }?.mapNotNull { (it["id"] as? JsonPrimitive)?.content }
        var problem = lists.problem ?: Problem.Failed.takeIf { ids == null }
        val answers = coroutineScope {
            (ids?.takeIf { it.isNotEmpty() } ?: listOf(DEFAULT_LIST)).map { list ->
                async {
                    val url = url(
                        listOf("lists", list, "tasks"),
                        "showCompleted" to "true",
                        "showAssigned" to "true",
                        "maxResults" to "100",
                    )
                    val answer = ask(url)
                    val tasks = answer.value?.let { items(it) }?.mapNotNull { normalizeTask(it, list) }
                    Triple(list, tasks, answer.problem ?: Problem.Failed.takeIf { tasks == null })
                }
            }.awaitAll()
        }
        problem = problem ?: answers.firstNotNullOfOrNull { it.third }
        val loaded = gatherGoogleTasks(ids != null, answers.map { it.first to it.second })
        if (!loaded.complete && loaded.list.isEmpty()) return Loaded(null, emptyList(), problem ?: Problem.Failed)
        return Loaded(loaded.list, loaded.missing, problem.takeUnless { loaded.complete })
    }

    /** `null` when the body is no answer. A list without tasks has no `items`. */
    private fun items(body: String): List<JsonObject>? {
        val json = runCatching { Json.parseToJsonElement(body) as JsonObject }.getOrNull() ?: return null
        return (json["items"] as? JsonArray).orEmpty().filterIsInstance<JsonObject>()
    }

    private sealed interface Token {
        class Ok(val value: String) : Token

        /** [gone] when there is no account at all. */
        class No(val problem: Problem, val gone: Boolean = false) : Token
    }

    private suspend fun token(renew: Boolean): Token = when (val state = tokens.token(ws.profileId, renew)) {
        is TokenState.Ok -> if (state.allows(GoogleFeature.Tasks)) Token.Ok(state.token) else Token.No(Problem.NoScope)
        TokenState.SignedOut -> Token.No(Problem.SignedOut, gone = true)
        is TokenState.NeedsScreen -> Token.No(Problem.SignedOut)
        TokenState.Offline -> Token.No(Problem.Offline)
        is TokenState.Unavailable -> Token.No(Problem.Failed)
    }

    /** [request] with the token, once more with a new one after a 401. */
    private suspend fun authorized(request: suspend (String) -> Loadable<String>): Loadable<String> {
        val token = when (val got = token(renew = false)) {
            is Token.Ok -> got.value
            is Token.No -> return Loadable(null, null, got.problem)
        }
        val answer = request(token)
        if (answer.problem != Problem.SignedOut) return answer
        val next = token(renew = true) as? Token.Ok ?: return answer
        return request(next.value)
    }

    private fun url(path: List<String>, vararg query: Pair<String, String>): HttpUrl {
        val url = base.newBuilder()
        path.forEach { url.addPathSegment(it) }
        query.forEach { url.addQueryParameter(it.first, it.second) }
        return url.build()
    }

    private fun recent(time: Long?, now: Long) = time != null && time > 0 && now - time in 0 until TASKS_FRESH_MS

    private fun parse(json: String): List<Task> =
        (runCatching { Json.parseToJsonElement(json) as JsonArray }.getOrNull()).orEmpty()
            .filterIsInstance<JsonObject>().mapNotNull(Task::read)

    private suspend fun read(): List<Task> = ws.cache.get(CACHE_KEY)?.let { parse(it.json) }.orEmpty()

    /** [at] stays as it is unless given: a change made here is no answer from Google. */
    private suspend fun write(list: List<Task>, at: Long? = null) {
        val time = at ?: ws.cache.get(CACHE_KEY)?.at ?: 0
        ws.cache.put(CACHE_KEY, JsonArray(list.map(Task::toJson)).toString(), time)
    }
}
