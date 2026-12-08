package com.caobafinanzas.app;

import android.os.Bundle;
import com.caobafinanzas.app.boveda.CaobaBovedaPlugin;
import com.caobafinanzas.app.widgets.CaobaWidgetsPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // La bóveda se registra primero: su script de datos debe quedar listo antes de que cargue la página
        registerPlugin(CaobaBovedaPlugin.class);
        registerPlugin(CaobaWidgetsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
