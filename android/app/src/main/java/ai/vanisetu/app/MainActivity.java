package ai.vanisetu.app;

import android.view.KeyEvent;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean hwPttDown = false;

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_HEADSETHOOK) {
            if (bridge == null || bridge.getWebView() == null) {
                return super.dispatchKeyEvent(event);
            }
            int action = event.getAction();
            if (action == KeyEvent.ACTION_DOWN) {
                if (event.getRepeatCount() == 0 && !hwPttDown) {
                    hwPttDown = true;
                    dispatchHwPtt("down");
                }
                return true;
            }
            if (action == KeyEvent.ACTION_UP) {
                if (hwPttDown) {
                    hwPttDown = false;
                    dispatchHwPtt("up");
                }
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private void dispatchHwPtt(final String action) {
        final WebView webView = bridge != null ? bridge.getWebView() : null;
        if (webView == null) return;
        final String js = "window.dispatchEvent(new CustomEvent('vanisetu:hw-ptt',{detail:{action:'" + action + "'}}));";
        webView.post(() -> webView.evaluateJavascript(js, null));
    }
}
