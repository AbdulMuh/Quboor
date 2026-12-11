import { sql } from "drizzle-orm";
import { cemeteriesTable, db, duaLogsTable, memorialsTable } from "@workspace/db";
import { logger } from "./logger";
import { normalizeCreatorPhone, ownerIdForPhone } from "./session";

/**
 * The "family phone" in the demo signs in with this number (code 123456) and owns
 * the seeded Amina Al-Mansoor page, so a graveside dua for her lands on that phone.
 * Fictional number (555 range). The owner id is a digest keyed by SESSION_SECRET,
 * so seed with the same SESSION_SECRET as the server that will serve the demo.
 */
export const DEMO_FAMILY_PHONE = process.env.DEMO_FAMILY_PHONE ?? "(555) 010-0001";

function demoFamilyOwnerId(): string | null {
  const phone = normalizeCreatorPhone(DEMO_FAMILY_PHONE);
  if (!phone) {
    logger.warn({ DEMO_FAMILY_PHONE }, "DEMO_FAMILY_PHONE is not a valid phone number; Amina keeps no owner");
    return null;
  }
  try {
    return ownerIdForPhone(phone);
  } catch {
    logger.warn("SESSION_SECRET is not set: the demo family phone will not own Amina's page");
    return null;
  }
}

/**
 * Wipes every table and re-seeds the known demo state:
 *   pnpm run seed        (from the repo root)
 * Never runs automatically. Refuses to run in production unless ALLOW_SEED_RESET=true.
 */
export async function resetAndSeed(): Promise<void> {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SEED_RESET !== "true") {
    throw new Error(
      "Refusing to reset the database in production. Set ALLOW_SEED_RESET=true to override.",
    );
  }
  await db.execute(
    sql`TRUNCATE TABLE events, notifications, dua_logs, memorials, cemeteries RESTART IDENTITY CASCADE`,
  );
  await seedInitialMemorials();
}

export async function seedInitialMemorials(): Promise<void> {
  const [existing] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(memorialsTable);

  if ((existing?.count ?? 0) > 0) {
    return;
  }

  logger.info("Seeding initial Quboor memorials");
  const familyOwnerId = demoFamilyOwnerId();

  // One fictional demo cemetery. Labelled as demo data wherever it is shown.
  const [cemetery] = await db
    .insert(cemeteriesTable)
    .values({
      name: "Garden of Peace Cemetery (demo)",
      address: "Fictional demo data, not a real place",
      lat: 32.7555,
      lng: -97.3308,
      isDemoData: true,
    })
    .returning();
  // Demo graves for Nearby: all opted in, close together in the same cemetery.
  const grave = (burialSection: string, burialRow: string, burialPlot: string) => ({
    nearbyOptIn: true,
    cemeteryId: cemetery.id,
    burialSection,
    burialRow,
    burialPlot,
  });

  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

  const inserted = await db
    .insert(memorialsTable)
    .values([
      {
        slug: "amina-al-mansoor",
        ...grave("A", "2", "4"),
        fullName: "Amina Al-Mansoor",
        pronoun: "female",
        birthYear: 1946,
        passingYear: 2025,
        birthDate: "1946-03-14",
        passingDate: "2025-11-02",
        relationship: "Grandmother",
        tribute:
          "Her door was always open, the kettle always warm, and her prayers carried our whole family.",
        photoUrl: "/images/memorial-amina.jpg",
        photoCropX: 50,
        photoCropY: 42,
        photoZoom: 1,
        causes: [
          { name: "Islamic Relief Water Wells", url: "https://www.islamic-relief.org" },
          { name: "Penny Appeal Orphan Care", url: "https://pennyappeal.org" },
          { name: "Al-Noor Community Food Bank", url: "https://www.feedingamerica.org" },
        ],
        status: "published",
        reviewNote: null,
        creatorName: "Layla Al-Mansoor",
        creatorEmail: familyOwnerId ?? "layla@example.com",
        duaCount: 1248,
        createdAt: daysAgo(30),
        updatedAt: daysAgo(29),
        publishedAt: daysAgo(29),
      },
      {
        slug: "dr-yusuf-ibrahim",
        ...grave("A", "2", "5"),
        fullName: "Dr. Yusuf Ibrahim",
        pronoun: "male",
        birthYear: 1953,
        passingYear: 2026,
        birthDate: "1953-08-22",
        passingDate: "2026-04-18",
        relationship: "Father",
        tribute:
          "A quiet pediatrician who never turned away a family in need and taught us to serve with gentleness.",
        photoUrl: "/images/memorial-yusuf.jpg",
        photoCropX: 50,
        photoCropY: 38,
        photoZoom: 1,
        causes: [
          { name: "Doctors Without Borders", url: "https://www.doctorswithoutborders.org" },
          { name: "PCRF Medical Aid", url: "https://www.pcrf.net" },
        ],
        status: "published",
        reviewNote: null,
        creatorName: "Omar Ibrahim",
        creatorEmail: "omar@example.com",
        duaCount: 842,
        createdAt: daysAgo(18),
        updatedAt: daysAgo(17),
        publishedAt: daysAgo(17),
      },
      {
        slug: "khadija-siddiqui",
        ...grave("A", "3", "1"),
        fullName: "Khadija Siddiqui",
        pronoun: "female",
        birthYear: 1964,
        passingYear: 2026,
        birthDate: "1964-10-05",
        passingDate: "2026-09-11",
        relationship: "Mother",
        tribute:
          "She taught three generations of children to read the Quran with patience, warmth, and laughter.",
        photoUrl: "/images/memorial-khadija.jpg",
        photoCropX: 50,
        photoCropY: 40,
        photoZoom: 1,
        causes: [
          { name: "The Citizens Foundation Schools", url: "https://www.tcf.org.pk" },
          { name: "Charity: Water", url: "https://www.charitywater.org" },
        ],
        status: "published",
        reviewNote: null,
        creatorName: "Zainab Siddiqui",
        creatorEmail: "zainab@example.com",
        duaCount: 519,
        createdAt: daysAgo(10),
        updatedAt: daysAgo(9),
        publishedAt: daysAgo(9),
      },
      {
        slug: "tariq-haddad",
        ...grave("B", "1", "2"),
        fullName: "Tariq Haddad",
        pronoun: "male",
        birthYear: 1979,
        passingYear: 2026,
        birthDate: "1979-06-12",
        passingDate: "2026-11-28",
        relationship: "Brother",
        tribute:
          "Always the first to help a neighbor move, mentor a young engineer, or share a quiet meal.",
        photoUrl: "/images/memorial-tariq.jpg",
        photoCropX: 50,
        photoCropY: 40,
        photoZoom: 1,
        causes: [
          { name: "Mercy Without Limits", url: "https://mwlimits.org" },
          { name: "Khan Academy Free Learning", url: "https://www.khanacademy.org" },
        ],
        status: "published",
        reviewNote: null,
        creatorName: "Nadia Haddad",
        creatorEmail: "nadia@example.com",
        duaCount: 0,
        createdAt: daysAgo(1),
        updatedAt: daysAgo(1),
        publishedAt: daysAgo(1),
      },
    ])
    .returning();

  // Seed a few recent dua logs for the weekly summary counts
  const publishedIds = inserted
    .filter((m) => m.status === "published")
    .map((m) => m.id);

  const sampleLogs: {
    memorialId: number;
    deviceId: string;
    duaDate: string;
    createdAt: Date;
  }[] = [];

  publishedIds.forEach((memorialId, idx) => {
    const count = idx === 0 ? 12 : idx === 1 ? 8 : 5;
    for (let i = 0; i < count; i++) {
      const d = daysAgo(i % 5);
      sampleLogs.push({
        memorialId,
        deviceId: `seed-visitor-${idx}-${i}`,
        duaDate: d.toISOString().slice(0, 10),
        createdAt: d,
      });
    }
  });

  if (sampleLogs.length > 0) {
    await db.insert(duaLogsTable).values(sampleLogs).onConflictDoNothing();
  }

  logger.info({ seeded: inserted.length }, "Seeded initial Quboor memorials");
}
