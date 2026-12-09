package org.lianalysis.app;

import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

/**
 * The application window.
 *
 * The whole application is the web part: the engine runs in the page as
 * WebAssembly, so the window must not sleep while a calculation is going
 * on, and the back button must mean what the page says it means.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // The engine calculates for a second or more; the screen must stay
        // on while it does.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    @Override
    public void onBackPressed() {
        // The page decides what a back press means: it closes a panel or
        // returns to another tab first, and only then the application is
        // left.
        if (getBridge() == null || getBridge().getWebView() == null) {
            super.onBackPressed();
            return;
        }
        getBridge().getWebView().evaluateJavascript(
            "(window.liBack && window.liBack()) ? 'handled' : 'unhandled'",
            value -> {
                if (!"handled".equals(value)) {
                    MainActivity.super.onBackPressed();
                }
            });
    }
}
