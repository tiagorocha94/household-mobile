package io.github.tiagorocha94.cashflow;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;

// Opens the Android share sheet for one file using the wildcard type (a star,
// a slash and a star).
//
// The share plugin from Capacitor gives the sheet the file's own type (text/csv
// for a .csv file), and then Android lists only the apps that declare they
// accept that type, which leaves out apps such as WhatsApp. With the wildcard
// type the sheet lists every app that can receive a file, like a file manager's
// Share button does.
//
// Android does not tell whether the person actually sent the file, so this only
// reports that the sheet was opened.
@CapacitorPlugin(name = "CashflowShare")
public class CashflowSharePlugin extends Plugin {

    @PluginMethod
    public void shareFile(PluginCall call) {
        String url = call.getString("url");
        String title = call.getString("title", "");
        String dialogTitle = call.getString("dialogTitle", "Share");

        if (url == null || !url.startsWith("file:")) {
            call.reject("A file url is required");
            return;
        }

        try {
            File file = new File(Uri.parse(url).getPath());
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);

            Intent intent = new Intent(Intent.ACTION_SEND);
            intent.setType("*/*");
            intent.putExtra(Intent.EXTRA_STREAM, uri);
            intent.putExtra(Intent.EXTRA_SUBJECT, title);
            intent.setClipData(ClipData.newRawUri("", uri));
            intent.setFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            getActivity().startActivity(Intent.createChooser(intent, dialogTitle));
            call.resolve();
        } catch (Exception ex) {
            call.reject(ex.getLocalizedMessage());
        }
    }
}
