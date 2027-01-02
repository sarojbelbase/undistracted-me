package me.undistracted.app

import android.app.Application
import androidx.work.Configuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import me.undistracted.data.bookmark.BookmarkData
import me.undistracted.data.dailys.DailysData
import me.undistracted.data.occasions.OccasionsData
import me.undistracted.data.tasks.TasksData
import me.undistracted.data.work.Background
import me.undistracted.data.work.WorkHost
import me.undistracted.widgets.core.WidgetHost
import me.undistracted.widgets.core.WidgetPusher

class App : Application(), WorkHost, WidgetHost, Configuration.Provider {
    val graph: Graph by lazy { Graph(this) }

    override val background: Background get() = graph.background

    override val widgetPusher: WidgetPusher get() = graph.widgetPusher

    override suspend fun widgetsChanged() = graph.planJobs()

    override val workManagerConfiguration: Configuration get() = Configuration.Builder().build()

    override fun onCreate() {
        super.onCreate()
        OccasionsData.connect({ graph.api }, { graph.tokens }, graph.now)
        TasksData.connect({ graph.api }, { graph.tokens }, graph.now) { graph.profiles.accountOf(it) != null }
        BookmarkData.connect({ graph.api }, graph.now)
        DailysData.connect({ graph.api })
        graph.scope.launch(Dispatchers.IO) { graph.startWidgets() }
        graph.scope.launch(Dispatchers.IO) { graph.planJobs() }
    }
}
