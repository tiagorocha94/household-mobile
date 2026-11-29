package io.github.tiagorocha94.cashflow;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Asks for the phone's own screen lock (PIN, pattern, password or fingerprint). The app keeps no
 * secret and needs no permission: Android shows the prompt and only says whether it passed.
 */
@CapacitorPlugin(name = "CashflowLock")
public class CashflowLockPlugin extends Plugin {

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", hasScreenLock());
        call.resolve(result);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        KeyguardManager keyguard = keyguard();
        if (keyguard == null || !keyguard.isDeviceSecure()) {
            call.reject("The phone has no screen lock");
            return;
        }
        Intent prompt = keyguard.createConfirmDeviceCredentialIntent(
            call.getString("title"),
            call.getString("description")
        );
        if (prompt == null) {
            call.reject("The phone cannot show its screen lock prompt");
            return;
        }
        startActivityForResult(call, prompt, "authenticateResult");
    }

    @ActivityCallback
    private void authenticateResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject answer = new JSObject();
        answer.put("success", result.getResultCode() == Activity.RESULT_OK);
        call.resolve(answer);
    }

    private boolean hasScreenLock() {
        KeyguardManager keyguard = keyguard();
        return keyguard != null && keyguard.isDeviceSecure();
    }

    private KeyguardManager keyguard() {
        return (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
    }
}
