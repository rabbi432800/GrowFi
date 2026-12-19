# Automatic backups

GrowFi keeps the first successful snapshot of each of the last three local dates on which the app was active with saved financial records. It checks on startup, when returning to the foreground, after the first ledger save and at midnight while open. No background service runs when the app is closed.

Open **Profile → Data backup → Automatic backups** and select a date to preview it. Confirming replaces the current records, preferences, profile and investment documents using the same process as manual import. Export current data first to keep a separate copy. A failed automatic save can be retried from this section.

The app writes the same unencrypted GrowFi JSON format used for manual export. Mobile snapshots live in the app's documents directory under `growfi-daily`. Browser snapshots live in IndexedDB for the current origin. The app only rotates older snapshots after a new write succeeds. Both finance reset and full reset clear these snapshots. Uninstalling the app, clearing site data or losing the device can remove them. Save an external export for migration or device loss.
