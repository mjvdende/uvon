import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import { AWAITING_PASSWORD_HASH, MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT_MESSAGE } from "@/lib/account-status";
import { adminUserSelect, compareAdminUsers, requireAdmin, toAdminUser } from "@/lib/admin-auth";
import { appBaseUrl } from "@/lib/mail";
import { sendWelcomeMail } from "@/lib/member-mails";
import { createPasswordToken, passwordSetupPath } from "@/lib/password-tokens";

// Helper to verify admin session (also checks the current role in the database)
async function verifyAdmin() {
  return (await requireAdmin()) !== null;
}

/** Board/committee function (FEATURES.md rule 4.3.8): trimmed, max 80 characters, empty = none. */
function cleanBoardFunction(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, 80);
  return trimmed === "" ? null : trimmed;
}

// GET: Fetch all users
export async function GET() {
  if (!(await verifyAdmin())) {
    return NextResponse.json({ error: "Niet geautoriseerd." }, { status: 401 });
  }

  try {
    const users = await prisma.user.findMany({
      select: adminUserSelect,
      orderBy: { name: "asc" },
    });
    return NextResponse.json(users.map(toAdminUser).sort(compareAdminUsers));
  } catch (error) {
    console.error("Admin GET members error:", error);
    return NextResponse.json({ error: "Interne serverfout." }, { status: 500 });
  }
}

// POST: Create/Add a new member directly (solves the cumbersome WordPress process)
export async function POST(request: Request) {
  if (!(await verifyAdmin())) {
    return NextResponse.json({ error: "Niet geautoriseerd." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name, email, password, companyName, businessSector, website, linkedin, role, boardFunction } = body;

    if (!name || !email) {
      return NextResponse.json({ error: "Naam en e-mailadres zijn verplichte velden." }, { status: 400 });
    }

    // Without a password the member gets a welcome mail to set one (FEATURES.md rule 4.3.4).
    const hasPassword = typeof password === "string" && password.trim() !== "";
    if (hasPassword && password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json({ error: PASSWORD_TOO_SHORT_MESSAGE }, { status: 400 });
    }

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json({ error: "Er bestaat al een account met dit e-mailadres." }, { status: 400 });
    }

    const passwordHash = hasPassword ? await bcrypt.hash(password, 10) : AWAITING_PASSWORD_HASH;

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        companyName: companyName || null,
        businessSector: businessSector || null,
        website: website || null,
        linkedin: linkedin || null,
        boardFunction: cleanBoardFunction(boardFunction),
        role: role || "MEMBER",
      },
      select: adminUserSelect,
    });

    console.log(`[Admin Created Member] ${newUser.name} (${newUser.email})`);

    if (hasPassword) {
      return NextResponse.json({ success: true, user: toAdminUser(newUser) });
    }

    const token = await createPasswordToken(newUser.id, "WELCOME");
    let mailSent = false;
    try {
      mailSent = await sendWelcomeMail(newUser, token);
    } catch (error) {
      console.error("Welcome mail failed:", error);
    }
    return NextResponse.json({
      success: true,
      user: toAdminUser(newUser),
      mailSent,
      setupUrl: mailSent ? undefined : `${appBaseUrl()}${passwordSetupPath(token)}`,
    });
  } catch (error) {
    console.error("Admin POST member error:", error);
    return NextResponse.json({ error: "Interne serverfout." }, { status: 500 });
  }
}

// PUT: Update user (including approving pending members)
export async function PUT(request: Request) {
  if (!(await verifyAdmin())) {
    return NextResponse.json({ error: "Niet geautoriseerd." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { id, name, email, password, companyName, businessSector, website, linkedin, role, boardFunction } = body;

    if (!id || !name || !email) {
      return NextResponse.json({ error: "ID, naam en e-mailadres zijn verplichte velden." }, { status: 400 });
    }

    const updateData: Prisma.UserUpdateInput = {
      name,
      email,
      companyName: companyName || null,
      businessSector: businessSector || null,
      // The admin form does not send website/linkedin: only change them when they are provided,
      // otherwise editing a member in the dashboard would wipe the member's own links.
      website: website === undefined ? undefined : website || null,
      linkedin: linkedin === undefined ? undefined : linkedin || null,
      boardFunction: boardFunction === undefined ? undefined : cleanBoardFunction(boardFunction),
      role: role || "MEMBER",
    };

    // If new password is provided, hash and update it
    if (password && password.trim() !== "") {
      if (password.length < MIN_PASSWORD_LENGTH) {
        return NextResponse.json({ error: PASSWORD_TOO_SHORT_MESSAGE }, { status: 400 });
      }
      updateData.passwordHash = await bcrypt.hash(password, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      select: adminUserSelect,
    });

    // A password set by the board makes any open "set your password" links useless.
    if (updateData.passwordHash) {
      await prisma.passwordToken.deleteMany({ where: { userId: id, usedAt: null } });
    }

    console.log(`[Admin Updated Member] ${updatedUser.name} (${updatedUser.email})`);
    return NextResponse.json({ success: true, user: toAdminUser(updatedUser) });
  } catch (error) {
    console.error("Admin PUT member error:", error);
    return NextResponse.json({ error: "Interne serverfout." }, { status: 500 });
  }
}

// DELETE: Delete a user
export async function DELETE(request: Request) {
  if (!(await verifyAdmin())) {
    return NextResponse.json({ error: "Niet geautoriseerd." }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const id = url.searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Gebruikers ID ontbreekt." }, { status: 400 });
    }

    await prisma.user.delete({
      where: { id },
    });

    console.log(`[Admin Deleted Member] ID: ${id}`);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin DELETE member error:", error);
    return NextResponse.json({ error: "Interne serverfout." }, { status: 500 });
  }
}
