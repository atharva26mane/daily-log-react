package com.atharva.dailylog.next;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(Wp2BridgePlugin.class);
        registerPlugin(PhoneSetupPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
