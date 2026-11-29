package com.kazita.app.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import java.text.NumberFormat
import java.util.Locale

// Identidad Visual Kazita ("Modelo 5")
val EmeraldDeep = Color(0xFF064E3B)
val EmeraldDeepDark = Color(0xFF052920)
val EmeraldSoft = Color(0xFF10B981)
val CoralVibrant = Color(0xFFF97316)
val CoralHover = Color(0xFFEA580C)
val StoneBgLight = Color(0xFFE5E7EB)
val CardSurfaceLight = Color(0xFFFFFFFF)
val SoftPanelLight = Color(0xFFF3F4F6)
val SlateSecondary = Color(0xFF475569)
val AmberStock = Color(0xFFD97706)
val DangerRed = Color(0xFFDC2626)

val DarkBg = Color(0xFF071310)
val DarkCard = Color(0xFF0E1E19)
val DarkBorder = Color(0xFF14532D)

private val KazitaLightColorScheme = lightColorScheme(
    primary = EmeraldDeep,
    onPrimary = Color.White,
    secondary = CoralVibrant,
    onSecondary = Color.White,
    background = StoneBgLight,
    onBackground = Color(0xFF0F172A),
    surface = CardSurfaceLight,
    onSurface = Color(0xFF0F172A),
    surfaceVariant = SoftPanelLight,
    onSurfaceVariant = SlateSecondary,
    error = DangerRed,
    onError = Color.White
)

private val KazitaDarkColorScheme = darkColorScheme(
    primary = EmeraldSoft,
    onPrimary = Color(0xFF022C22),
    secondary = CoralVibrant,
    onSecondary = Color.White,
    background = DarkBg,
    onBackground = Color(0xFFF1F5F9),
    surface = DarkCard,
    onSurface = Color(0xFFF1F5F9),
    surfaceVariant = DarkBg,
    onSurfaceVariant = Color(0xFF94A3B8),
    error = Color(0xFFF87171),
    onError = Color(0xFF450A0A)
)

@Composable
fun KazitaTheme(
    darkTheme: Boolean = false,
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = if (darkTheme) KazitaDarkColorScheme else KazitaLightColorScheme,
        typography = Typography(),
        content = content
    )
}

fun formatMoney(amount: Double): String {
    val nf = NumberFormat.getNumberInstance(Locale("es", "AR")).apply {
        minimumFractionDigits = if (amount % 1.0 == 0.0) 0 else 2
        maximumFractionDigits = 2
    }
    val sign = if (amount < 0) "-" else ""
    return "$sign$${nf.format(kotlin.math.abs(amount))}"
}

fun normalizeWhatsappDigits(raw: String): String =
    raw.filter { it.isDigit() }.take(20)

fun normalizeCatalogoSlug(raw: String): String =
    raw.trim()
        .lowercase()
        .replace(Regex("[^a-z0-9]+"), "-")
        .trim('-')
        .take(64)
