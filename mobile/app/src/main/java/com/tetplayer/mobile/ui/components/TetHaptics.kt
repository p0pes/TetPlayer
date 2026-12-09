package com.tetplayer.mobile.ui.components

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View

/**
 * Coreografia háptica padronizada do TetPlayer Mobile:
 * diferencia mecanicamente clicks de transporte, curtidas, detents do scrubber e snaps de gestos,
 * respeitando sempre as configurações de vibração/háptico do sistema Android.
 */
object TetHaptics {

    /** Click seco e preciso para Play/Pause e botões primários de transporte. */
    fun playPauseClick(view: View) {
        val flag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            HapticFeedbackConstants.CONFIRM
        } else {
            HapticFeedbackConstants.CONTEXT_CLICK
        }
        view.performHapticFeedback(flag)
    }

    /** Pulso satisfatório para Curtir / Favoritar. */
    fun likePulse(view: View) {
        val flag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            HapticFeedbackConstants.GESTURE_END
        } else {
            HapticFeedbackConstants.CONTEXT_CLICK
        }
        view.performHapticFeedback(flag)
    }

    /** Detent mecânico ao iniciar arrasto ou encostar nas extremidades 0% / 100% do scrubber. */
    fun scrubDetent(view: View) {
        val flag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            HapticFeedbackConstants.SEGMENT_TICK
        } else {
            HapticFeedbackConstants.CLOCK_TICK
        }
        view.performHapticFeedback(flag)
    }

    /** Confirmação tátil ao completar swipe de faixa ou encaixar o player expandido/recolhido. */
    fun gestureSnap(view: View) {
        val flag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            HapticFeedbackConstants.GESTURE_START
        } else {
            HapticFeedbackConstants.KEYBOARD_TAP
        }
        view.performHapticFeedback(flag)
    }

    /** Tick ultrassutil para navegação entre abas, chips de ordenação e filtros. */
    fun subtleTick(view: View) {
        view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
    }
}
