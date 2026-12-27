// Server-only: import from API routes and Inngest functions, never from app screens.
// The Skincare Report's data: the user's own records, read once, with print-sized image URLs. It
// reads only (no model calls, no generation): exporting a simulation never makes it again.
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";

import { db } from "@/db";
import {
  faceModels,
  personalizedFaces,
  products,
  productScans,
  routineCompletions,
  routines,
  simulationFrames,
  simulations,
  skinProfiles,
  users,
} from "@/db/schema";
import type { ReportConcern, ReportData, ReportRoutine, ReportScan, ReportSimulation } from "@/lib/report/types";
import { parseNamedProduct, routinePlan } from "@/lib/routine-schedule";
import { GENERATED_DAYS } from "@/lib/simulation-plan";
import type { ProfileConcern } from "@/lib/skin-profile";
import { reportImageUrl } from "@/lib/server/imagekit";
import { faceKey } from "@/lib/server/personalized-faces";

// Print sizes (physical pixels): small enough to keep a long history light, sharp on paper.
const PRODUCT_PX = 256;
const FACE_PX = 384;

/** Drops the plan-only note (`visual`, never shown to the user). */
const concernsOf = (concerns: ProfileConcern[]): ReportConcern[] =>
  concerns.map(({ concern, severity, score, areas }) => ({ concern, severity, score, areas }));

/** The key a routine saved by name (no catalog product) has, for a scan read with that brand and name. */
const namedKey = (brand: string | null, name: string | null) => (name ? (parseNamedProduct({ name, brand })?.key ?? null) : null);

export async function reportData(userId: string): Promise<ReportData | null> {
  const [[user], profiles, scans, routineRows, completions, sims] = await Promise.all([
    db
      .select({
        firstName: users.firstName,
        createdAt: users.createdAt,
        faceGender: faceModels.gender,
        facePath: faceModels.baseImagePath,
      })
      .from(users)
      .leftJoin(faceModels, eq(faceModels.id, users.faceModelId))
      .where(eq(users.id, userId)),
    db
      .select({
        id: skinProfiles.id,
        description: skinProfiles.rawDescription,
        concerns: skinProfiles.concerns,
        createdAt: skinProfiles.createdAt,
        confirmedAt: skinProfiles.confirmedAt,
      })
      .from(skinProfiles)
      .where(eq(skinProfiles.userId, userId))
      .orderBy(desc(skinProfiles.createdAt)),
    db
      .select()
      .from(productScans)
      .where(and(eq(productScans.userId, userId), inArray(productScans.status, ["identified", "partial"])))
      .orderBy(desc(productScans.createdAt)),
    db
      .select({ routine: routines, productDirections: products.usageDirections })
      .from(routines)
      .leftJoin(products, eq(products.id, routines.productId))
      .where(eq(routines.userId, userId))
      .orderBy(asc(routines.createdAt)),
    db
      .select({ routineId: routineCompletions.routineId, date: routineCompletions.date })
      .from(routineCompletions)
      .where(eq(routineCompletions.userId, userId)),
    db
      .select()
      .from(simulations)
      .where(and(eq(simulations.userId, userId), isNotNull(simulations.savedAt)))
      .orderBy(desc(simulations.savedAt)),
  ]);
  if (!user) return null;

  const frames = sims.length
    ? await db.select().from(simulationFrames).where(inArray(simulationFrames.simulationId, sims.map((s) => s.id)))
    : [];
  const faceGenders = new Map<string, "female" | "male">();
  const faceIds = [...new Set(sims.map((s) => s.faceModelId))];
  if (faceIds.length) {
    for (const face of await db.select({ id: faceModels.id, gender: faceModels.gender }).from(faceModels).where(inArray(faceModels.id, faceIds))) {
      faceGenders.set(face.id, face.gender);
    }
  }

  // The current profile: the latest confirmed one, else the latest one (still being set up).
  const current = profiles.filter((p) => p.confirmedAt).sort((a, b) => +b.confirmedAt! - +a.confirmedAt!)[0] ?? profiles[0] ?? null;

  // The user's own face on the current profile, only when it already exists (never made here).
  let personalizedPath: string | null = null;
  if (user.facePath && current) {
    const [ready] = await db
      .select({ imagePath: personalizedFaces.imagePath })
      .from(personalizedFaces)
      .where(
        and(
          eq(personalizedFaces.userId, userId),
          eq(personalizedFaces.key, faceKey(user.facePath, current.concerns)),
          eq(personalizedFaces.status, "ready"),
        ),
      );
    personalizedPath = ready?.imagePath ?? null;
  }

  // Which routine each scanned product is in: same catalog product, the routine's own simulation,
  // or the same brand and name for products saved by name.
  const scanById = new Map(scans.map((s) => [s.id, s]));
  const routineOf = new Map<string, string>();
  for (const { routine } of routineRows) {
    for (const scan of scans) {
      const matches =
        (routine.productId !== null && routine.productId === scan.productId) ||
        (routine.catalogProductId !== null && routine.catalogProductId === scan.catalogProductId) ||
        routine.productKey === namedKey(scan.extraction.brand, scan.extraction.name);
      if (matches && !routineOf.has(scan.id)) routineOf.set(scan.id, routine.id);
    }
    const fromSimulation = sims.find((s) => s.id === routine.simulationId);
    if (fromSimulation && scanById.has(fromSimulation.productScanId) && !routineOf.has(fromSimulation.productScanId)) {
      routineOf.set(fromSimulation.productScanId, routine.id);
    }
  }

  // A routine's photo: its catalog image, else the user's latest photo of the product.
  const routinePhoto = (routineId: string, catalogPath: string | null) => {
    if (catalogPath) return reportImageUrl(catalogPath, PRODUCT_PX, true);
    const scan = scans.find((s) => routineOf.get(s.id) === routineId);
    return scan?.frontImagePath ? reportImageUrl(scan.frontImagePath, PRODUCT_PX) : null;
  };

  const reportScans: ReportScan[] = scans.map((scan) => ({
    id: scan.id,
    createdAt: scan.createdAt.toISOString(),
    productId: scan.productId,
    name: scan.extraction.name,
    brand: scan.extraction.brand,
    category: scan.extraction.category,
    size: scan.extraction.size,
    ingredients: scan.extraction.ingredients,
    actives: scan.extraction.actives,
    claims: scan.extraction.claims,
    verified: scan.verified,
    source: scan.extraction.source,
    image: scan.frontImagePath ? reportImageUrl(scan.frontImagePath, PRODUCT_PX) : null,
    routineId: routineOf.get(scan.id) ?? null,
  }));

  const reportRoutines: ReportRoutine[] = routineRows.map(({ routine, productDirections }) => ({
    id: routine.id,
    productName: routine.productName,
    productBrand: routine.productBrand,
    productCategory: routine.productCategory,
    image: routinePhoto(routine.id, routine.productImagePath),
    morning: routine.morning,
    evening: routine.evening,
    frequency: routine.frequency,
    weekdays: routine.weekdays,
    label: routinePlan(routine.usagePlan, productDirections, routine.productCategory),
    morningReminder: routine.morningReminder,
    eveningReminder: routine.eveningReminder,
    status: routine.status,
    startsOn: routine.startsOn,
    pausedOn: routine.pausedOn,
    createdAt: routine.createdAt.toISOString(),
    updatedAt: routine.updatedAt.toISOString(),
  }));

  const profileById = new Map(profiles.map((p) => [p.id, p]));
  const reportSimulations: ReportSimulation[] = sims.map((sim) => {
    // Private files are signed; the face model's own photo is public.
    const image = (path: string) => reportImageUrl(path, FACE_PX, path === sim.referenceImagePath);
    const own = frames.filter((f) => f.simulationId === sim.id);
    const scan = scanById.get(sim.productScanId);
    // What the simulation was made with; older ones (before snapshots) read the scan.
    const product = sim.productSnapshot ?? {
      name: scan?.extraction.name ?? null,
      brand: scan?.extraction.brand ?? null,
      category: scan?.extraction.category ?? null,
      verified: scan?.verified ?? false,
      imagePath: scan?.frontImagePath ?? null,
    };
    return {
      id: sim.id,
      createdAt: sim.createdAt.toISOString(),
      savedAt: sim.savedAt!.toISOString(),
      scanId: scan?.id ?? null,
      product: {
        name: product.name,
        brand: product.brand,
        category: product.category,
        verified: product.verified,
        image: product.imagePath ? reportImageUrl(product.imagePath, PRODUCT_PX) : null,
      },
      faceGender: faceGenders.get(sim.faceModelId) ?? "female",
      // The profile row is frozen once a simulation uses it, so this is the snapshot it was made with.
      profile: concernsOf(profileById.get(sim.skinProfileId)?.concerns ?? []),
      relevanceScore: sim.relevance?.score ?? null,
      conservative: sim.plan?.conservative ?? false,
      frames: [
        { day: 0 as const, status: "completed" as const, image: image(sim.dayZeroImagePath ?? sim.referenceImagePath) },
        ...GENERATED_DAYS.map((day) => {
          const frame = own.find((f) => f.day === day);
          if (frame?.status === "completed" && frame.imagePath) return { day, status: "completed" as const, image: image(frame.imagePath) };
          return { day, status: frame?.status === "locked" ? ("locked" as const) : ("missing" as const), image: null };
        }),
      ],
      summaries: sim.summaries,
      locale: sim.locale,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    account: { firstName: user.firstName, createdAt: user.createdAt.toISOString() },
    face:
      user.faceGender && user.facePath
        ? {
            gender: user.faceGender,
            image: personalizedPath ? reportImageUrl(personalizedPath, FACE_PX) : reportImageUrl(user.facePath, FACE_PX, true),
            personalized: personalizedPath !== null,
          }
        : null,
    profile: current
      ? {
          id: current.id,
          description: current.description,
          concerns: concernsOf(current.concerns),
          createdAt: current.createdAt.toISOString(),
          confirmedAt: current.confirmedAt?.toISOString() ?? null,
        }
      : null,
    profileConfirmations: profiles.flatMap((p) => (p.confirmedAt ? [p.confirmedAt.toISOString()] : [])),
    scans: reportScans,
    routines: reportRoutines,
    completions,
    simulations: reportSimulations,
  };
}
