package com.albatros.blissdimensions;

import android.app.Activity;
import android.content.pm.ActivityInfo;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * v3.5: gameplay landscape, menus portrait.
 * v3.8: native rotation cover. Owner photographed Play transition
 * twice: half light-blue, half dark, logo bottom-left. Cause: the
 * cover lived inside the WebView, whose viewport still had portrait
 * width while the window was already landscape, so it painted only
 * the left half. This overlay is added to the decor view BEFORE
 * rotating, is MATCH_PARENT (resizes with the window), keeps the
 * emblem centred in both orientations, and JS hides it only after
 * the new orientation is stable. Safety timer removes it anyway.
 */
@CapacitorPlugin(name = "BlissOrientation")
public class OrientationPlugin extends Plugin {

    private FrameLayout cover;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable autoHide = this::removeCover;

    private void showCover() {
        Activity activity = getActivity();
        if (activity == null) return;
        handler.removeCallbacks(autoHide);
        if (cover != null && cover.getParent() != null) {
            handler.postDelayed(autoHide, 4000);
            return;
        }
        float density = activity.getResources().getDisplayMetrics().density;
        FrameLayout root = new FrameLayout(activity);
        root.setBackgroundColor(0xFF04102A);
        root.setClickable(true);
        root.setFocusable(true);

        LinearLayout centre = new LinearLayout(activity);
        centre.setOrientation(LinearLayout.VERTICAL);
        centre.setGravity(Gravity.CENTER);

        ImageView emblem = new ImageView(activity);
        int iconId = activity.getResources().getIdentifier(
            "ic_launcher", "mipmap", activity.getPackageName());
        if (iconId != 0) emblem.setImageResource(iconId);
        int size = (int) (104 * density);
        LinearLayout.LayoutParams emblemLp =
            new LinearLayout.LayoutParams(size, size);
        emblemLp.gravity = Gravity.CENTER_HORIZONTAL;
        centre.addView(emblem, emblemLp);

        TextView title = new TextView(activity);
        title.setText("BLISS DIMENSIONS");
        title.setTextColor(0xFFFFE9A8);
        title.setTextSize(19);
        title.setLetterSpacing(0.14f);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT);
        titleLp.topMargin = (int) (14 * density);
        titleLp.gravity = Gravity.CENTER_HORIZONTAL;
        centre.addView(title, titleLp);

        root.addView(centre, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.CENTER));

        View decor = activity.getWindow().getDecorView();
        if (decor instanceof ViewGroup) {
            ((ViewGroup) decor).addView(root,
                new ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
            root.bringToFront();
            cover = root;
        }
        handler.postDelayed(autoHide, 4000);
    }

    private void removeCover() {
        handler.removeCallbacks(autoHide);
        if (cover == null) return;
        final FrameLayout fading = cover;
        cover = null;
        fading.animate().alpha(0f).setDuration(300)
            .withEndAction(() -> {
                ViewGroup parent = (ViewGroup) fading.getParent();
                if (parent != null) parent.removeView(fading);
            }).start();
    }

    @PluginMethod
    public void lockLandscape(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            showCover();
            getActivity().setRequestedOrientation(
                ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            call.resolve();
        });
    }

    @PluginMethod
    public void lockPortrait(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            showCover();
            getActivity().setRequestedOrientation(
                ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
            call.resolve();
        });
    }

    @PluginMethod
    public void hideTransitionCover(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            removeCover();
            call.resolve();
        });
    }
}
