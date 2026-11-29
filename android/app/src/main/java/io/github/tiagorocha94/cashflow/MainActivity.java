package io.github.tiagorocha94.cashflow;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Plugins of this app must be registered before the bridge is created.
        registerPlugin(CashflowSharePlugin.class);
        registerPlugin(CashflowWidgetPlugin.class);
        registerPlugin(CashflowNotificationsPlugin.class);
        registerPlugin(CashflowLockPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
