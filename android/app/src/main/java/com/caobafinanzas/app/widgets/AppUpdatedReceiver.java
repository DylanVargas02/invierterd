package com.caobafinanzas.app.widgets;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Después de instalar una versión nueva de la app, redibuja todos los widgets con los layouts nuevos. */
public class AppUpdatedReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (intent != null && Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) WidgetRender.refreshAll(ctx);
    }
}
