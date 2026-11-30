package com.kazita.app

import android.app.Application
import com.kazita.app.data.KazitaFirebase
import com.kazita.app.messaging.KazitaMessagingService

class KazitaApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        KazitaFirebase.ensureInitialized(this)
        KazitaMessagingService.ensureChannel(this)
    }
}
