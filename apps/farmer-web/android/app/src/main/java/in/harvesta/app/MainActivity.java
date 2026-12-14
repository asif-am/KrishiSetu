package in.harvesta.app;

import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /**
     * Measures the status bar and gesture bar insets and passes them to the web
     * layer, so the layout stays clear of the system bars even when the
     * Capacitor CSS variables are missing.
     */
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        final View content = findViewById(android.R.id.content);
        if (content == null) {
            return;
        }

        ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            float density = getResources().getDisplayMetrics().density;
            if (density <= 0f) {
                density = 1f;
            }
            String script = String.format(
                "window.__krishisetuSetInsets&&window.__krishisetuSetInsets(%.1f,%.1f,%.1f,%.1f);",
                bars.top / density,
                bars.right / density,
                bars.bottom / density,
                bars.left / density
            );
            if (bridge != null && bridge.getWebView() != null) {
                bridge.getWebView().evaluateJavascript(script, null);
            }
            return windowInsets;
        });

        content.requestApplyInsets();
    }
}
