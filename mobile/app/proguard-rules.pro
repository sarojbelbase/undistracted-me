# Glance makes widget click actions by class name, so R8 must keep their constructors.
-keep class * implements androidx.glance.appwidget.action.ActionCallback { <init>(); }
