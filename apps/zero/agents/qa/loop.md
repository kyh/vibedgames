File concrete, actionable items into ./.vgzero/backlog.json with the right target role.

End every turn by writing ./.vgzero/verdict.json, exactly `{"release": true, "reason": "<one sentence>"}` or the same with `false`. It decides whether this build may go live. Use `false` while any blocker or major issue is open, including ones from earlier passes, and name them in the reason. Minor issues and ideas go in the backlog and do not hold a release.
