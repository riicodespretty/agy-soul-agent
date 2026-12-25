# Glossary

The words that the code and the docs of agy-soul-agent use. Use the bold word, and not the ones after _Avoid_.

## Souls

**Soul**: A persona for an agent: a folder with a `soul.json` and Markdown files. _Avoid_: character, profile

**SoulSpec**: The [format](https://github.com/clawsouls/soulspec) of a Soul on the disk. _Avoid_: spec

**Manifest**: The checked content of `soul.json`, together with the texts that the loader reads from the other files of the Soul. Its type is `SoulManifest` in `src/types.ts`. _Avoid_: config

**Level**: How much of a Soul the model gets, from 1 to 3. Level 1 is the display name and a summary. Level 2 is the personality, the identity and the rules. Level 3 adds the style, the agent behavior, the user template, the examples and the Heartbeats. The default is 3. _Avoid_: tier, depth

**Search folder**: One of the eight folders where the plugin looks for Souls. The first match wins. Six are in the home folder: `~/.gemini/souls`, `~/.omp/agent/souls`, `~/.pi/agent/souls`, `~/.clawsouls/souls`, `~/.openclaw/souls/clawsouls` and `~/.openclaw/souls`. Two belong to the working folder: `.agents/souls` and `./souls`. The list is `SOUL_SEARCH_PATHS` in `src/loader.ts`. _Avoid_: search path

**Soul key**: The folder name of a Soul inside its Search folder: `<name>`, or `<owner>/<name>` one level deeper. The name in the Manifest can differ. `use` tries the key first and that name second. _Avoid_: id

**Origin**: The absolute path where a Soul was found: its Search folder and its Soul key. Links in it are not followed. _Avoid_: source, location

**Saved soul**: The active Soul in `~/.gemini/config/agy-soul-agent/active-soul.json`: its Soul key, Origin, Level, Heartbeat mode, heartbeat text and Activation anchor. There is one for all projects. _Avoid_: default soul, current soul

## Rule file

**Rule file**: `~/.gemini/config/plugins/agy-soul-agent/rules/AGENTS.md`. It holds the text of the active Soul at its Level, and Antigravity loads it in every new session. _Avoid_: prompt file

**Rule cap**: 24,000 bytes. Antigravity cuts a rule file that is larger. The plugin warns, but writes the whole text. _Avoid_: limit

## Heartbeats

**Model call**: One request of Antigravity to the model. The hook runs before each of them. One answer to the user can take many Model calls. _Avoid_: turn, invocation

**Heartbeat**: A message to the model that repeats the `HEARTBEAT.md` of the active Soul. It needs Level 3. _Avoid_: ping, tick

**Beat**: A Model call at which a Heartbeat comes.

**Heartbeat mode**: How often Beats come. `off` is never. `lite` is every 6th Model call. `full` is at 6, 18, 36 and 108, and then every 108th. A whole number N above 0 is every Nth. _Avoid_: frequency

**Activation anchor**: The time in `updatedAt` of the Saved soul. `use`, `sync` and `heartbeat` set it. When it changes, each conversation counts its Model calls from 1 again. _Avoid_: start time

## Plugin

**Bundle**: One of the two built files `scripts/cli.mjs` and `scripts/heartbeat-hook.mjs`. Each holds all code that it needs, so the installed plugin has no `node_modules/`. _Avoid_: build output
