# Master prompt

A Claude Code mod that adds one bar above the prompt box:

    [Master prompt]  claude-opus-5-5 · context 34% · ~$0.42 est. · 5h limit 23.5%

- **The numbers** are Claude Code's own (model, context-window fill, the session's
  estimated cost as `/cost` shows it, and your 5-hour rate-limit window). They are
  read from the session and refreshed after each turn. Reading them makes no model call.
- **Master prompt** (click it, or focus the bar with ctrl+x tab and press `m`) takes the
  draft in your prompt box, asks the model to rewrite it into a stronger, more ambitious
  prompt, and puts the result back in the box. Nothing is sent: read it, edit it, press Enter.
  Once the session has a conversation, the rewrite runs as a fork of it, so it knows your
  project; before the first message it runs as a plain completion on your session's model.
- **Cancel** (`c`) stops a rewrite in progress. **Undo** (`u`) puts your original draft back.
- If you edit the draft while the rewrite runs, your edits win and the rewrite is dropped.

Only a press of Master prompt calls the model; that call counts toward the session's cost.
Works in the terminal and the Claude Desktop app.
