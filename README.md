# Blue Archive Discord Bot

A private Discord bot for Blue Archive Global notifications and interactive game-data lookups. It uses Joe's BA Tools as its primary data source, Ennead as a banner fallback, and SchaleDB for available artwork.

## Features

- Banner, Global roadmap, event, and raid notifications with change detection.
- Student birthday notifications, once per character per year, using the base student's portrait.
- Welcome alerts when a base student's `isReleasedGlobal` status changes to `true`.
- Persistent student profiles and notification state in PostgreSQL.
- Private, paginated slash-command directories:
  - `/student` — browse released Global base students.
  - `/academy` — choose an academy, then browse its students.
  - `/club` — choose a club, then browse its students.
  - `/bosses` — browse active and upcoming raid bosses in Joe's roadmap.
- Student profile pages include Joe's available profile fields and portrait. Boss entries show Joe's roadmap information and artwork when available; there is no separate boss-profile endpoint in this integration.

## Requirements

- Node.js 20 or newer
- PostgreSQL
- A Discord application and bot, invited to your server with the `bot` and `applications.commands` scopes

The bot uses the Discord `Guilds` intent only. It does not need privileged message-content or member intents.

## Setup

In PowerShell, from the project directory:

```powershell
npm install
cp .env.example .env
```

Edit `.env` and set at least:

```env
DISCORD_TOKEN=your_bot_token
DATABASE_URL=postgresql://user:password@host:5432/database
CHANNEL_ID_BANNERS=your_banner_channel_id
```

Channel IDs are numeric Discord IDs. If `CHANNEL_ID_BANNERS` is omitted, set `DEFAULT_CHANNEL_ID` instead. Other notification channels fall back to `DEFAULT_CHANNEL_ID`, or to the banner channel when no default is set.

Create/update the database tables, then start the bot:

```powershell
npm run db:push
npm run dev
```

For a production build:

```powershell
npm run build
npm start
```

Keep the process running to receive notifications on time. PostgreSQL retains the bot's snapshots while the computer is off; after startup, the bot immediately polls and compares the latest data with its saved state.

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `DISCORD_TOKEN` | Bot token; required | — |
| `DATABASE_URL` | PostgreSQL connection string; required | — |
| `CHANNEL_ID_BANNERS` | Banner notification channel | `DEFAULT_CHANNEL_ID` |
| `DEFAULT_CHANNEL_ID` | Fallback channel for notification categories | Banner channel |
| `CHANNEL_ID_ROADMAP` | General roadmap alerts | Default channel |
| `CHANNEL_ID_RAIDS` | Raid and drill alerts | Default channel |
| `CHANNEL_ID_EVENTS` | Event alerts | Default channel |
| `CHANNEL_ID_BIRTHDAYS` | Birthday alerts | Default channel |
| `CHANNEL_ID_NEW_STUDENTS` | New Global student welcomes | Default channel |
| `POLL_INTERVAL_MINUTES` | Polling interval; must be a positive integer | `45` |
| `DISPLAY_TIMEZONE` | Timezone used for displayed dates and birthdays | `Asia/Jakarta` |
| `PING_DEFAULT` | Optional user or role mention for notifications | None |
| `PING_BANNERS` | Optional banner mention; falls back to `PING_DEFAULT` | None |
| `PING_RAIDS` | Optional raid mention; falls back to `PING_DEFAULT` | None |
| `JOEXYZ_BASE_URL` | Joe API base URL | `https://ba.joexyz.online/api/v1` |
| `ENNEAD_BASE_URL` | Ennead API base URL | `https://api.ennead.cc/buruaka` |
| `SCHALEDB_API_BASE_URL` | SchaleDB GitHub API base URL | `https://api.github.com/repos/SchaleDB/SchaleDB` |
| `SCHALEDB_ASSET_BASE_URL` | SchaleDB image base URL | `https://schaledb.com` |

See [.env.example](./.env.example) for the complete template. Do not commit `.env`; it contains local credentials and is excluded by `.gitignore`.

## Slash commands

Commands are registered for the Discord servers the bot is connected to. Each command and its select-menu interactions are ephemeral, so only the user who invoked the command sees the results.

Discord select menus show at most 25 options per page; the directories include Previous/Next controls when needed. `/student`, `/academy`, and `/club` list Global-released base students and exclude outfit variants. `/bosses` uses active/upcoming raid entries already stored from Joe's roadmap; it is not a complete encyclopedia of every Blue Archive boss.

Club names can be manually corrected in [`data/club-overrides.json`](./data/club-overrides.json), using each Joe student ID as a key and the display name as its value, for example `{ "aoba": "Freight Logistics Department" }`. Overrides apply to club grouping, student list labels, and profile pages.

School names can be manually corrected in [`data/school-overrides.json`](./data/school-overrides.json), using Joe's school ID (the raw `school` value, such as `Abydos`) as the key and the display name as the value, for example `{ "Abydos": "Abydos High School" }`. One override applies to every student in that school. If an ID is not in the file yet, the bot displays Joe's raw school ID until you add an override. Overrides apply to academy grouping, student list labels, and profile pages.

Student names can be manually corrected in [`data/student-name-overrides.json`](./data/student-name-overrides.json), using the Joe student ID as the key and the display name as the value, for example `{ "shiroko_terror": "Sunaookami Shiroko (Terror)" }`. Overrides apply to student menus and profile titles.

## Data and offline behavior

- Student profiles, birthday data, Global release statuses, and notification tracking are persisted in PostgreSQL.
- A new-student baseline is established silently on its first successful scan. Later scans compare each base student's release status and welcome newly released students.
- Notifications that were queued but not delivered are retried after restart, even if they disappear from the latest API response.
- When the bot is offline, it cannot poll or send. On restart, it can detect changes that remain represented in Joe's current data. An item that appeared and disappeared entirely while the bot was offline cannot be recovered unless the API still returns it.
- Birthday alerts are sent only for the current date in `DISPLAY_TIMEZONE`. Starting the bot on a student's birthday can send that day's alert; starting the next day does not send yesterday's birthday.
- Joe's API is rate-limited. Student profile refreshes are paced, so a full refresh can take several minutes.

To initialize missing student catalog and Global release baseline data without connecting to Discord or sending messages:

```powershell
npm run students:baseline
```

The command preserves any existing release baseline.

## Development

```powershell
npm test
npm run build
```

`npm run dev` starts the bot with `tsx watch`; restarting it also starts its notification pollers. Avoid running multiple bot instances against the same Discord server and database, as that can cause duplicate work.

## Data sources

- [Joe's BA Tools API](https://ba.joexyz.online/developers) — student profiles, banners, and Global roadmap.
- [Ennead BA API](https://api.ennead.cc/buruaka) — banner fallback.
- [SchaleDB](https://schaledb.com/) — student portraits and available raid/event artwork.
