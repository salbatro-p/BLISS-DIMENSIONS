package com.albatros.blissdimensions;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OrientationPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // v3.6: rotation must never expose the default white WebView
        // background (owner screenshot: half blue / half white flash).
        getBridge().getWebView().setBackgroundColor(0xFF04102A);
        getWindow().getDecorView().setBackgroundColor(0xFF04102A);
    }
}
