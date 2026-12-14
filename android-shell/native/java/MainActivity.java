package com.atharva.dailylog.next;

import android.os.Bundle;
import android.view.KeyEvent;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(Wp2BridgePlugin.class);
        registerPlugin(PhoneSetupPlugin.class);
        registerPlugin(PhoneBackupPlugin.class);
        registerPlugin(SharePicturePlugin.class);
        super.onCreate(savedInstanceState);
    }

    /** A call-like alert is buzzing while the app is open: volume up or down stops the buzz (the alert stays). */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        if (CallAlert.isVolumeKey(e.getKeyCode()) && CallAlert.isOn(this)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) CallAlert.stop(this);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }
}
