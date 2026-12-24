# Held-out set

Thirty inquiries that were written and locked before the offline reader existed. `lock.json` holds the checksum, and the eval refuses to run if `cases.json` was changed.

- Do not change a rule or a prompt because of a case in this file.
- If that ever happens, move the case to `evals/dev`, write a new one, and lock the file again.
- Failures stay listed in the main README.

The first run was made once, when the rules were finished: 23 of 30. Later runs repeat it after changes to the code, to show that nothing got worse. The scoring of a pass has not changed since then. The note on whether a mistake would be noticed was added afterwards.
