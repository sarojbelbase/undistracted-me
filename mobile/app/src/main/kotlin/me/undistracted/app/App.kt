package me.undistracted.app

import android.app.Application
import android.util.Log
import androidx.work.Configuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import me.undistracted.data.tasks.TasksData
import me.undistracted.data.work.Background
import me.undistracted.data.work.WorkHost
import me.undistracted.widgets.core.WidgetHost
import me.undistracted.widgets.core.WidgetPusher

/** Minutes between runs of the shared job, until the setting for it is there. */
private const val REFRESH_MINUTES = 60

class App : Application(), WorkHost, WidgetHost, Configuration.Provider {
    val graph: Graph by lazy { Graph(this) }

    override val background: Background get() = graph.background

    override val widgetPusher: WidgetPusher get() = graph.widgetPusher

    override val workManagerConfiguration: Configuration get() = Configuration.Builder().build()

    override fun onCreate() {
        super.onCreate()
        TasksData.connect({ graph.api }, { graph.tokens }, graph.now)
        graph.scope.launch(Dispatchers.IO) { graph.startWidgets() }
        graph.scope.launch(Dispatchers.IO) {
            // A phone that refuses the job still has a working app.
            runCatching { graph.plan.apply(REFRESH_MINUTES) }
                .onFailure { Log.w("Um", "no background job: ${it.javaClass.name}") }
        }
    }
}
