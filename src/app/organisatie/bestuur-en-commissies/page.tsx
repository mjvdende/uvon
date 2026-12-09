import React from "react";
import Image from "next/image";

export const metadata = {
  title: "Bestuur & Commissies",
  description: "Maak kennis met het bestuur en de commissies van UVON Noord-Brabant.",
};

interface Person {
  name: string;
  role?: string;
  image: string;
}

export default function BestuurEnCommissies() {
  // Bron: huidige site uvonnoordbrabant.nl (december 2026). Laat het bestuur dit bevestigen.
  const boardMembers: Person[] = [
    { name: "Petie Bezemer", role: "Voorzitter", image: "/images/bestuur/petie-bezemer.jpg" },
    { name: "Janita Hurkmans", role: "Penningmeester", image: "/images/bestuur/janita-hurkmans.jpg" },
    { name: "Emmie van de Venn", role: "Secretaris", image: "/images/bestuur/emmie-van-de-venn.jpg" },
    {
      name: "Pieternel van Lawick van Pabst",
      role: "Algemeen bestuurslid",
      image: "/images/bestuur/pieternel-van-lawick-van-pabst.jpg",
    },
  ];

  const committeeMembers: Person[] = [
    { name: "Marjon van Antwerpen", image: "/images/bestuur/marjon-van-antwerpen.jpg" },
    { name: "Thea Thijssen", image: "/images/bestuur/thea-thijssen.jpg" },
    { name: "Anouk van de Laar", image: "/images/bestuur/anouk-van-de-laar.jpg" },
    { name: "Christel van der Heijden", image: "/images/bestuur/christel-van-der-heijden.jpg" },
    { name: "Monique Brouwers", image: "/images/bestuur/monique-brouwers.jpg" },
  ];

  return (
    <div className="py-16 md:py-24 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Page Header */}
        <div className="text-center max-w-3xl mx-auto mb-20">
          <span className="text-xs uppercase tracking-wider text-uvon-accent font-bold">Organisatie</span>
          <h1 className="font-display text-4xl md:text-5xl font-extrabold text-uvon-purple mt-2 tracking-tight">
            Bestuur & Commissies
          </h1>
          <div className="h-1.5 w-20 bg-uvon-accent rounded-full mx-auto mt-4" />
          <p className="mt-6 text-lg text-gray-600 leading-relaxed">
            De UVON Noord-Brabant wordt bestuurd door een enthousiast team van vrouwelijke ondernemers die zich naast hun eigen bedrijf inzetten voor het netwerk. Maak hieronder kennis met ons bestuur en de actieve commissies.
          </p>
        </div>

        {/* Board Members Section */}
        <div className="mb-24">
          <h2 className="font-display text-2xl md:text-3xl font-bold text-uvon-purple mb-4 text-center md:text-left">
            Het Bestuur
          </h2>
          <p className="text-gray-600 leading-relaxed max-w-3xl mb-10 text-center md:text-left">
            Het bestuur bewaakt de doelstelling van de vereniging, het goede klimaat binnen de vereniging en de algehele
            voortgang van de activiteiten, netwerkbijeenkomsten, groei en bloei van de UVON Noord-Brabant.
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
            {boardMembers.map((member) => (
              <div
                key={member.name}
                className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 flex flex-col items-center text-center hover:shadow-md transition-shadow duration-300"
              >
                <div className="relative h-32 w-32 md:h-40 md:w-40 rounded-full overflow-hidden ring-4 ring-uvon-lavender">
                  <Image src={member.image} alt={member.name} fill sizes="160px" className="object-cover" />
                </div>
                <h3 className="font-display text-lg md:text-xl font-bold text-uvon-purple mt-5">{member.name}</h3>
                <span className="mt-2 rounded-full px-3 py-1 text-xs font-semibold bg-uvon-light text-uvon-purple">
                  {member.role}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Committees Section */}
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-bold text-uvon-purple mb-4 text-center md:text-left">
            Programma- en PR-commissie
          </h2>
          <p className="text-gray-600 leading-relaxed max-w-3xl mb-10 text-center md:text-left">
            Binnen onze vereniging zijn twee commissies actief die belast zijn met een deeltaak: de Programmacommissie,
            die de bijeenkomsten organiseert, en de PR- en socialmediacommissie.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-6">
            {committeeMembers.map((member) => (
              <div
                key={member.name}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col items-center text-center"
              >
                <div className="relative h-24 w-24 rounded-full overflow-hidden ring-4 ring-uvon-light">
                  <Image src={member.image} alt={member.name} fill sizes="96px" className="object-cover" />
                </div>
                <h3 className="font-display text-base font-bold text-uvon-purple mt-4">{member.name}</h3>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
