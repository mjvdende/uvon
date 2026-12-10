import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { accountStatus, AWAITING_PASSWORD_HASH } from "@/lib/account-status";
import { adminUserSelect, requireAdmin, toAdminUser } from "@/lib/admin-auth";
import { appBaseUrl } from "@/lib/mail";
import { sendRejectionMail, sendWelcomeMail } from "@/lib/member-mails";
import { createPasswordToken, passwordSetupPath } from "@/lib/password-tokens";

type ReviewAction = "approve" | "resend" | "reject";

/**
 * POST: approve or reject a membership application, or resend the welcome mail (FEATURES.md §2.4, rule 4.3.4).
 * Body: { id, action: "approve" | "resend" | "reject" }
 */
export async function POST(request: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Niet geautoriseerd." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const action = body?.action as ReviewAction;

    if (!id || !["approve", "resend", "reject"].includes(action)) {
      return NextResponse.json({ error: "Ongeldig verzoek." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id }, select: adminUserSelect });
    if (!user) {
      return NextResponse.json({ error: "Lid niet gevonden." }, { status: 404 });
    }
    const status = accountStatus(user.passwordHash);

    if (action === "reject") {
      if (status !== "PENDING") {
        return NextResponse.json({ error: "Alleen openstaande aanvragen kunnen worden afgewezen." }, { status: 400 });
      }
      await prisma.user.delete({ where: { id } });
      let mailSent = false;
      try {
        mailSent = await sendRejectionMail(user);
      } catch (error) {
        console.error("Rejection mail failed:", error);
      }
      console.log(`[Admin Rejected Application] ${user.name} (${user.email})`);
      return NextResponse.json({ success: true, mailSent });
    }

    if (action === "approve" && status !== "PENDING") {
      return NextResponse.json({ error: "Deze aanvraag is al behandeld." }, { status: 400 });
    }
    if (action === "resend" && status !== "INVITED") {
      return NextResponse.json(
        { error: "Een welkomstmail kan alleen opnieuw worden verstuurd aan leden die nog geen wachtwoord hebben." },
        { status: 400 }
      );
    }

    const updated =
      action === "approve"
        ? await prisma.user.update({
            where: { id },
            data: { passwordHash: AWAITING_PASSWORD_HASH },
            select: adminUserSelect,
          })
        : user;

    const token = await createPasswordToken(id, "WELCOME");
    let mailSent = false;
    try {
      mailSent = await sendWelcomeMail(updated, token);
    } catch (error) {
      console.error("Welcome mail failed:", error);
    }

    console.log(`[Admin ${action === "approve" ? "Approved" : "Re-invited"} Member] ${updated.name} (${updated.email})`);
    return NextResponse.json({
      success: true,
      user: toAdminUser(updated),
      mailSent,
      // Only when the mail could not be sent, so the board can pass the link on by hand.
      setupUrl: mailSent ? undefined : `${appBaseUrl()}${passwordSetupPath(token)}`,
    });
  } catch (error) {
    console.error("Admin review member error:", error);
    return NextResponse.json({ error: "Interne serverfout." }, { status: 500 });
  }
}
