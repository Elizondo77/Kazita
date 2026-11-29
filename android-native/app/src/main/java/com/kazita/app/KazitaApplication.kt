package com.kazita.app

import android.app.Application
import com.kazita.app.data.KazitaFirebase

class KazitaApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        KazitaFirebase.ensureInitialized(this)
    }
}
