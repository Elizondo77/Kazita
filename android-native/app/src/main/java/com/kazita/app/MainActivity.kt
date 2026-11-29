package com.kazita.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.lifecycle.viewmodel.compose.viewModel
import com.kazita.app.theme.KazitaTheme
import com.kazita.app.ui.screens.KazitaMainApp
import com.kazita.app.viewmodel.KazitaViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val vm: KazitaViewModel = viewModel()
            val state by vm.uiState.collectAsState()
            KazitaTheme(darkTheme = state.darkTheme) {
                KazitaMainApp(vm = vm, state = state)
            }
        }
    }
}
