package me.undistracted.app

import android.app.Application

class App : Application() {
    val graph: Graph by lazy { Graph(this) }
}
