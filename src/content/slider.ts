/**
 * Homepage hero slider photos (FEATURES.md §7.2, Phase 1).
 * Files live in /public/images/slider. Taken from the old WordPress site
 * (full-size uploads); replace with the client's originals as they arrive.
 * `focal` is a CSS object-position, used when the photo is cropped.
 */
export interface SlideImage {
  src: string;
  alt: string;
  focal?: string;
}

export const sliderImages: SlideImage[] = [
  { src: "/images/slider/01-zomer-paarden.jpg", alt: "Groepsfoto van UVON-leden buiten op een zomerse bijeenkomst" },
  { src: "/images/slider/02-roost.jpg", alt: "UVON-leden met bloemen tijdens een bijeenkomst bij Roost", focal: "50% 40%" },
  { src: "/images/slider/03-groepsfoto-de-wereld.jpg", alt: "Groepsfoto van UVON-leden in een restaurant", focal: "50% 35%" },
  { src: "/images/slider/04-nieuwjaarsborrel.jpg", alt: "Leden proosten aan tafel op het nieuwe jaar" },
  { src: "/images/slider/05-schilderworkshop.jpg", alt: "Leden bij hun gezamenlijke schilderij na een workshop" },
  { src: "/images/slider/06-zomeruitje-paraplus.jpg", alt: "Leden met roze paraplu's tijdens het zomeruitje" },
  { src: "/images/slider/07-kerstdiner.jpg", alt: "Feestelijk gedekte tafel tijdens het kerstdiner" },
  { src: "/images/slider/08-netwerkavond-groep.jpg", alt: "Groepsfoto van leden tijdens een netwerkavond" },
  { src: "/images/slider/09-proosten.jpg", alt: "Drie leden proosten tijdens een netwerkbijeenkomst", focal: "50% 30%" },
  { src: "/images/slider/10-bedrijfsbezoek.jpg", alt: "Leden tijdens een bedrijfsbezoek" },
  { src: "/images/slider/11-lunch.jpg", alt: "Leden in gesprek tijdens een lunchbijeenkomst" },
  { src: "/images/slider/12-tafelgesprek.jpg", alt: "Leden in gesprek rond een tafel" },
  { src: "/images/slider/13-boekhandel.jpg", alt: "Leden tijdens een bezoek aan een boekhandel" },
  { src: "/images/slider/14-kerkzaal.jpg", alt: "Leden tijdens een rondleiding in een kerkzaal" },
  { src: "/images/slider/15-schilderij.jpg", alt: "Detail van het kleurrijke schilderij dat leden samen maakten" },
];
