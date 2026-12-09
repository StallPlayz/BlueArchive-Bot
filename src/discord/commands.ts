import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Client,
  EmbedBuilder,
  Events,
  MessageFlags,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  type ButtonInteraction,
  type Interaction,
  type StringSelectMenuInteraction,
} from "discord.js";
import { eq } from "drizzle-orm";
import {
  formatStudentProfilePages,
  studentDisplayName,
} from "./command-formatters.js";
import {
  availableBosses,
  listStudentGroups,
  paginate,
  studentClubName,
  studentsInGroup,
} from "./directory-data.js";
import { loadClubOverrides, type ClubOverrides } from "./club-overrides.js";
import { loadSchoolOverrides, type SchoolOverrides } from "./school-overrides.js";
import {
  loadStudentNameOverrides,
  type StudentNameOverrides,
} from "./student-name-overrides.js";
import { formatRoadmapEmbed } from "./formatter.js";
import type { Config } from "../config.js";
import type { Database } from "../db/postgres.js";
import { loadJoeStudentCatalog } from "../db/student-catalog-cache.js";
import { trackedItems } from "../db/schema.js";
import type { JoeStudentProfile } from "../types/student.js";
import type { RoadmapNotification } from "../types/notification.js";

const DIRECTORY_PAGE_SIZE = 25;

const commandDefinitions = [
  new SlashCommandBuilder()
    .setName("student")
    .setDescription("Browse released Global students and their full Joe profiles"),
  new SlashCommandBuilder()
    .setName("academy")
    .setDescription("Choose an academy and browse its released students"),
  new SlashCommandBuilder()
    .setName("club")
    .setDescription("Choose a club and browse its released students"),
  new SlashCommandBuilder()
    .setName("bosses")
    .setDescription("Browse active and upcoming Global raid bosses"),
].map((command) => command.toJSON());

type DirectoryScope = "all" | "academy" | "club";
type MessageComponentRow = ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>;
type MessageComponentInteraction = ButtonInteraction | StringSelectMenuInteraction;

function encodeFilter(filter: string): string {
  return filter ? encodeURIComponent(filter) : "_";
}

function decodeFilter(filter: string): string {
  return filter === "_" ? "" : decodeURIComponent(filter);
}

function short(value: string, maxLength: number): string {
  return value.length <= maxLength ? value : `${value.slice(0, maxLength - 3)}...`;
}

function button(
  customId: string,
  label: string,
  disabled: boolean,
): ButtonBuilder {
  return new ButtonBuilder()
    .setCustomId(customId)
    .setLabel(label)
    .setStyle(ButtonStyle.Secondary)
    .setDisabled(disabled);
}

function studentPageButtons(
  scope: DirectoryScope,
  filter: string,
  page: number,
  pageCount: number,
  groupPage: number,
): MessageComponentRow {
  const encodedFilter = encodeFilter(filter);
  const components = [
    button(`student-page|${scope}|${encodedFilter}|${page - 1}|${groupPage}`, "Previous", page === 0),
    button(`student-page|${scope}|${encodedFilter}|${page + 1}|${groupPage}`, "Next", page >= pageCount - 1),
  ];
  if (scope === "academy" || scope === "club") {
    components.push(
      button(
        `student-back|${scope}|${groupPage}`,
        scope === "academy" ? "Back to academies" : "Back to clubs",
        false,
      ),
    );
  }
  return new ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>().addComponents(...components);
}

function groupPageButtons(
  kind: "academy" | "club",
  page: number,
  pageCount: number,
): MessageComponentRow {
  return new ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>().addComponents(
    button(`group-page|${kind}|${page - 1}`, "Previous", page === 0),
    button(`group-page|${kind}|${page + 1}`, "Next", page >= pageCount - 1),
  );
}

function bossPageButtons(page: number, pageCount: number): MessageComponentRow {
  return new ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>().addComponents(
    button(`boss-page|${page - 1}`, "Previous", page === 0),
    button(`boss-page|${page + 1}`, "Next", page >= pageCount - 1),
  );
}

function studentProfileButtons(
  studentId: string,
  page: number,
  pageCount: number,
  scope: DirectoryScope,
  filter: string,
  listPage: number,
  groupPage: number,
): MessageComponentRow {
  const encodedId = encodeURIComponent(studentId);
  const encodedFilter = encodeFilter(filter);
  return new ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>().addComponents(
    button(
      `profile-page|${encodedId}|${page - 1}|${scope}|${encodedFilter}|${listPage}|${groupPage}`,
      "Previous profile page",
      page === 0,
    ),
    button(
      `profile-page|${encodedId}|${page + 1}|${scope}|${encodedFilter}|${listPage}|${groupPage}`,
      "Next profile page",
      page >= pageCount - 1,
    ),
    button(
      `profile-back|${scope}|${encodedFilter}|${listPage}|${groupPage}`,
      "Back to students",
      false,
    ),
  );
}

async function buildStudentDirectory(
  db: Database,
  scope: DirectoryScope,
  filter: string,
  requestedPage: number,
  clubOverrides: ClubOverrides,
  schoolOverrides: SchoolOverrides,
  studentNameOverrides: StudentNameOverrides,
  groupPage = 0,
): Promise<{ content: string; components: MessageComponentRow[] }> {
  const profiles = await loadJoeStudentCatalog(db);
  if (!profiles) {
    return {
      content: "The student catalog is not cached yet. The bot will populate it during its next successful startup sync.",
      components: [],
    };
  }

  const students = scope === "all"
    ? profiles
      .filter((profile) => profile.isReleasedGlobal && profile.baseStudentId === undefined)
      .sort((left, right) => left.name.localeCompare(right.name))
    : studentsInGroup(profiles, scope, filter, clubOverrides, schoolOverrides);
  const page = paginate(students, requestedPage, DIRECTORY_PAGE_SIZE);
  const heading = scope === "all"
    ? "Released Global students"
    : `Students · ${scope === "academy" ? "Academy" : "Club"}: ${filter}`;
  if (page.total === 0) {
    return {
      content: `${heading}\nNo released base students are available in this list.`,
      components: [],
    };
  }

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`pick-student|${scope}|${encodeFilter(filter)}|${page.page}|${groupPage}`)
    .setPlaceholder("Choose a student to open their profile")
    .addOptions(page.items.map((profile) => {
      const club = studentClubName(profile, clubOverrides);
      const school = schoolOverrides[profile.school] ?? profile.school;
      const description = [
        school,
        club && club !== "-" ? club : undefined,
      ].filter((value): value is string => Boolean(value)).join(" · ");
      return {
        label: short(studentDisplayName(profile, studentNameOverrides[profile.id]), 100),
        value: profile.id,
        description: short(description || "Global student", 100),
      };
    }));

  return {
    content: `${heading} · Page ${page.page + 1}/${page.pageCount} · ${page.total} students`,
    components: [
      new ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>().addComponents(menu),
      studentPageButtons(scope, filter, page.page, page.pageCount, groupPage),
    ],
  };
}

async function buildGroupDirectory(
  db: Database,
  kind: "academy" | "club",
  requestedPage: number,
  clubOverrides: ClubOverrides,
  schoolOverrides: SchoolOverrides,
): Promise<{ content: string; components: MessageComponentRow[] }> {
  const profiles = await loadJoeStudentCatalog(db);
  if (!profiles) {
    return {
      content: "The student catalog is not cached yet. The bot will populate it during its next successful startup sync.",
      components: [],
    };
  }
  const groups = listStudentGroups(profiles, kind, clubOverrides, schoolOverrides);
  const page = paginate(groups, requestedPage, DIRECTORY_PAGE_SIZE);
  if (page.total === 0) {
    return { content: `No ${kind}s are available in the cached student catalog.`, components: [] };
  }

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`pick-group|${kind}|${page.page}`)
    .setPlaceholder(kind === "academy" ? "Choose an academy" : "Choose a club")
    .addOptions(page.items.map((group) => ({
      label: short(group.key, 100),
      value: group.key,
      description: `${group.count} released student${group.count === 1 ? "" : "s"}`,
    })));

  return {
    content: `Choose an ${kind} · Page ${page.page + 1}/${page.pageCount} · ${page.total} available`,
    components: [
      new ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>().addComponents(menu),
      groupPageButtons(kind, page.page, page.pageCount),
    ],
  };
}

async function loadCachedBosses(db: Database): Promise<RoadmapNotification[]> {
  const rows = await db.select({ rawPayload: trackedItems.rawPayload })
    .from(trackedItems)
    .where(eq(trackedItems.category, "raids"));
  const notifications = rows.flatMap(({ rawPayload }) => (
    rawPayload.category === "raids" ? [rawPayload] : []
  ));
  return availableBosses(notifications);
}

async function buildBossDirectory(
  db: Database,
  requestedPage: number,
): Promise<{ content: string; components: MessageComponentRow[] }> {
  const bosses = await loadCachedBosses(db);
  const page = paginate(bosses, requestedPage, DIRECTORY_PAGE_SIZE);
  if (page.total === 0) {
    return {
      content: "No active or upcoming raid bosses are in the cached Joe roadmap yet.",
      components: [],
    };
  }

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`pick-boss|${page.page}`)
    .setPlaceholder("Choose a boss to open its roadmap entry")
    .addOptions(page.items.map((boss) => ({
      label: short(boss.title, 100),
      value: boss.id,
      description: short(`${boss.kind} · ${boss.startAt.slice(0, 10)}`, 100),
    })));

  return {
    content: `Active and upcoming raid bosses · Page ${page.page + 1}/${page.pageCount} · ${page.total} entries`,
    components: [
      new ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder>().addComponents(menu),
      bossPageButtons(page.page, page.pageCount),
    ],
  };
}

async function updateStudentProfile(
  interaction: MessageComponentInteraction,
  db: Database,
  studentId: string,
  requestedPage: number,
  scope: DirectoryScope,
  filter: string,
  listPage: number,
  clubOverrides: ClubOverrides,
  schoolOverrides: SchoolOverrides,
  studentNameOverrides: StudentNameOverrides,
  groupPage: number,
): Promise<void> {
  const profiles = await loadJoeStudentCatalog(db);
  const profile = profiles?.find((student) => student.id === studentId);
  if (!profile) {
    await interaction.update({
      content: "That student is no longer present in the cached catalog. Reopen the directory after the next sync.",
      embeds: [],
      components: [],
    });
    return;
  }

  const pages = formatStudentProfilePages(
    profile,
    clubOverrides[profile.id],
    schoolOverrides[profile.school],
    studentNameOverrides[profile.id],
  );
  const page = Math.min(Math.max(0, requestedPage), pages.length - 1);
  await interaction.update({
    content: null,
    embeds: pages[page],
    components: [studentProfileButtons(
      profile.id,
      page,
      pages.length,
      scope,
      filter,
      listPage,
      groupPage,
    )],
  });
}

async function updateStudentDirectory(
  interaction: MessageComponentInteraction,
  db: Database,
  scope: DirectoryScope,
  filter: string,
  page: number,
  clubOverrides: ClubOverrides,
  schoolOverrides: SchoolOverrides,
  studentNameOverrides: StudentNameOverrides,
  groupPage = 0,
): Promise<void> {
  const view = await buildStudentDirectory(
    db,
    scope,
    filter,
    page,
    clubOverrides,
    schoolOverrides,
    studentNameOverrides,
    groupPage,
  );
  await interaction.update(view);
}

async function handleCommand(
  interaction: Interaction,
  db: Database,
  config: Config,
  clubOverrides: ClubOverrides,
  schoolOverrides: SchoolOverrides,
  studentNameOverrides: StudentNameOverrides,
): Promise<void> {
  if (interaction.isChatInputCommand()) {
    switch (interaction.commandName) {
      case "student": {
        const view = await buildStudentDirectory(
          db,
          "all",
          "",
          0,
          clubOverrides,
          schoolOverrides,
          studentNameOverrides,
        );
        await interaction.reply({ ...view, flags: MessageFlags.Ephemeral });
        return;
      }
      case "academy":
      case "club": {
        const view = await buildGroupDirectory(
          db,
          interaction.commandName,
          0,
          clubOverrides,
          schoolOverrides,
        );
        await interaction.reply({ ...view, flags: MessageFlags.Ephemeral });
        return;
      }
      case "bosses": {
        const view = await buildBossDirectory(db, 0);
        await interaction.reply({ ...view, flags: MessageFlags.Ephemeral });
        return;
      }
      default:
        return;
    }
  }

  if (interaction.isStringSelectMenu()) {
    const parts = interaction.customId.split("|");
    const selection = interaction.values[0];
    if (!selection) return;

    if (parts[0] === "pick-group") {
      const kind = parts[1] as "academy" | "club";
      await updateStudentDirectory(
        interaction,
        db,
        kind,
        selection,
        0,
        clubOverrides,
        schoolOverrides,
        studentNameOverrides,
        Number(parts[2] ?? "0"),
      );
      return;
    }
    if (parts[0] === "pick-student") {
      const scope = parts[1] as DirectoryScope;
      const filter = decodeFilter(parts[2] ?? "_");
      const listPage = Number(parts[3] ?? "0");
      const groupPage = Number(parts[4] ?? "0");
      const profile = (await loadJoeStudentCatalog(db))?.find((student) => student.id === selection);
      if (!profile) {
        await interaction.update({
          content: "That student is no longer present in the cached catalog.",
          embeds: [],
          components: [],
        });
        return;
      }
      const pages = formatStudentProfilePages(
        profile,
        clubOverrides[profile.id],
        schoolOverrides[profile.school],
        studentNameOverrides[profile.id],
      );
      await interaction.update({
        content: null,
        embeds: pages[0],
        components: [studentProfileButtons(
          profile.id,
          0,
          pages.length,
          scope,
          filter,
          listPage,
          groupPage,
        )],
      });
      return;
    }
    if (parts[0] === "pick-boss") {
      const boss = (await loadCachedBosses(db)).find((item) => item.id === selection);
      await interaction.update({
        content: boss ? null : "That raid entry is no longer active or upcoming.",
        embeds: boss ? [formatRoadmapEmbed(boss, config.displayTimezone)] : [],
        components: [],
      });
      return;
    }
    return;
  }

  if (interaction.isButton()) {
    const parts = interaction.customId.split("|");
    if (parts[0] === "student-page") {
      await updateStudentDirectory(
        interaction,
        db,
        parts[1] as DirectoryScope,
        decodeFilter(parts[2] ?? "_"),
        Number(parts[3] ?? "0"),
        clubOverrides,
        schoolOverrides,
        studentNameOverrides,
        Number(parts[4] ?? "0"),
      );
      return;
    }
    if (parts[0] === "group-page") {
      const view = await buildGroupDirectory(
        db,
        parts[1] as "academy" | "club",
        Number(parts[2] ?? "0"),
        clubOverrides,
        schoolOverrides,
      );
      await interaction.update(view);
      return;
    }
    if (parts[0] === "boss-page") {
      await interaction.update(await buildBossDirectory(db, Number(parts[1] ?? "0")));
      return;
    }
    if (parts[0] === "profile-page") {
      await updateStudentProfile(
        interaction,
        db,
        decodeURIComponent(parts[1]),
        Number(parts[2]),
        parts[3] as DirectoryScope,
        decodeFilter(parts[4]),
        Number(parts[5]),
        clubOverrides,
        schoolOverrides,
        studentNameOverrides,
        Number(parts[6] ?? "0"),
      );
      return;
    }
    if (parts[0] === "profile-back") {
      await updateStudentDirectory(
        interaction,
        db,
        parts[1] as DirectoryScope,
        decodeFilter(parts[2]),
        Number(parts[3]),
        clubOverrides,
        schoolOverrides,
        studentNameOverrides,
        Number(parts[4] ?? "0"),
      );
      return;
    }
    if (parts[0] === "student-back") {
      const kind = parts[1] as "academy" | "club";
      await interaction.update(await buildGroupDirectory(
        db,
        kind,
        Number(parts[2] ?? "0"),
        clubOverrides,
        schoolOverrides,
      ));
    }
  }
}

async function replyWithFailure(interaction: Interaction, error: unknown): Promise<void> {
  console.error("Directory command interaction failed.", error);
  if (!interaction.isRepliable()) return;

  const payload = {
    content: "The directory command failed while loading its cached data. Please try again shortly.",
    flags: MessageFlags.Ephemeral as const,
  };
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(payload);
    } else {
      await interaction.reply(payload);
    }
  } catch (replyError) {
    console.error("Could not send the directory command error response.", replyError);
  }
}

export async function registerDirectoryCommands(
  client: Client<true>,
  db: Database,
  config: Config,
): Promise<void> {
  const clubOverrides = await loadClubOverrides();
  const schoolOverrides = await loadSchoolOverrides();
  const studentNameOverrides = await loadStudentNameOverrides();
  client.on(Events.InteractionCreate, (interaction) => {
    if (
      !interaction.isChatInputCommand()
      && !interaction.isStringSelectMenu()
      && !interaction.isButton()
    ) {
      return;
    }
    void handleCommand(
      interaction,
      db,
      config,
      clubOverrides,
      schoolOverrides,
      studentNameOverrides,
    ).catch((error: unknown) => {
      void replyWithFailure(interaction, error);
    });
  });

  if (!client.application) {
    throw new Error("Discord application is unavailable for slash-command registration");
  }
  const guildIds = [...client.guilds.cache.keys()];
  if (guildIds.length === 0) {
    await client.application.commands.set(commandDefinitions);
    console.warn("No Discord guilds were cached; directory commands were registered globally.");
    return;
  }

  for (const guildId of guildIds) {
    await client.application.commands.set(commandDefinitions, guildId);
  }
  console.info(`Registered ${commandDefinitions.length} directory commands in ${guildIds.length} guild(s).`);
}
