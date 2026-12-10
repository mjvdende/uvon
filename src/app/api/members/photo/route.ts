import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { del, put } from "@vercel/blob";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import prisma from "@/lib/db";
import { isBlobUrl } from "@/lib/images";
import { ALLOWED_PHOTO_TYPES, detectImageType, MAX_PHOTO_BYTES } from "@/lib/photo-upload";
import { checkRateLimit, RATE_LIMITED_MESSAGE, RATE_LIMITS } from "@/lib/rate-limit";

const NOT_CONFIGURED_MESSAGE = "Foto-upload is nog niet ingesteld op de server. Probeer het later opnieuw.";

async function currentUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, photoUrl: true } });
}

/** Removes an old uploaded photo from Vercel Blob. Never fails the request. */
async function deleteOldPhoto(url: string | null) {
  if (!isBlobUrl(url)) return;
  try {
    await del(url!);
  } catch (error) {
    console.error("Could not delete old profile photo:", error);
  }
}

/** POST: upload a profile photo (multipart field "file") for the logged-in member (FEATURES.md rule 4.3.7). */
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Niet geautoriseerd. Log in om je foto te wijzigen." }, { status: 401 });
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: NOT_CONFIGURED_MESSAGE }, { status: 503 });
  }
  if (!(await checkRateLimit(RATE_LIMITS.photoUpload, user.id))) {
    return NextResponse.json({ error: RATE_LIMITED_MESSAGE }, { status: 429 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof Blob) || file.size === 0) {
      return NextResponse.json({ error: "Kies een foto om te uploaden." }, { status: 400 });
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return NextResponse.json({ error: "De foto is te groot (maximaal 4 MB)." }, { status: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectImageType(bytes);
    if (!type) {
      return NextResponse.json({ error: "Alleen JPG-, PNG- of WebP-foto's zijn toegestaan." }, { status: 400 });
    }

    const blob = await put(`profielfotos/${user.id}.${ALLOWED_PHOTO_TYPES[type]}`, Buffer.from(bytes), {
      access: "public",
      contentType: type,
      addRandomSuffix: true,
    });

    await prisma.user.update({ where: { id: user.id }, data: { photoUrl: blob.url } });
    await deleteOldPhoto(user.photoUrl);

    return NextResponse.json({ success: true, photoUrl: blob.url });
  } catch (error) {
    console.error("Profile photo upload error:", error);
    return NextResponse.json({ error: "Het uploaden van de foto is mislukt." }, { status: 500 });
  }
}

/** DELETE: remove the logged-in member's profile photo. */
export async function DELETE() {
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Niet geautoriseerd." }, { status: 401 });
  }
  try {
    await prisma.user.update({ where: { id: user.id }, data: { photoUrl: null } });
    await deleteOldPhoto(user.photoUrl);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Profile photo delete error:", error);
    return NextResponse.json({ error: "Het verwijderen van de foto is mislukt." }, { status: 500 });
  }
}
