// Własna lista haseł do Kalamburów. Przysłowia to tradycyjne polskie powiedzenia (domena publiczna).

const list = (text) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export const CATEGORIES = [
  {
    id: "zwierzeta",
    name: "Zwierzęta",
    words: list(`
      Słoń
      Kangur
      Pingwin
      Żyrafa
      Małpa
      Kot
      Kura
      Krokodyl
      Wąż
      Żaba
      Motyl
      Pająk
      Niedźwiedź
      Królik
      Koń
      Rekin
      Sowa
      Paw
      Krab
      Foka
      Lew
      Wiewiórka
      Ślimak
      Bocian
      Struś
      Kangur z młodym w torbie
      Pies goniący własny ogon
      Delfin
      Nietoperz
      Kret
    `),
  },
  {
    id: "zawody",
    name: "Zawody",
    words: list(`
      Strażak
      Fryzjer
      Dentysta
      Kucharz
      Listonosz
      Pilot
      Kelner
      Dyrygent
      Malarz
      Fotograf
      Policjant drogowy
      Ratownik
      Astronauta
      Hydraulik
      Ogrodnik
      Rolnik
      Sędzia piłkarski
      Magik
      Mim
      Kierowca autobusu
      Piekarz
      Weterynarz
      Klaun
      Nauczyciel
      Chirurg
      Pszczelarz
      Rybak
      Kominiarz
      Kosmetyczka
      Żołnierz
    `),
  },
  {
    id: "czynnosci",
    name: "Czynności",
    words: list(`
      Mycie zębów
      Wiązanie butów
      Pływanie
      Gotowanie zupy
      Prasowanie
      Zmywanie naczyń
      Jazda na rowerze
      Wbijanie gwoździa
      Robienie selfie
      Ziewanie
      Kichanie
      Wchodzenie po drabinie
      Łowienie ryb
      Pakowanie walizki
      Malowanie paznokci
      Granie na gitarze
      Wkładanie soczewek
      Dmuchanie balonu
      Szukanie kluczy
      Zakładanie rękawiczek
      Jedzenie spaghetti
      Ścielenie łóżka
      Mycie okien
      Taniec z gwiazdami
      Zakupy w supermarkecie
      Golenie się
      Wieszanie prania
      Pisanie SMS-a
      Odkurzanie
      Spóźnienie na autobus
    `),
  },
  {
    id: "przedmioty",
    name: "Przedmioty",
    words: list(`
      Parasol
      Nożyczki
      Lornetka
      Hulajnoga
      Pralka
      Drabina
      Latawiec
      Budzik
      Szczoteczka do zębów
      Telefon
      Młotek
      Okulary
      Wiertarka
      Patelnia
      Klucz
      Kalkulator
      Aparat fotograficzny
      Suszarka do włosów
      Plecak
      Świeczka
      Lustro
      Huśtawka
      Gitara
      Mikrofon
      Termometr
      Kosiarka
      Wędka
      Żelazko
      Zjeżdżalnia
      Spadochron
    `),
  },
  {
    id: "sport",
    name: "Sport i zabawa",
    words: list(`
      Piłka nożna
      Tenis
      Boks
      Skoki narciarskie
      Łyżwiarstwo figurowe
      Golf
      Kręgle
      Koszykówka
      Siatkówka
      Joga
      Podnoszenie ciężarów
      Surfing
      Wspinaczka
      Rzut oszczepem
      Szermierka
      Jazda konna
      Skakanka
      Chowany
      Berek
      Gra w klasy
      Przeciąganie liny
      Karate
      Bieg przez płotki
      Nurkowanie
      Kajakarstwo
      Ping-pong
      Zjazd na sankach
      Rzucanie lotkami
      Hula-hop
      Bitwa na śnieżki
    `),
  },
  {
    id: "przyslowia",
    name: "Przysłowia",
    words: list(`
      Nie mów hop, póki nie przeskoczysz
      Kto rano wstaje, temu Pan Bóg daje
      Lepszy wróbel w garści niż gołąb na dachu
      Gdzie kucharek sześć, tam nie ma co jeść
      Bez pracy nie ma kołaczy
      Gdy kota nie ma, myszy harcują
      Darowanemu koniowi nie zagląda się w zęby
      Nie ma dymu bez ognia
      Kropla drąży skałę
      Apetyt rośnie w miarę jedzenia
      Co nagle, to po diable
      Niedaleko pada jabłko od jabłoni
      Mądry Polak po szkodzie
      Fortuna kołem się toczy
      Kto pod kim dołki kopie, ten sam w nie wpada
      Pierwsze koty za płoty
      Nosił wilk razy kilka, ponieśli i wilka
      Wilk syty i owca cała
      Jedna jaskółka wiosny nie czyni
      Ręka rękę myje
    `),
  },
];
