# Evidence export format (portfolio of evidence)

Learners can export their saved game and the evidence log of their mission attempts as one JSON file (**Settings → Export progress**). A training provider or employer can read the file to see what the learner did, not just their scores. A PDF version comes later.

This page documents format version 1. The format is checked by `src/save/export-import.ts` and its tests.

## File

- Name: `cold-aisle-YYYY-MM-DD.coldaisle.json`
- Encoding: UTF-8 JSON

```jsonc
{
  "format": "cold-aisle-save",      // always this value
  "formatVersion": 1,                // changes only when the layout below changes
  "exportedAt": "2026-12-07T15:04:05.000Z",
  "game": { "name": "Cold Aisle", "build": "0.1.0" },
  "save": { /* the saved game: settings, progress, the mission in progress */ },
  "evidence": {
    "<attemptId>": [ /* evidence entries, oldest first */ ]
  }
}
```

### `save`

| Field | Meaning |
|---|---|
| `schemaVersion` | Version of the save layout (migrated forward on import) |
| `savedAt` | When the game was last saved (ms since 1970, UTC) |
| `settings` | Display, input and accessibility settings |
| `progress.missions` | Per mission: best score (0–100), mastered, completed, number of attempts |
| `active` | The mission in progress, if any, including its simulation state |

### Evidence entries

Each mission attempt has its own list, keyed by attempt id. Entries are only ever added, never changed.

| Field | Meaning |
|---|---|
| `t` | Real-world time of the entry (ms since 1970, UTC) |
| `clock` | Simulation clock at that moment |
| `kind` | `action`, `command`, `output`, `check`, `hint`, `quiz`, `phase` or `note` |
| `what` | Short machine-readable summary, e.g. `plug cable-3 a srv-02:eth0` |
| `ok` | Whether the action or check succeeded (absent when it doesn't apply) |
| `data` | Extra details, e.g. the command's output or the check's result |

Example:

```json
{ "t": 1765119845000, "clock": 312, "kind": "action", "what": "mount srv-02 A02 U20 front", "ok": true }
```

## What the file is and isn't

- It is a record of practice in a simulator. It is not a certificate and doesn't prove competence on real equipment.
- It is stored only on the learner's device until they export it. Nothing is sent anywhere.
- The short **save code** (for moving progress between devices) holds progress and settings only. It never includes the evidence log.

## Versioning

A new `formatVersion` is introduced only when a field is removed or changes meaning. Adding optional fields keeps the version. Importers must accept older versions.
