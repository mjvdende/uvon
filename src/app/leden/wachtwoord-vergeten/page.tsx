"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Mail } from "lucide-react";

export default function WachtwoordVergeten() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/members/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage(data.message);
      } else {
        setError(data.error || "Er is iets misgegaan. Probeer het later opnieuw.");
      }
    } catch {
      setError("Verbinding verbroken. Probeer het opnieuw.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="py-16 md:py-24 bg-gray-50 flex-grow flex items-center justify-center px-4">
      <div className="bg-white p-8 sm:p-10 rounded-3xl border border-gray-100 shadow-xl max-w-md w-full relative overflow-hidden">
        <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-uvon-purple via-uvon-accent to-uvon-lavender" />
        <div className="text-center mb-8">
          <h1 className="font-display text-2xl font-bold tracking-tight text-uvon-purple">Wachtwoord vergeten</h1>
          <p className="text-sm text-gray-500 mt-2">
            Vul je e-mailadres in. Je ontvangt een link om (opnieuw) een wachtwoord in te stellen.
          </p>
        </div>

        {message ? (
          <div className="p-4 bg-emerald-50 text-emerald-800 border border-emerald-100 rounded-xl flex items-start gap-3 text-sm">
            <CheckCircle2 className="h-5 w-5 shrink-0 mt-0.5 text-emerald-600" />
            <span>{message}</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
                E-mailadres
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                  <Mail className="h-4 w-4" />
                </span>
                <input
                  type="email"
                  id="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="naam@voorbeeld.nl"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-uvon-purple/20 focus:border-uvon-purple transition-all text-sm"
                />
              </div>
            </div>

            {error && (
              <div className="p-4 bg-red-50 text-red-800 border border-red-100 rounded-xl flex items-start gap-3 text-sm">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center px-6 py-3.5 text-sm font-semibold text-white bg-uvon-purple hover:bg-uvon-accent rounded-xl shadow transition-all duration-300 disabled:opacity-50 disabled:pointer-events-none"
            >
              {loading ? "Versturen..." : "Stuur mij een link"}
            </button>
          </form>
        )}

        <div className="mt-8 pt-6 border-t border-gray-100 text-center text-xs text-gray-500">
          <Link href="/leden/login" className="font-semibold text-uvon-accent hover:underline">
            Terug naar inloggen
          </Link>
        </div>
      </div>
    </div>
  );
}
