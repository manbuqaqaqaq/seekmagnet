# Source Authorization Files

Run `enable-authorized-source.bat` from the project root.

If an authorization file is missing, the BAT creates a template such as:

```text
authorizations/external-nyaa.json
```

Fill every placeholder field, set `rightsWarranty` to `true` only after written authorization is confirmed, then run the BAT again.

The script updates `src/data/mockSources.ts` automatically and runs project checks from the BAT.

This only approves and enables source configuration. A live source still needs an adapter that uses the authorized API/RSS/data-feed endpoint described by the authorization file.
