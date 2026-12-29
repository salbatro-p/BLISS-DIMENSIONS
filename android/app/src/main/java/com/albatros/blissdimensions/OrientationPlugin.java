package com.albatros.blissdimensions;

import android.content.pm.ActivityInfo;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * v3.5 owner correction: gameplay is landscape, like the reference.
 * Title/menus stay portrait; entering the world locks sensor
 * landscape (both landscape sides, never portrait), leaving the
 * world returns to portrait.
 */
@CapacitorPlugin(name = "BlissOrientation")
public class OrientationPlugin extends Plugin {

    @PluginMethod
    public void lockLandscape(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(
                ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            call.resolve();
        });
    }

    @PluginMethod
    public void lockPortrait(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            getActivity().setRequestedOrientation(
                ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
            call.resolve();
        });
    }
}
