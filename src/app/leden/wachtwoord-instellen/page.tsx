import React from "react";
import Link from "next/link";
import { findValidToken, INVALID_TOKEN_MESSAGE } from "@/lib/password-tokens";
import { accountStatus } from "@/lib/account-status";
import SetPasswordForm from "@/components/SetPasswordForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Wachtwoord instellen",
  robots: { index: false },
};

export default async function WachtwoordInstellen({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";

  let record: Awaited<ReturnType<typeof findValidToken>> = null;
  try {
    record = token ? await findValidToken(token) : null;
  } catch (error) {
    console.error("Token lookup failed:", error);
  }
  const status = record ? accountStatus(record.user.passwordHash) : null;
  const valid = record !== null && (status === "ACTIVE" || status === "INVITED") ? record : null;

  return (
    <div className="py-16 md:py-24 bg-gray-50 flex-grow flex items-center justify-center px-4">
      <div className="bg-white p-8 sm:p-10 rounded-3xl border border-gray-100 shadow-xl max-w-md w-full relative overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-uvon-purple via-uvon-accent to-uvon-lavender" />
        <div className="text-center mb-8">
          <h1 className="font-display text-2xl font-bold tracking-tight text-uvon-purple">
            {record?.purpose === "WELCOME" ? "Welkom bij UVON!" : "Wachtwoord instellen"}
          </h1>
          {valid && (
            <p className="text-sm text-gray-500 mt-2">
              Kies een wachtwoord voor {valid.user.email}. Daarna kun je inloggen.
            </p>
          )}
        </div>

        {valid ? (
          <SetPasswordForm token={token} email={valid.user.email} />
        ) : (
          <div className="space-y-6 text-center">
            <p className="p-4 bg-amber-50 text-amber-800 border border-amber-100 rounded-xl text-sm">{INVALID_TOKEN_MESSAGE}</p>
            <Link
              href="/leden/wachtwoord-vergeten"
              className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-white bg-uvon-purple hover:bg-uvon-accent rounded-xl shadow transition-colors"
            >
              Nieuwe link aanvragen
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
