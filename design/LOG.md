# Design change log

## 2026-12-02: record judge retry and event limits

S277 issue #13 records the accepted S269 review risks in TECHNICAL 5–6: capped judge rows are not retried on a later grant, and `changed` handlers do not inspect `from` or `interface`.

## 2026-12-02: positions belong to their question

Deputy D-POS: "a position is a root claim of its own question: its key includes the question, so \"Yes\" under two questions is two nodes; every other claim stays shared per F-MAP-1 and F-MAP-5."

- F-DEL-2 clarified (must, said)
- F-MAP-1 clarified for positions (must, inferred)
- F-MAP-5 clarified for positions (must, said)
- TECHNICAL 1 and 4 updated with the question-scoped key and no-migration decision.
