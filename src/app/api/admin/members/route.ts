import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcrypt";
import { MIN_PASSWORD_LENGTH, PASSWORD_TOO_SHORT_MESSAGE } from "@/lib/account-status";
import { adminUserSelect, requireAdmin, toAdminUser } from "@/lib/admin-auth";

// Helper to verify admin session (also checks the current role in the database)
async function verifyAdmin() {
  return (await requireAdmin()) !== null;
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
    return NextResponse.json(users.map(toAdminUser));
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
    const { name, email, password, companyName, businessSector, website, linkedin, role } = body;

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Naam, e-mailadres en wachtwoord zijn verplichte velden." }, { status: 400 });
    }

    if (String(password).length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json({ error: PASSWORD_TOO_SHORT_MESSAGE }, { status: 400 });
    }

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json({ error: "Er bestaat al een account met dit e-mailadres." }, { status: 400 });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        companyName: companyName || null,
        businessSector: businessSector || null,
        website: website || null,
        linkedin: linkedin || null,
        role: role || "MEMBER",
      },
      select: adminUserSelect,
    });

    console.log(`[Admin Created Member] ${newUser.name} (${newUser.email})`);
    return NextResponse.json({ success: true, user: toAdminUser(newUser) });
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
    const { id, name, email, password, companyName, businessSector, website, linkedin, role } = body;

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
