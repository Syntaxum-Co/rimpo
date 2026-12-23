// SPDX-License-Identifier: AGPL-3.0-only
package com.rimpo.workspace

import android.app.Activity
import android.app.KeyguardManager
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.Space
import android.widget.TextView

/**
 * An incoming call over the lock, drawn as the page's own (PhoneIncomingCall). It holds nothing
 * but who calls: the rest of rimpo stays behind the lock.
 */
class IncomingCallActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val call = Ringing.call
        if (call == null) return finish()
        Ringing.screen?.takeIf { it !== this }?.finish()
        Ringing.screen = this
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // Android 15 and later ignore these, and show what is behind the bars.
        @Suppress("DEPRECATION")
        window.statusBarColor = PETROL
        @Suppress("DEPRECATION")
        window.navigationBarColor = PETROL
        setContentView(content(call))
    }

    override fun onDestroy() {
        if (Ringing.screen === this) Ringing.screen = null
        super.onDestroy()
    }

    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

    private fun text(value: String, size: Float, color: Int) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(color)
        gravity = Gravity.CENTER
    }

    private fun circle(color: Int) = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(color)
    }

    private fun content(call: IncomingCall): View {
        val words = BackgroundStore(noBackupFilesDir).words()
        val face = text(call.name.trim().take(1).uppercase(), 44f, PETROL).apply {
            background = circle(MINT)
            typeface = Typeface.DEFAULT_BOLD
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        val buttons = LinearLayout(this).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            addView(button(words.decline, R.drawable.rimpo_call_end, RED) { decline(call) })
            addView(Space(context), dp(56), 1)
            addView(button(words.accept, R.drawable.rimpo_call, GREEN) { accept(call) })
        }
        val under = { top: Int ->
            LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { topMargin = dp(top) }
        }
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(24), 0, dp(24), 0)
            addView(
                text(if (call.video) words.incomingVideo else words.incomingVoice, 15f, MUTED), under(72)
            )
            addView(face, LinearLayout.LayoutParams(dp(112), dp(112)).apply { topMargin = dp(16) })
            addView(text(call.name, 26f, ON_PETROL).apply { maxLines = 2 }, under(16))
            addView(Space(context), LinearLayout.LayoutParams(1, 0, 1f))
            addView(buttons, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply {
                bottomMargin = dp(64)
            })
        }
        // Apart, because room for the system bars takes the place of a view's own padding.
        return FrameLayout(this).apply {
            setBackgroundColor(PETROL)
            fitsSystemWindows = true
            addView(column, MATCH_PARENT, MATCH_PARENT)
        }
    }

    private fun button(label: String, icon: Int, color: Int, onClick: () -> Unit): View {
        val picture = ImageView(this).apply {
            setImageResource(icon)
            scaleType = ImageView.ScaleType.CENTER
            background = RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), circle(color), null)
            contentDescription = label
            setOnClickListener { onClick() }
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            addView(picture, dp(72), dp(72))
            addView(
                text(label, 14f, ON_PETROL).apply {
                    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
                },
                LinearLayout.LayoutParams(dp(104), WRAP_CONTENT).apply { topMargin = dp(8) }
            )
        }
    }

    private fun decline(call: IncomingCall) {
        sendBroadcast(declineIntent(this, call))
        finish()
    }

    /** The microphone is for whoever can unlock the phone. */
    private fun accept(call: IncomingCall) {
        val keyguard = getSystemService(KeyguardManager::class.java)
        if (Build.VERSION.SDK_INT < 26 || !keyguard.isKeyguardLocked) return answer(call)
        keyguard.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
            override fun onDismissSucceeded() = answer(call)
        })
    }

    private fun answer(call: IncomingCall) {
        startActivity(answerIntent(this, call))
        finish()
    }

    private companion object {
        // The colors of call.css.ts.
        val PETROL = Color.parseColor("#182C38")
        val MINT = Color.parseColor("#8AD3B8")
        val ON_PETROL = Color.parseColor("#F2F6F7")
        val MUTED = Color.parseColor("#B8F2F6F7")
        val RED = Color.parseColor("#D93F3F")
        val GREEN = Color.parseColor("#2EA66B")
    }
}
