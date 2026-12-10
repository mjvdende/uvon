import React from "react";
import prisma from "@/lib/db";
import { GUEST_HASH, PENDING_APPROVAL_HASH } from "@/lib/account-status";
import MembersList, { type Member } from "@/components/MembersList";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Ledenoverzicht",
  description: "Maak kennis met de ondernemende vrouwen en professionals aangesloten bij UVON Noord-Brabant.",
};

export default async function LedenOverzicht() {
  let members: Member[] = [];
  try {
    // Fetch active members only: exclude applicants pending approval and guest registrants
    // (guest records hold contact details such as phone numbers and are not members).
    // E-mail addresses are not selected: this page is public and does not show them.
    members = await prisma.user.findMany({
      where: {
        passwordHash: {
          notIn: [PENDING_APPROVAL_HASH, GUEST_HASH],
        },
      },
      select: {
        id: true,
        name: true,
        companyName: true,
        businessSector: true,
        description: true,
        photoUrl: true,
        website: true,
        linkedin: true,
        boardFunction: true,
      },
      orderBy: {
        name: "asc",
      },
    });
  } catch (error) {
    console.error("Failed to fetch members for directory page:", error);
  }

  return (
    <div className="py-16 md:py-24 bg-gray-50 flex-grow">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="text-xs uppercase tracking-wider text-uvon-accent font-bold">Vereniging</span>
          <h1 className="font-display text-4xl md:text-5xl font-extrabold text-uvon-purple mt-2 tracking-tight">
            Ledenoverzicht
          </h1>
          <div className="h-1.5 w-20 bg-uvon-accent rounded-full mx-auto mt-4" />
          <p className="mt-6 text-lg text-gray-600 leading-relaxed">
            Maak kennis met de getalenteerde en ondernemende vrouwen aangesloten bij ons Brabantse netwerk. Zoek op naam of bedrijf of filter op sector.
          </p>
        </div>

        {/* Interactive List Wrapper */}
        <MembersList initialMembers={members} />
      </div>
    </div>
  );
}
