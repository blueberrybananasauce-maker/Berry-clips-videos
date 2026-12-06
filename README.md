# Berry mods for Claude Code

## master-prompt

A bar above the prompt box that shows Claude Code's own numbers (model, context, estimated cost, 5-hour limit)
and a **Master prompt** button that rewrites your draft into a stronger prompt and puts it back in the box
for you to read before sending. See [plugins/master-prompt/README.md](plugins/master-prompt/README.md).

### Install

In a terminal, start `claude` and type:

```
/plugin install master-prompt --marketplace blueberrybananasauce-maker/Berry-clips-videos
```

Answer `y` to add the marketplace, then press Enter for the user scope. It then works in the terminal and in
Code sessions the Desktop app starts.

In the Desktop app alone: click + next to the prompt box, then Plugins, Add marketplace with
`blueberrybananasauce-maker/Berry-clips-videos`, then Add plugin.

## watch (video skill)

`.claude/skills/watch` is a copy of the MIT-licensed [watch skill](https://github.com/bradautomates/claude-video) (v0.3.2).
Any Claude Code session opened on this repo, including cloud sessions, can use it: ask Claude to "use the watch skill
on videos/rain_debt.mp4" or on a video URL, and it turns the video into timestamped frames and a transcript.
It needs Python 3.10+, FFmpeg and yt-dlp (`pip install -U "yt-dlp[default]"`).
