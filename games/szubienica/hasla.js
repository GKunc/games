// Własna lista haseł do Szubienicy, podzielona na kategorie.
// Powiedzenia to tradycyjne polskie przysłowia (domena publiczna).

const list = (text) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export const CATEGORIES = [
  {
    id: "zwierzeta",
    name: "Zwierzęta",
    phrases: list(`
      HIPOPOTAM
      KRÓLIK
      PAPUGA
      NOSOROŻEC
      WIEWIÓRKA
      ŻÓŁW
      KANGUR
      PINGWIN
      JEŻOZWIERZ
      KROKODYL
      NIEDŹWIEDŹ POLARNY
      ŚWINKA MORSKA
      BIEDRONKA
      KONIK POLNY
      DELFIN
      WIELORYB
      FLAMING
      PANTERA
      LENIWIEC
      KOLIBER
      OŚMIORNICA
      ŻYRAFA
      MRÓWKOJAD
      PELIKAN
      SALAMANDRA
    `),
  },
  {
    id: "jedzenie",
    name: "Jedzenie",
    phrases: list(`
      PIEROGI RUSKIE
      BIGOS
      ROSÓŁ
      GOŁĄBKI
      NALEŚNIKI
      SZARLOTKA
      PĄCZEK
      ŻUREK
      KOTLET SCHABOWY
      MIZERIA
      KISIEL
      SERNIK
      PLACKI ZIEMNIACZANE
      BARSZCZ CZERWONY
      OSCYPEK
      KOPYTKA
      ŚLEDŹ
      CHRZAN
      KAPUŚNIAK
      MAKOWIEC
      KRÓWKI
      OBWARZANEK
      KANAPKA
      SPAGHETTI
      ARBUZ
    `),
  },
  {
    id: "miejsca",
    name: "Miejsca",
    phrases: list(`
      BIBLIOTEKA
      LOTNISKO
      PLAŻA
      PIEKARNIA
      SZPITAL
      MUZEUM
      DWORZEC KOLEJOWY
      KRAKÓW
      GDAŃSK
      TATRY
      MAZURY
      MORZE BAŁTYCKIE
      WARSZAWA
      WROCŁAW
      PUSTYNIA
      WIEŻA EIFFLA
      KOSMOS
      LATARNIA MORSKA
      BOISKO
      APTEKA
      KINO
      STADION
      PLANETARIUM
      SKANSEN
      PLAC ZABAW
    `),
  },
  {
    id: "przedmioty",
    name: "Przedmioty",
    phrases: list(`
      PARASOL
      ODKURZACZ
      LODÓWKA
      ŚRUBOKRĘT
      TELEWIZOR
      HULAJNOGA
      SZCZOTECZKA DO ZĘBÓW
      KALKULATOR
      PLECAK
      DŁUGOPIS
      NOŻYCZKI
      LATARKA
      BUDZIK
      PATELNIA
      OKULARY PRZECIWSŁONECZNE
      ZEGAREK
      KLAWIATURA
      PODUSZKA
      WAZON
      ŻELAZKO
      ROWER
      MIKROFALÓWKA
      SŁUCHAWKI
      MŁOTEK
      ŚWIECZKA
    `),
  },
  {
    id: "zawody",
    name: "Zawody",
    phrases: list(`
      STRAŻAK
      LISTONOSZ
      ASTRONAUTA
      KUCHARZ
      PROGRAMISTA
      WETERYNARZ
      FRYZJER
      PILOT
      NAUCZYCIELKA
      DENTYSTA
      ARCHITEKT
      OGRODNIK
      MECHANIK
      PIEKARZ
      AKTORKA
      DZIENNIKARZ
      POLICJANT
      RATOWNIK
      KIEROWCA
      BIBLIOTEKARKA
      ELEKTRYK
      MALARZ
      ZEGARMISTRZ
      KOMINIARZ
      TŁUMACZ
    `),
  },
  {
    id: "powiedzenia",
    name: "Powiedzenia",
    phrases: list(`
      GDZIE KUCHAREK SZEŚĆ, TAM NIE MA CO JEŚĆ
      NIE MÓW HOP, PÓKI NIE PRZESKOCZYSZ
      KTO RANO WSTAJE, TEMU PAN BÓG DAJE
      LEPSZY WRÓBEL W GARŚCI NIŻ GOŁĄB NA DACHU
      BEZ PRACY NIE MA KOŁACZY
      NIE WSZYSTKO ZŁOTO, CO SIĘ ŚWIECI
      GDY KOTA NIE MA, MYSZY HARCUJĄ
      FORTUNA KOŁEM SIĘ TOCZY
      APETYT ROŚNIE W MIARĘ JEDZENIA
      CO NAGLE, TO PO DIABLE
      DAROWANEMU KONIOWI NIE ZAGLĄDA SIĘ W ZĘBY
      KROPLA DRĄŻY SKAŁĘ
      NIE MA DYMU BEZ OGNIA
      JAKI PAN, TAKI KRAM
      PRAKTYKA CZYNI MISTRZA
      ŻADNA PRACA NIE HAŃBI
      CZAS TO PIENIĄDZ
      PIERWSZE KOTY ZA PŁOTY
      NIEDALEKO PADA JABŁKO OD JABŁONI
      MĄDRY POLAK PO SZKODZIE
    `),
  },
];
