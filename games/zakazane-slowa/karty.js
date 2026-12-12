// Własna talia do Zakazanych Słów: hasło i pięć słów, których nie wolno użyć.
// Format linii: HASŁO: zakazane, zakazane, zakazane, zakazane, zakazane

const RAW = `
PLAŻA: piasek, morze, słońce, ręcznik, opalać
SZKOŁA: uczeń, nauczyciel, lekcja, klasa, dzwonek
PIZZA: ser, Włochy, ciasto, salami, piec
SAMOLOT: lecieć, lotnisko, pilot, skrzydła, niebo
ŚNIEG: zima, biały, płatki, bałwan, zimno
KAWA: kubek, kofeina, ekspres, poranek, czarna
ZEGAR: czas, godzina, wskazówki, tykać, ściana
PIES: szczekać, kot, smycz, buda, ogon
URODZINY: tort, świeczki, prezent, impreza, wiek
TELEFON: dzwonić, komórka, ekran, rozmowa, aplikacja
LODÓWKA: zimno, kuchnia, jedzenie, zamrażarka, drzwi
KSIĄŻKA: czytać, strona, autor, okładka, biblioteka
PARASOL: deszcz, mokry, otwierać, chronić, rączka
ROWER: pedały, koła, jechać, kierownica, siodełko
DENTYSTA: zęby, lekarz, wiertło, ból, fotel
KINO: film, ekran, popcorn, bilet, sala
WESELE: ślub, panna młoda, taniec, goście, obrączka
PIEKARNIA: chleb, bułki, piec, rano, mąka
CHOINKA: święta, bombki, drzewko, igły, prezenty
PAJĄK: sieć, osiem, nogi, owad, bać się
OKULARY: oczy, widzieć, szkła, nos, wzrok
KOŁDRA: spać, łóżko, ciepło, poduszka, przykrywać
PODRÓŻ: wycieczka, walizka, jechać, wakacje, zwiedzać
BALON: powietrze, pęknąć, nadmuchać, latać, kolorowy
POCZTA: list, znaczek, paczka, listonosz, wysłać
ASTRONAUTA: kosmos, rakieta, księżyc, skafander, statek
CZEKOLADA: słodka, kakao, tabliczka, brązowa, mleczna
PIRAT: statek, skarb, morze, papuga, opaska
OGNISKO: ogień, drewno, kiełbaski, las, płonąć
ZAMEK: król, wieża, rycerz, mury, księżniczka
MECZ: piłka, drużyna, bramka, kibice, sędzia
WAKACJE: lato, wolne, urlop, szkoła, wyjazd
LUSTRO: odbicie, patrzeć, szkło, łazienka, twarz
KAKTUS: kolce, roślina, pustynia, doniczka, podlewać
TĘCZA: kolory, deszcz, niebo, łuk, słońce
SZPITAL: lekarz, chory, pielęgniarka, łóżko, karetka
KANAPKA: chleb, masło, ser, szynka, śniadanie
BIBLIOTEKA: książki, wypożyczać, cisza, półki, czytać
MAGIK: sztuczka, królik, kapelusz, różdżka, iluzja
ŚLIMAK: wolny, skorupa, muszla, czułki, deszcz
PRALKA: ubrania, prać, woda, brudne, proszek
HAMAK: leżeć, huśtać, drzewa, odpoczynek, sznurek
DINOZAUR: wymarły, prehistoria, duży, kości, jaszczur
KOMPUTER: klawiatura, myszka, ekran, internet, laptop
ZOO: zwierzęta, klatka, lew, słoń, wycieczka
MOTYL: skrzydła, gąsienica, latać, kolorowy, kwiaty
BAŁWAN: śnieg, marchewka, zima, lepić, kule
PREZENT: dawać, paczka, urodziny, święta, niespodzianka
ŁÓDŹ: woda, płynąć, wiosło, jezioro, żagiel
KRÓL: korona, tron, królowa, władca, zamek
ZĄB: usta, szczoteczka, dentysta, gryźć, mleczny
DESZCZ: krople, parasol, chmury, mokro, padać
KUCHNIA: gotować, garnki, jedzenie, kuchenka, pokój
SZACHY: plansza, król, hetman, pionek, mat
GITARA: struny, grać, instrument, muzyka, akordy
ŻÓŁW: skorupa, wolny, gad, woda, stary
TELEWIZOR: oglądać, pilot, kanał, ekran, program
SKARB: złoto, skrzynia, pirat, mapa, ukryty
PIŻAMA: spać, noc, ubranie, łóżko, wieczór
DUCH: straszyć, biały, prześcieradło, zamek, zjawa
PSZCZOŁA: miód, ul, żądło, bzyczeć, kwiaty
METRO: pod ziemią, pociąg, stacja, miasto, bilet
SERCE: miłość, bić, krew, organ, walentynki
KAPELUSZ: głowa, nosić, rondo, czapka, słońce
LATARKA: światło, ciemno, bateria, świecić, noc
WULKAN: lawa, wybuch, góra, ogień, krater
ŚWIECZKA: wosk, płomień, knot, światło, tort
GRZYB: las, kapelusz, zbierać, trujący, koszyk
MIÓD: pszczoły, słodki, słoik, złoty, herbata
KOSZYKÓWKA: piłka, kosz, rzucać, sport, wysocy
BILET: kupić, kino, autobus, kasownik, wstęp
NAMIOT: biwak, spać, las, rozbić, śpiwór
ŻYRAFA: szyja, długa, Afryka, wysoka, łaty
AUTOBUS: przystanek, kierowca, jechać, miasto, bilet
FRYZJER: włosy, strzyc, nożyczki, salon, fryzura
KREDKA: rysować, kolor, ołówek, papier, temperówka
BOCIAN: dzieci, ptak, gniazdo, nogi, klekotać
MASKA: twarz, zakrywać, karnawał, bal, przebranie
SMOK: ogień, ziać, skrzydła, rycerz, jaskinia
NURKOWANIE: woda, morze, maska, rurka, głęboko
POMIDOR: czerwony, warzywo, sałatka, keczup, owoc
KLUCZ: zamek, drzwi, otwierać, kłódka, zgubić
KOMAR: gryźć, swędzi, lato, bzyczeć, krew
WYSPA: morze, woda, otoczona, plaża, bezludna
TORT: urodziny, świeczki, krem, ciasto, kawałek
LISTONOSZ: list, poczta, torba, dzwonek, przynosić
PIŁKA NOŻNA: bramka, gol, mecz, kopać, boisko
KAWIARNIA: kawa, ciastko, stolik, kelner, cappuccino
PINGWIN: lód, ptak, czarno-biały, latać, Antarktyda
BUDZIK: rano, dzwonić, wstawać, zegar, spać
JABŁKO: owoc, drzewo, czerwone, sad, gruszka
SANKI: śnieg, zjeżdżać, górka, zima, ciągnąć
ROBOT: maszyna, metal, sztuczna inteligencja, przyszłość, android
HELIKOPTER: śmigło, latać, pilot, lądować, wirnik
ZAĆMIENIE: słońce, księżyc, ciemno, niebo, okulary
WAMPIR: krew, kły, czosnek, noc, Drakula
LEW: król, grzywa, Afryka, ryczeć, kot
KOLEJKA: czekać, sklep, stać, długa, kasa
SYRENA: ogon, morze, Warszawa, dźwięk, alarm
SELFIE: zdjęcie, telefon, twarz, aparat, uśmiech
KARUZELA: kręcić, wesołe miasteczko, konie, dzieci, koło
SUSZARKA: włosy, gorące, powietrze, suszyć, mokre
ODKURZACZ: sprzątać, kurz, ssać, dywan, hałas
PIEKARNIK: piec, ciasto, gorący, kuchnia, stopnie
TATUAŻ: skóra, rysunek, igła, tusz, ramię
MOST: rzeka, przejść, brzeg, budowla, nad
ŻAGLÓWKA: żagiel, wiatr, płynąć, jezioro, maszt
KANGUR: Australia, skakać, torba, ogon, młode
POLICJANT: mundur, przestępca, radiowóz, prawo, mandat
MANDARYNKA: pomarańczowa, owoc, święta, obierać, cząstki
ŚPIWÓR: spać, namiot, ciepło, biwak, zamek błyskawiczny
MRÓZ: zimno, minus, stopnie, zima, szron
ŚMIECH: żart, śmieszny, wesoły, uśmiech, łaskotki
SEN: spać, noc, marzenie, łóżko, koszmar
POŻAR: ogień, straż, dym, palić się, gasić
KAMERA: nagrywać, film, wideo, obiektyw, aparat
BANK: pieniądze, konto, kredyt, karta, oszczędzać
KOLCZYKI: uszy, biżuteria, złote, nosić, przekłuć
OCEAN: woda, morze, wielki, fale, Atlantycki
MAPA: droga, kraj, kompas, plan, nawigacja
`;

export const CARDS = RAW.trim()
  .split("\n")
  .map((line) => {
    const [word, rest] = line.split(":");
    return { id: word.trim(), word: word.trim(), forbidden: rest.split(",").map((w) => w.trim()) };
  });
