package me.undistracted.data.google

import androidx.annotation.StringRes
import me.undistracted.data.R

/** The scopes of the extension, app/constants/urls.js. */
object GoogleScopes {
    private const val BASE = "https://www.googleapis.com/auth/"

    const val CALENDAR = BASE + "calendar.readonly"
    const val CONTACTS = BASE + "contacts.readonly"
    const val TASKS = BASE + "tasks"
    const val PROFILE = BASE + "userinfo.profile"
    const val EMAIL = BASE + "userinfo.email"
    const val DRIVE = BASE + "drive.appdata"

    /** Only asked for when unread mail is turned on. */
    const val GMAIL_LABELS = BASE + "gmail.labels"

    val SIGN_IN = listOf(CALENDAR, CONTACTS, TASKS, PROFILE, EMAIL, DRIVE)
}

/** What stops, and only that, when somebody unticks a scope. [off] says so. */
enum class GoogleFeature(val scope: String, @StringRes val off: Int) {
    Calendar(GoogleScopes.CALENDAR, R.string.google_calendar_off),
    Contacts(GoogleScopes.CONTACTS, R.string.google_contacts_off),
    Tasks(GoogleScopes.TASKS, R.string.google_tasks_off),
    Drive(GoogleScopes.DRIVE, R.string.google_drive_off),
    Mail(GoogleScopes.GMAIL_LABELS, R.string.google_mail_off),
}
