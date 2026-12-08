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

Examples:

```jsonc
{ "t": 1765119845000, "clock": 312, "kind": "action", "what": "mount srv-02 A02 U20 front", "ok": true }

// A command, written in full however it was typed ("sh int e1/1"), with what was typed and the output.
{ "t": 1765119900000, "clock": 41000, "kind": "command", "what": "a01-sw1 show interfaces Ethernet1/1", "ok": true,
  "data": { "input": "sh int e1/1", "output": ["Ethernet1/1 is up, line protocol is up (connected)", "..."] } }

// Input the device rejected: "!" before what was typed, ok false.
{ "t": 1765119910000, "clock": 41000, "kind": "command", "what": "a01-sw1 ! shw int", "ok": false, "data": { "input": "shw int", "output": ["..."] } }

// A certifier test, with its result.
{ "t": 1765119990000, "clock": 52000, "kind": "action", "what": "testLead lead-srv01", "ok": true,
  "data": { "pass": false, "reason": "split-pair", "lengthM": 2 } }

// Mission steps: phases, hints, each check at verify time, quiz answers and the final score.
{ "kind": "phase", "what": "phase do", "ok": true, "t": 0, "clock": 0 }
{ "kind": "hint", "what": "hint feeds 1", "ok": true, "t": 0, "clock": 0 }
{ "kind": "check", "what": "check clean", "ok": false, "data": { "why": "errors" }, "t": 0, "clock": 0 }
{ "kind": "quiz", "what": "quiz q.1-3.crc a", "ok": true, "t": 0, "clock": 0 }
{ "kind": "phase", "what": "phase debrief", "ok": true, "data": { "score": { "total": 92, "mastered": true } }, "t": 0, "clock": 0 }
```

`what` always starts with a verb (`mount`, `plug`, `testLink`…) or, for commands, the device id followed by the command.

## What the file is and isn't

- It is a record of practice in a simulator. It is not a certificate and doesn't prove competence on real equipment.
- It is stored only on the learner's device until they export it. Nothing is sent anywhere.
- The short **save code** (for moving progress between devices) holds progress and settings only. It never includes the evidence log.

## Versioning

A new `formatVersion` is introduced only when a field is removed or changes meaning. Adding optional fields keeps the version. Importers must accept older versions.
