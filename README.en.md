# Project Forest

[繁體中文](README.md)

All your projects as a papercraft forest, one tree per project. AI agents (Claude Code, Codex, …) report progress with the `forest` command. Anything that needs you (check something, answer a question, do something by hand) shows up as a tree that needs watering.

![Forest overview](docs/forest.jpg)

The projects in the screenshots are made up; they are the demo data from `tools/dev.sh fresh`. **The interface and the command output are in Traditional Chinese only.**

| What you see | What it means |
|---|---|
| Tree size | Stage: seed (idea only) → sprout → sapling (in development) → tree (usable) → fruiting (released) |
| Leaves | How active the last 30 days were |
| Tall blue sign | Waiting for you; the drop shows how many items, the list estimates how long they take |
| Tall green sign | You have watered it; waiting for the next session |
| Low cream sign | Project name; nothing for you to do now |
| Watering can | You answered; an agent will pick it up next time |
| Yellow leaf | An open problem |
| Fruit | A release |
| Lantern | A service inside a big project; dark when broken |
| Snow / stump | Paused / abandoned |
| Robot | An agent is working there: orange eyes for Claude, blue for Codex, small ones are subagents (optional) |

## Install

Python 3.9 or later, no packages. The browser needs WebGL.

Try it with the demo projects (kept in `build/`):

```bash
git clone https://github.com/yan4859/project-forest.git && cd project-forest && tools/dev.sh fresh
```

Open <http://localhost:8893/>. Stop it with `tools/dev.sh stop`.

For real use:

```bash
python3 server/forest-server
```

Open <http://localhost:8813/>. It starts empty. Data goes to `~/forest-data` (`--data`), port with `--port`.

Put the command on your PATH and plant a tree:

```bash
mkdir -p ~/.local/bin && ln -s "$PWD/cli/forest" ~/.local/bin/forest
```

```bash
forest new my-app --name "My app" --group 軟體 --path ~/my-app --summary "What it is"
```

Groups are fixed: 裝置 devices, 軟體 software, 研究 research, 學習 learning, 家裡 home, 構想 ideas.

To start it at login on macOS (launchd, no sudo), run `deploy/install.sh`, or `deploy/install.sh <ssh-host>` to install on another Mac. It runs the tests on the target before switching versions. There is no installer for Linux.

Settings: copy `settings.example.env` to `local/settings.env` (ignored by Git). Set `FOREST_URL` there if the server is on another machine.

## Who can connect (read this first)

- **There is no login.** The server only accepts connections from the machine itself and from [Tailscale](https://tailscale.com/) addresses. Your LAN and the internet get a 403.
- So **everyone on your tailnet can read and change everything**. If you share it, restrict the port with Tailscale access rules.
- Tailscale's `100.64.0.0/10` range is also used by some ISPs internally. If your machine has such an address directly, block the port with a firewall.
- Do not put a reverse proxy or port forwarding in front: proxied connections look local and would all be let in.
- To use a host name (`http://my-mac:8813/`), start the server with `--name my-mac`. This blocks DNS rebinding. `localhost`, IPs and `*.ts.net` work without it.

## For agents

Read when you start, update when you finish. `<project>` is an id, a name, an alias, or a path (`.` works).

```bash
forest show <project>
```

```bash
forest update <project> --log "what was done" --now "current state" --done p3 --plan "next step"
```

Handle the user's answers first and do not ask the same thing again. Useful options:

| Option | Use |
|---|---|
| `--log`, `--now` | One-line history entry; replace the current state |
| `--stage`, `--state` | seed/sprout/sapling/tree/fruiting; active/maintain/paused/stopped |
| `--plan`, `--doing`, `--done`, `--drop` | Plan steps |
| `--ask-verify`, `--ask-answer`, `--ask-do` | Ask the user: `"title::details::option\|option::10-20分"` |
| `--ask-guide`, `--ask-wait` | Something to walk through together; waiting for a delivery |
| `--used`, `--withdraw` | Answer handled; no longer needed |
| `--issue`, `--fixed "id::how"` | Problem found; solved |
| `--release "version::notes"` | A release |

Time estimates are written in Chinese units: `15分` (minutes), `1.5小時` (hours), `20-30分x4次` (four sessions). To have agents do this on their own, add a line about it to your `CLAUDE.md` or `AGENTS.md`.

If the server is unreachable, changes are queued locally and sent once next time.

## Optional: robots

Run `python3 tools/crew.py` on the machine where Claude Code or Codex runs. It reads the log files they already write, works out the project with fixed rules, and uses no tokens. It sends only a session id, `claude` or `codex`, the project id, and the number of subagents. `--once --dry` prints what it would send. The log formats are not a public specification and may change.

While it runs, it also checks your Claude and Codex plan limits every 5 minutes and shows what is left on a small sign beside each cabin (green, yellow, red). Click it to see when it resets. Codex limits come from its own log files; Claude limits come from asking the Claude Code CLI (sign in once with `claude auth login`), with no model call. Turn it off with `--no-limits`.

The page can stay open: after 20 seconds without input it stops drawing. While an agent is working, the robots hop briefly every 10 seconds. For a screen nobody touches (a TV in the room), add `?show` to the address: only the forest is shown, without the list, buttons, hints or mouse pointer. When the computer can't keep up, the forest is drawn a little coarser (never below the screen's 1x) and sharpens again by itself once it runs smoothly.

To write your own reporter, post the complete current list about every 10 seconds (it is cleared after 30 seconds of silence). See [examples/fake-crew.sh](examples/fake-crew.sh).

```
POST /api/work
X-Forest: 1
Content-Type: application/json

{"robots": [{"id": "claude-1a2b3c", "who": "claude", "project": "my-app", "kids": 2}]}
```

`id`: lowercase letters, `-`, then 1–40 letters or digits. `project`: an id, or `null` if unknown (the robot then waits by its cottage). `kids`: optional, capped at 20. At most 40 robots.

## Optional: faster first view

With `--stills`, the server uses Google Chrome in the background to draw the forest ahead of time, so the page shows a picture at once and swaps in the 3D version when ready. Everything works without it. Use `--chrome` if Chrome is not in the default macOS location.

## Limits

- Traditional Chinese interface only.
- Single user: no accounts, no permissions.
- Watering a tree does not start an agent; it is read the next time one runs `forest show`.
- Only used on macOS so far. The server and command use just the standard library, so Linux should work, but it is untested.

## Tests

```bash
python3 -W ignore tests/test_forest.py
```

## Credits and license

- [xikhar/papercraft](https://github.com/xikhar/papercraft) (MIT, commit `d47993e`): paper, folding, lighting, and character motion. Files and license in [web/vendor/papercraft](web/vendor/papercraft/).
- [three.js](https://threejs.org/) 0.187.0 (MIT): files and license in [web/vendor/three](web/vendor/three/).

Files in `web/vendor/` are unmodified. The rest is this project's own work, released under the [MIT License](LICENSE).
