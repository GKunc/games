// Własna talia do Zakazanych Słów: hasło i pięć słów, których nie wolno użyć.
// Format linii: HASŁO: zakazane, zakazane, zakazane, zakazane, zakazane
// Puste linie i nagłówki działów (od znaku #) są pomijane.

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

# Jedzenie i picie
PIEROGI: ciasto, farsz, ruskie, kapusta, lepić
BIGOS: kapusta, mięso, kiełbasa, gotować, święta
ROSÓŁ: zupa, kura, makaron, niedziela, marchewka
ŻUREK: zupa, kiełbasa, jajko, Wielkanoc, zakwas
BARSZCZ: buraki, czerwony, uszka, zupa, Wigilia
SCHABOWY: kotlet, ziemniaki, panierka, mięso, obiad
PĄCZEK: tłusty czwartek, lukier, marmolada, smażyć, róża
SERNIK: ciasto, twaróg, rodzynki, piec, deser
MAKOWIEC: ciasto, mak, święta, rolada, ziarenka
LODY: zimne, wafelek, gałka, lato, lizać
GOFRY: bita śmietana, morze, wafel, kratka, owoce
NALEŚNIKI: patelnia, ciasto, dżem, smażyć, zwijać
JAJECZNICA: jajka, patelnia, śniadanie, smażyć, szczypiorek
FRYTKI: ziemniaki, smażyć, keczup, sól, olej
HAMBURGER: bułka, kotlet, wołowina, fast food, frytki
KEBAB: mięso, bułka, sos, Turcja, baranina
SUSHI: ryba, ryż, Japonia, pałeczki, surowe
SPAGHETTI: makaron, sos, Włochy, widelec, pomidory
KIEŁBASA: grill, mięso, wieprzowina, ognisko, wędlina
OSCYPEK: ser, góry, baca, owca, Zakopane
OGÓREK KISZONY: słoik, zielony, koperek, sól, beczka
KAPUSTA: warzywo, głowa, bigos, kisić, liście
ZIEMNIAK: obierać, gotować, frytki, pole, obiad
MARCHEWKA: pomarańczowa, królik, warzywo, sok, bałwan
CEBULA: płakać, kroić, warstwy, warzywo, łzy
CZOSNEK: wampir, ząbek, zapach, przeziębienie, ostry
BANAN: żółty, owoc, małpa, skórka, krzywy
ARBUZ: pestki, zielony, czerwony, owoc, lato
CYTRYNA: kwaśna, żółta, herbata, owoc, witamina C
TRUSKAWKA: czerwona, owoc, śmietana, czerwiec, dżem
WINOGRONA: wino, kiść, owoc, rodzynki, zielone
ANANAS: owoc, pizza, hawajska, tropikalny, puszka
ORZECH: wiewiórka, łupina, twardy, laskowy, włoski
POPCORN: kukurydza, kino, prażyć, solony, film
GUMA DO ŻUCIA: balon, miętowa, zęby, przyklejać, wypluć
LIZAK: patyk, słodki, dziecko, cukierek, okrągły
HERBATA: kubek, torebka, gorąca, parzyć, cytryna
PIWO: pianka, kufel, chmiel, alkohol, butelka
SZAMPAN: sylwester, bąbelki, korek, toast, strzelać
WINO: winogrona, czerwone, kieliszek, alkohol, butelka
MLEKO: krowa, białe, karton, pić, płatki
JOGURT: mleko, owocowy, kubeczek, łyżeczka, lodówka
MASŁO: chleb, smarować, krowa, kostka, margaryna
JAJKO: kura, skorupka, żółtko, Wielkanoc, gotować
MUSZTARDA: kiełbasa, żółta, ostra, keczup, hot dog
PIEPRZ: sól, przyprawa, ostry, czarny, kichać
SÓL: pieprz, biała, przyprawa, kopalnia, morze
CUKIER: słodki, biały, herbata, słodzić, kostka
GRILL: kiełbasa, ogród, węgiel, majówka, ruszt
OBWARZANEK: Kraków, mak, sól, precel, dziura
WATA CUKROWA: patyk, odpust, słodka, różowa, kręcić

# Zwierzęta
KOT: mruczeć, mysz, pies, miauczeć, futro
KROWA: mleko, łąka, trawa, muczeć, łaty
KOŃ: jeździć, siodło, grzywa, stajnia, galop
ŚWINIA: różowa, chlew, chrumkać, błoto, ryj
KOGUT: piać, rano, kura, grzebień, wieś
OWCA: wełna, beczeć, baca, stado, liczyć
KOZA: broda, mleko, rogi, beczeć, ser
SŁOŃ: trąba, uszy, wielki, szary, Afryka
TYGRYS: paski, kot, dżungla, pomarańczowy, Azja
MAŁPA: banan, drzewo, ogon, dżungla, goryl
KROKODYL: zęby, gad, rzeka, zielony, paszcza
WĄŻ: syczeć, jad, pełzać, długi, gad
ŻABA: kumkać, zielona, skakać, staw, bocian
REKIN: zęby, płetwa, morze, ryba, atakować
DELFIN: morze, inteligentny, skakać, ssak, pływać
WIELORYB: największy, ocean, ssak, woda, fontanna
OŚMIORNICA: macki, osiem, morze, atrament, przyssawki
KRAB: szczypce, bokiem, morze, plaża, skorupa
MEDUZA: parzyć, morze, przezroczysta, galareta, plaża
NIEDŹWIEDŹ: miód, futro, las, zimowy sen, brunatny
WILK: Czerwony Kapturek, wyć, wataha, las, pies
LIS: rudy, chytry, kita, kura, las
ZAJĄC: uszy, szybki, skakać, Wielkanoc, królik
WIEWIÓRKA: ruda, orzechy, drzewo, ogon, park
JEŻ: kolce, jabłko, zwinąć się, kłuć, igły
DZIK: locha, las, żołędzie, świnia, kły
ŁOŚ: poroże, las, duży, Szwecja, bagna
KRET: kopiec, ślepy, pod ziemią, ogródek, tunel
NIETOPERZ: noc, jaskinia, latać, do góry nogami, wampir
MYSZ: ser, kot, nora, mała, komputer
CHOMIK: klatka, kołowrotek, policzki, gryzoń, mały
PAPUGA: powtarzać, kolorowa, ptak, klatka, pirat
SOWA: noc, mądra, ptak, oczy, huczeć
ORZEŁ: godło, ptak, biały, korona, reszka
GOŁĄB: ptak, pokój, rynek, gruchać, karmić
ŁABĘDŹ: biały, ptak, szyja, jezioro, brzydkie kaczątko
KACZKA: kwakać, staw, ptak, jabłka, dziób
PAW: ogon, pióra, kolorowy, ptak, dumny
STRUŚ: piasek, głowa, ptak, biegać, jajo
MRÓWKA: mała, owad, pracowita, mrowisko, las
BIEDRONKA: kropki, czerwona, owad, sklep, siedem
WIELBŁĄD: garb, pustynia, jechać, piasek, Egipt
PANDA: bambus, czarno-biała, Chiny, miś, zagrożona
KLESZCZ: las, borelioza, wyjąć, krew, trawa
JASKÓŁKA: wiosna, ptak, gniazdo, latać, deszcz
KONIK POLNY: skakać, łąka, zielony, cykać, owad
ZEBRA: paski, czarno-biała, Afryka, przejście, koń
HIPOPOTAM: gruby, rzeka, Afryka, paszcza, szary
KURA: jajko, gdakać, kogut, rosół, grzęda
RENIFER: Mikołaj, sanie, rogi, Laponia, czerwony nos

# Ludzie i zawody
STRAŻAK: ogień, gasić, wąż, wóz, czerwony
LEKARZ: chory, recepta, szpital, leczyć, badać
NAUCZYCIEL: szkoła, uczyć, lekcja, oceny, tablica
KUCHARZ: gotować, restauracja, czapka, kuchnia, jedzenie
KELNER: restauracja, napiwek, menu, taca, zamówienie
HYDRAULIK: rury, kran, woda, naprawiać, cieknąć
ELEKTRYK: prąd, kable, gniazdko, napięcie, naprawiać
MECHANIK: samochód, naprawiać, warsztat, silnik, smar
GÓRNIK: węgiel, kopalnia, Śląsk, pod ziemią, Barbórka
ROLNIK: pole, traktor, wieś, zboże, krowy
SĘDZIA: sąd, wyrok, gwizdek, mecz, młotek
ADWOKAT: sąd, bronić, prawo, proces, oskarżony
KSIĄDZ: kościół, msza, kazanie, sutanna, spowiedź
ZAKONNICA: klasztor, habit, siostra, kościół, modlić się
ŻOŁNIERZ: wojsko, karabin, wojna, mundur, armia
DETEKTYW: śledztwo, zagadka, lupa, Sherlock Holmes, szukać
SZPIEG: tajny, agent, podsłuchiwać, wywiad, wróg
ZŁODZIEJ: kraść, policja, więzienie, włamanie, kieszonkowiec
AKTOR: film, teatr, rola, grać, scena
REŻYSER: film, aktor, plan, kamera, akcja
MALARZ: obraz, farba, pędzel, ściana, sztalugi
FOTOGRAF: zdjęcie, aparat, ślub, lampa, pozować
KOMINIARZ: szczęście, guzik, dach, czarny, szczotka
LEŚNICZY: las, drzewa, zwierzęta, gajówka, zielony
RYBAK: ryba, sieć, kuter, morze, łowić
KRAWIEC: szyć, igła, garnitur, miara, nici
SZEWC: buty, naprawiać, podeszwa, smok, skóra
RATOWNIK: plaża, basen, tonąć, gwizdek, pomagać
KLAUN: cyrk, czerwony nos, śmieszny, peruka, makijaż
BARMAN: drink, alkohol, nalewać, lada, klub
TAKSÓWKARZ: samochód, wozić, licznik, klient, kurs
MARYNARZ: statek, morze, paski, port, kotwica
ARCHITEKT: budynek, projekt, rysować, plan, dom
PROGRAMISTA: komputer, kod, pisać, informatyk, aplikacja
KSIĘGOWA: podatki, faktury, liczyć, firma, PIT
OGRODNIK: kwiaty, sadzić, kosić, rośliny, grabie
WRÓŻKA: przyszłość, karty, szklana kula, różdżka, czary
KASJERKA: sklep, paragon, płacić, reszta, skanować
STEWARDESA: samolot, kawa, pasażer, lecieć, mundur
MODELKA: wybieg, moda, chuda, pozować, piękna
SĄSIAD: mieszkać, obok, blok, płot, hałasować
TEŚCIOWA: mąż, żona, matka, kawały, rodzina
BABCIA: dziadek, wnuki, stara, mama, pierogi
NIEMOWLĘ: dziecko, płakać, wózek, pielucha, smoczek
NASTOLATEK: młody, trądzik, bunt, szkoła, lata
BLIŹNIAKI: dwa, rodzeństwo, tacy sami, urodzić, podobni
PANNA MŁODA: ślub, biała suknia, welon, bukiet, wesele
KIBIC: stadion, szalik, mecz, dopingować, drużyna
TURYSTA: zwiedzać, aparat, plecak, wakacje, przewodnik
CELEBRYTA: znany, gwiazda, telewizja, sławny, plotki
PREZYDENT: kraj, wybory, rządzić, pałac, polityk
DYRYGENT: orkiestra, batuta, muzyka, machać, koncert
EMERYT: stary, praca, ZUS, pieniądze, działka
SZEF: praca, firma, rządzić, kierownik, podwyżka

# Dom i przedmioty
ŁÓŻKO: spać, sypialnia, materac, pościel, kołdra
KRZESŁO: siedzieć, stół, nogi, mebel, oparcie
STÓŁ: krzesło, obiad, nogi, mebel, blat
SZAFA: ubrania, wieszak, mebel, drzwi, półki
KANAPA: siedzieć, salon, telewizor, sofa, poduszki
DYWAN: podłoga, odkurzać, latający, perski, miękki
FIRANKA: okno, zasłona, wieszać, biała, karnisz
OKNO: szyba, otwierać, patrzeć, parapet, myć
DRZWI: otwierać, klamka, zamek, pukać, wejście
SCHODY: stopnie, wchodzić, piętro, winda, poręcz
WINDA: piętro, przycisk, jechać, schody, blok
BALKON: blok, kwiaty, barierka, wyjść, mieszkanie
KOMIN: dym, dach, Mikołaj, piec, sadza
WANNA: kąpiel, łazienka, woda, piana, leżeć
PRYSZNIC: myć się, woda, łazienka, kabina, wanna
MYDŁO: ręce, myć, piana, kostka, śliskie
SZAMPON: włosy, myć, łupież, piana, butelka
GRZEBIEŃ: włosy, czesać, zęby, szczotka, kogut
PAPIER TOALETOWY: rolka, łazienka, wycierać, biały, listki
SZCZOTECZKA DO ZĘBÓW: myć, pasta, dentysta, rano, usta
ŻELAZKO: prasować, gorące, ubrania, deska, para
MIKROFALÓWKA: podgrzewać, jedzenie, kuchnia, talerz, szybko
CZAJNIK: woda, gotować, herbata, gwizdać, wrzątek
PATELNIA: smażyć, kuchnia, naleśniki, jajka, teflon
NÓŻ: kroić, ostry, widelec, kuchnia, ciąć
WIDELEC: nóż, zęby, jeść, łyżka, sztućce
KORKOCIĄG: wino, butelka, otwierać, kręcić, spirala
MŁOTEK: gwóźdź, wbijać, narzędzie, uderzać, palec
WIERTARKA: dziura, ściana, hałas, sąsiad, borować
DRABINA: wchodzić, szczeble, wysoko, malować, opierać
NOŻYCZKI: ciąć, papier, ostre, fryzjer, kamień
IGŁA: nitka, szyć, stóg siana, kłuć, ucho
GUZIK: koszula, przyszyć, zapinać, dziurki, okrągły
ŻARÓWKA: światło, lampa, wkręcać, pomysł, świecić
BATERIA: prąd, pilot, ładować, energia, paluszek
ŁADOWARKA: telefon, kabel, bateria, gniazdko, prąd
SŁUCHAWKI: uszy, muzyka, słuchać, kabel, telefon
KOSZ NA ŚMIECI: wyrzucać, odpadki, segregować, worek, śmierdzieć
MIOTŁA: zamiatać, czarownica, latać, kij, podłoga
PORTFEL: pieniądze, karty, kieszeń, dokumenty, gruby
PLECAK: szkoła, nosić, ramiona, książki, góry
WALIZKA: pakować, podróż, kółka, lotnisko, ubrania
ZAPAŁKI: ogień, pudełko, zapalać, siarka, zapalniczka
DŁUGOPIS: pisać, tusz, niebieski, papier, wkład
GUMKA DO ŚCIERANIA: ołówek, błąd, zetrzeć, szkoła, piórnik
KALENDARZ: dni, miesiące, data, ściana, rok
WAGA: ważyć, kilogramy, odchudzanie, łazienka, zodiak
TERMOMETR: temperatura, gorączka, mierzyć, stopnie, rtęć
LALKA: dziewczynka, bawić się, zabawka, Prus, sukienka
PLUSZOWY MIŚ: zabawka, przytulać, dziecko, miękki, futerko
KLOCKI: budować, dziecko, zabawka, układać, wieża
PUZZLE: układać, kawałki, obrazek, pasować, elementy
HUŚTAWKA: bujać się, plac zabaw, dziecko, łańcuchy, park
LATAWIEC: wiatr, sznurek, jesień, puszczać, latać
SKARBONKA: pieniądze, świnka, oszczędzać, monety, rozbić
DZWONEK: drzwi, szkoła, przerwa, dzwonić, lekcja
KOC: ciepły, przykryć, łóżko, piknik, wełniany
WACHLARZ: gorąco, machać, powietrze, Hiszpania, chłodzić
SEJF: pieniądze, szyfr, bank, otworzyć, złodziej
LUPA: powiększać, detektyw, szkło, małe, patrzeć

# Ubrania i dodatki
SPODNIE: nogi, nogawki, dżinsy, pasek, nosić
SUKIENKA: kobieta, ubranie, nosić, bal, spódnica
KRAWAT: garnitur, szyja, wiązać, węzeł, koszula
SKARPETKI: stopy, buty, para, sandały, pralka
BUTY: stopy, sznurowadła, chodzić, nosić, obcasy
RĘKAWICZKI: dłonie, zima, palce, ciepło, nosić
SZALIK: szyja, zima, wełna, owijać, kibic
CZAPKA: głowa, zima, uszy, daszek, nosić
SZPILKI: obcas, buty, kobieta, wysokie, eleganckie
KAPCIE: dom, buty, ciepłe, goście, stopy
STRÓJ KĄPIELOWY: basen, plaża, pływać, bikini, kostium
PIERŚCIONEK: palec, zaręczyny, diament, biżuteria, złoto
ZAMEK BŁYSKAWICZNY: kurtka, zapinać, suwak, spodnie, zaciąć się
FARTUCH: kuchnia, gotować, brudzić, kucharz, wiązać
TOREBKA: kobieta, nosić, ramię, portfel, skórzana
PERFUMY: zapach, pachnieć, flakon, psikać, prezent
SZMINKA: usta, czerwona, malować, kobieta, makijaż

# Miejsca
LAS: drzewa, grzyby, zielony, zwierzęta, spacer
GÓRY: wspinać się, szczyt, Tatry, wysoko, szlak
JEZIORO: woda, Mazury, pływać, ryby, kajak
PUSTYNIA: piasek, gorąco, wielbłąd, Sahara, sucho
DŻUNGLA: las, tropikalny, małpy, liany, Amazonka
JASKINIA: ciemno, skała, nietoperz, stalaktyty, pod ziemią
WODOSPAD: Niagara, spadać, rzeka, wysoki, woda
CMENTARZ: grób, znicz, zmarli, listopad, pogrzeb
KOŚCIÓŁ: ksiądz, modlić się, msza, wieża, niedziela
TEATR: aktor, scena, sztuka, kurtyna, widownia
MUZEUM: zwiedzać, eksponaty, sztuka, stare, przewodnik
CYRK: klaun, arena, namiot, akrobata, zwierzęta
SIŁOWNIA: ćwiczyć, mięśnie, ciężary, hantle, karnet
BASEN: pływać, woda, kąpielówki, chlor, skakać
STADION: mecz, kibice, piłka nożna, trybuny, duży
LOTNISKO: samolot, odprawa, bagaż, lecieć, pas
DWORZEC: pociąg, peron, bilet, czekać, kolej
STACJA BENZYNOWA: tankować, paliwo, samochód, hot dog, dystrybutor
PARKING: samochód, stać, miejsce, sklep, bilet
RONDO: skrzyżowanie, jeździć, koło, zjazd, samochód
AUTOSTRADA: szybko, samochody, bramki, droga, zjazd
APTEKA: leki, recepta, farmaceuta, chory, tabletki
WIĘZIENIE: kraty, przestępca, cela, wyrok, siedzieć
PRZEDSZKOLE: dzieci, leżakowanie, pani, szkoła, zabawki
UNIWERSYTET: studenci, wykład, profesor, egzamin, dyplom
RESTAURACJA: jeść, kelner, menu, rachunek, kucharz
HOTEL: pokój, nocować, recepcja, gwiazdki, wakacje
TARG: stragan, warzywa, kupować, cena, owoce
SUPERMARKET: zakupy, wózek, kasa, sklep, promocja
PLAC ZABAW: dzieci, huśtawka, zjeżdżalnia, piaskownica, park
WESOŁE MIASTECZKO: karuzela, diabelski młyn, wata cukrowa, kolejka górska, dzieci
STRYCH: dach, dom, stare, kurz, góra
PIWNICA: dół, dom, słoiki, ciemno, schody
GARAŻ: samochód, brama, parkować, dom, narzędzia
ŁAZIENKA: myć się, toaleta, prysznic, umywalka, kafelki
WIEŚ: rolnik, krowy, pole, miasto, cisza
KOPALNIA: węgiel, górnik, pod ziemią, szyb, sól
LATARNIA MORSKA: światło, statki, wybrzeże, wieża, Bałtyk
SAUNA: gorąco, para, pocić się, ręcznik, Finlandia
KASYNO: ruletka, pieniądze, hazard, grać, karty
WIATRAK: wiatr, Holandia, młyn, kręcić się, mąka
AKWARIUM: ryby, woda, szkło, pływać, glony
SZKLARNIA: pomidory, rośliny, szyby, ciepło, ogród
SCHRONISKO: góry, psy, szlak, nocleg, adoptować
KIOSK: gazety, bilety, budka, kupować, papierosy
LABIRYNT: zgubić się, wyjście, Minotaur, ściany, droga
IGLOO: lód, śnieg, Eskimos, dom, zimno

# Polska
WARSZAWA: stolica, Polska, Pałac Kultury, Wisła, syrenka
KRAKÓW: Wawel, smok, Sukiennice, hejnał, miasto
ZAKOPANE: góry, Tatry, Krupówki, narty, Giewont
GDAŃSK: morze, Neptun, stocznia, żuraw, miasto
TORUŃ: pierniki, Kopernik, miasto, krzywa wieża, Wisła
WROCŁAW: krasnale, Odra, miasto, zoo, Śląsk
MAZURY: jeziora, żaglówka, Mikołajki, komary, wakacje
BAŁTYK: morze, zimna woda, plaża, parawan, Polska
WISŁA: rzeka, Kraków, najdłuższa, Warszawa, płynąć
HEJNAŁ: trąbka, Kraków, wieża, grać, południe
PARAWAN: plaża, wiatr, zasłaniać, Bałtyk, rozstawiać
GÓRAL: Zakopane, ciupaga, kapelusz, góry, oscypek
HUSARZ: skrzydła, koń, kopia, rycerz, Wiedeń
SZLACHCIC: szabla, dwór, Sarmata, pan, herb
WIGILIA: karp, opłatek, grudzień, pierwsza gwiazdka, dwanaście
KARP: Wigilia, ryba, wanna, łuska, smażyć
OPŁATEK: Wigilia, dzielić się, życzenia, łamać, biały
KOLĘDA: śpiewać, święta, Cicha noc, ksiądz, choinka
WIELKANOC: jajka, zając, święconka, baranek, koszyczek
PISANKA: jajko, malować, Wielkanoc, wzór, koszyczek
ŚMIGUS-DYNGUS: woda, poniedziałek, polewać, Wielkanoc, wiadro
ANDRZEJKI: wosk, wróżby, lać, listopad, klucz
TŁUSTY CZWARTEK: pączki, faworki, jeść, karnawał, kalorie
MAJÓWKA: grill, wolne, długi weekend, maj, wyjazd
MATURA: egzamin, liceum, szkoła, maj, dojrzałość
STUDNIÓWKA: polonez, bal, matura, sto dni, liceum
POLONEZ: taniec, studniówka, pary, samochód, Pan Tadeusz
DISCO POLO: muzyka, wesele, tańczyć, piosenka, remiza
MIKOŁAJ KOPERNIK: astronom, Słońce, Ziemia, Toruń, obroty
MARIA SKŁODOWSKA-CURIE: Nobel, rad, polon, Paryż, promieniowanie
FRYDERYK CHOPIN: fortepian, kompozytor, muzyka, konkurs, Żelazowa Wola
ADAM MICKIEWICZ: poeta, Pan Tadeusz, wieszcz, Litwa, Dziady

# Świat i historia
KLEOPATRA: Egipt, królowa, Cezar, piramidy, nos
NAPOLEON: cesarz, Francja, niski, Waterloo, armia
KRZYSZTOF KOLUMB: Ameryka, odkryć, statek, żeglarz, Hiszpania
LEONARDO DA VINCI: Mona Lisa, malarz, Włochy, wynalazca, renesans
PIRAMIDA: Egipt, faraon, trójkąt, pustynia, mumia
MUMIA: bandaże, Egipt, piramida, faraon, sarkofag
FARAON: Egipt, piramida, władca, mumia, Prus
WIEŻA EIFFLA: Paryż, Francja, wysoka, żelazna, symbol
STATUA WOLNOŚCI: Nowy Jork, pochodnia, Ameryka, korona, posąg
KOLOSEUM: Rzym, gladiator, arena, Włochy, starożytny
WIELKI MUR CHIŃSKI: długi, kosmos, cegły, Azja, budowla
KRZYWA WIEŻA W PIZIE: Włochy, pochylona, przewrócić się, zdjęcie, prosta
WENECJA: gondola, kanały, Włochy, woda, karnawał
PARYŻ: Francja, wieża Eiffla, stolica, zakochani, Luwr
LONDYN: Anglia, Big Ben, stolica, Tamiza, król
JAPONIA: sushi, samuraj, Tokio, kimono, wyspa
HOLANDIA: tulipany, wiatraki, rowery, Amsterdam, depresja
EGIPT: piramidy, faraon, Nil, pustynia, wakacje
AUSTRALIA: kangur, kontynent, koala, Sydney, daleko
ANTARKTYDA: lód, pingwiny, zimno, biegun, kontynent
GRECJA: Ateny, mitologia, Zeus, wyspy, oliwki
WŁOCHY: pizza, Rzym, but, makaron, kraj
WIKING: hełm, rogi, Skandynawia, łódź, broda
SAMURAJ: miecz, Japonia, wojownik, honor, zbroja
NINJA: Japonia, czarny, gwiazdki, skradać się, wojownik
KOWBOJ: koń, lasso, Dziki Zachód, kapelusz, rewolwer
GLADIATOR: Rzym, arena, walczyć, Koloseum, miecz
RYCERZ: zbroja, miecz, koń, zamek, średniowiecze
JASKINIOWIEC: maczuga, ogień, mamut, prehistoria, skóry
TITANIC: statek, góra lodowa, zatonąć, film, ocean
REWOLUCJA: Francja, przewrót, gilotyna, władza, bunt
KORONA: król, głowa, złoto, królowa, tron
BUMERANG: wracać, rzucać, Australia, drewniany, Aborygen

# Święta i okazje
ŚWIĘTY MIKOŁAJ: prezenty, broda, renifery, czerwony, komin
WALENTYNKI: miłość, luty, serce, zakochani, kartka
SYLWESTER: fajerwerki, szampan, Nowy Rok, północ, impreza
FAJERWERKI: sylwester, strzelać, niebo, kolorowe, huk
PRIMA APRILIS: żart, kwiecień, kłamać, nabrać, dowcip
DZIEŃ KOBIET: marzec, kwiaty, tulipan, goździk, rajstopy
HALLOWEEN: dynia, cukierek, psikus, przebranie, październik
KARNAWAŁ: bal, Rio, przebranie, zabawa, luty
PRZYJĘCIE NIESPODZIANKA: urodziny, ukryć się, goście, krzyknąć, impreza
WIECZÓR KAWALERSKI: ślub, pan młody, koledzy, impreza, ostatni
OCZEPINY: wesele, welon, północ, rzucać, panna młoda
CHRZCINY: dziecko, kościół, woda, imię, ksiądz

# Sport i zabawa
NARTY: śnieg, zjeżdżać, kijki, stok, zima
ŁYŻWY: lód, lodowisko, jeździć, zima, ostrza
SNOWBOARD: deska, śnieg, zjeżdżać, stok, zima
SKOKI NARCIARSKIE: Małysz, skocznia, daleko, zima, lądować
SIATKÓWKA: piłka, siatka, odbijać, serw, blok
TENIS: rakieta, kort, siatka, piłka, serw
BOKS: ring, rękawice, bić, nokaut, runda
BIEGANIE: szybko, maraton, nogi, buty, park
MARATON: biegać, długi, czterdzieści dwa, kilometry, meta
JOGA: rozciągać się, mata, Indie, oddychać, pozycja
GOLF: dołek, kij, piłeczka, trawa, samochód
KRĘGLE: kula, tor, strącać, strike, buty
BILARD: kule, kij, stół, łuza, kreda
WĘDKARSTWO: ryby, wędka, jezioro, haczyk, czekać
WSPINACZKA: ściana, góry, lina, skała, wysoko
SPADOCHRON: skakać, samolot, otworzyć, lądować, linki
KAJAK: wiosło, rzeka, płynąć, spływ, woda
SURFING: fala, deska, ocean, stać, Hawaje
SUMO: Japonia, gruby, zapasy, ring, pieluchy
OLIMPIADA: sport, medal, znicz, cztery lata, kółka
MEDAL: złoty, zawody, podium, szyja, nagroda
RZUT KARNY: bramkarz, piłka, jedenaście, faul, gol
BRAMKARZ: rękawice, gol, łapać, bronić, klub
SPALONY: piłka nożna, sędzia, napastnik, obrońca, chorągiewka
CZERWONA KARTKA: sędzia, faul, boisko, żółta, zejść
TRAMPOLINA: skakać, sprężyny, wysoko, dzieci, odbijać się
TANIEC: muzyka, kroki, parkiet, ruszać się, wesele
KONCERT: muzyka, scena, zespół, bilety, śpiewać
KARAOKE: śpiewać, mikrofon, tekst, piosenka, ekran
DYSKOTEKA: tańczyć, muzyka, światła, klub, impreza
PIKNIK: koc, kosz, trawa, jedzenie, park
GRA PLANSZOWA: kostka, pionki, stół, rodzina, zasady
POKER: karty, blefować, żetony, pieniądze, kasyno
WARCABY: szachy, plansza, pionki, bić, damka
KRZYŻÓWKA: hasło, kratki, gazeta, rozwiązywać, poziomo
ZABAWA W CHOWANEGO: szukać, liczyć, ukryć się, kryjówka, dzieci
BITWA NA ŚNIEŻKI: zima, rzucać, kule, biały, lepić
BABKA Z PIASKU: wiaderko, piaskownica, foremka, dziecko, plaża

# Przyroda i nauka
SŁOŃCE: świecić, gorące, niebo, dzień, gwiazda
KSIĘŻYC: noc, niebo, pełnia, wilkołak, satelita
GWIAZDA: niebo, noc, świecić, spadająca, życzenie
CHMURA: niebo, deszcz, biała, obłok, pliki
BURZA: piorun, grzmot, deszcz, błyskawica, niebo
WIATR: wiać, mocny, powietrze, latawiec, halny
MGŁA: widoczność, gęsta, biała, jesień, chmura
LAWINA: śnieg, góry, zasypać, schodzić, narciarz
SOPEL: lód, dach, zima, wisieć, topnieć
TRZĘSIENIE ZIEMI: skala Richtera, budynki, walić się, płyty, katastrofa
POWÓDŹ: woda, rzeka, zalać, deszcz, wał
TORNADO: wiatr, lej, kręcić się, Ameryka, burza
WIOSNA: kwiaty, marzec, zima, bociany, pora roku
LATO: gorąco, wakacje, słońce, lipiec, pora roku
JESIEŃ: liście, deszcz, grzyby, wrzesień, pora roku
ZIMA: śnieg, mróz, narty, grudzień, pora roku
DRZEWO: liście, las, gałęzie, pień, korzenie
RÓŻA: kolce, kwiat, czerwona, bukiet, miłość
TULIPAN: kwiat, Holandia, wiosna, cebulka, Dzień Kobiet
SŁONECZNIK: żółty, pestki, kwiat, van Gogh, wysoki
DMUCHAWIEC: dmuchać, mlecz, łąka, żółty, nasiona
KASZTAN: jesień, ludziki, drzewo, brązowy, park
POKRZYWA: parzyć, roślina, liście, zielona, bąble
CZTEROLISTNA KONICZYNA: szczęście, zielona, znaleźć, łąka, rzadka
TRAWA: zielona, kosić, łąka, boisko, krowa
RAKIETA: kosmos, start, astronauta, tenis, lecieć
KOSMITA: zielony, statek, planeta, UFO, obcy
UFO: kosmici, latać, spodek, niebo, porwać
CZARNA DZIURA: kosmos, wciągać, grawitacja, gwiazda, światło
GRAWITACJA: przyciągać, spadać, jabłko, Newton, Ziemia
MAGNES: przyciągać, lodówka, metal, biegun, żelazo
PRĄD: gniazdko, kabel, elektryczny, porazić, rachunek
MIKROSKOP: powiększać, małe, bakterie, laboratorium, patrzeć
SZCZEPIONKA: zastrzyk, choroba, wirus, odporność, igła
WIRUS: choroba, komputer, zarazić, grypa, bakteria
SZKIELET: kości, czaszka, ciało, biologia, kościotrup
MÓZG: głowa, myśleć, inteligencja, czaszka, półkule
ZŁOTO: metal, żółte, drogie, biżuteria, medal
DIAMENT: kamień, drogi, pierścionek, twardy, błyszczeć
WĘGIEL: czarny, kopalnia, palić, górnik, Śląsk
CIEŃ: słońce, ciemny, drzewo, chłód, światło
ECHO: głos, góry, powtarzać, krzyczeć, odbijać
KOMPAS: północ, igła, kierunek, mapa, harcerz

# Technika i transport
INTERNET: sieć, strona, komputer, wi-fi, przeglądarka
HASŁO: logowanie, tajne, konto, zapomnieć, znaki
E-MAIL: wiadomość, wysłać, małpa, skrzynka, internet
MEM: śmieszny, internet, obrazek, napis, udostępniać
INFLUENCER: internet, obserwować, reklama, zdjęcia, sławny
GRA KOMPUTEROWA: grać, poziom, konsola, myszka, strzelanka
DRUKARKA: papier, tusz, komputer, kartka, toner
DRON: latać, kamera, sterować, śmigła, wojna
NAWIGACJA: droga, samochód, skręcić, GPS, mapa
PODCAST: słuchać, odcinek, mikrofon, rozmowa, słuchawki
SERIAL: odcinek, sezon, telewizja, oglądać, film
REKLAMA: telewizja, przerwa, produkt, kupić, baner
PRACA ZDALNA: dom, komputer, biuro, piżama, internet
KURIER: paczka, dostarczyć, przesyłka, samochód, drzwi
HULAJNOGA: jeździć, chodnik, elektryczna, stać, kółka
SAMOCHÓD: jeździć, koła, kierowca, silnik, benzyna
POCIĄG: tory, wagon, peron, konduktor, stacja
TRAMWAJ: szyny, miasto, bilet, motorniczy, przystanek
MOTOCYKL: kask, jeździć, dwa koła, silnik, szybki
TRAKTOR: rolnik, pole, wieś, ciągnąć, duże koła
CIĘŻARÓWKA: tir, kierowca, duża, wozić, towar
KARETKA: szpital, sygnał, ratownik, pogotowie, wypadek
KOPARKA: kopać, budowa, łyżka, dziura, operator
ŚMIECIARKA: śmieci, kosze, zabierać, rano, samochód
KOSIARKA: trawa, ogród, hałas, sobota, ostrza
ŁÓDŹ PODWODNA: zanurzyć się, peryskop, morze, torpeda, statek
STATEK: morze, kapitan, płynąć, port, duży
PRAWO JAZDY: egzamin, samochód, kurs, plac, instruktor
MANDAT: policja, szybko, płacić, radar, punkty
FOTORADAR: zdjęcie, prędkość, mandat, droga, samochód
KOREK: samochody, stać, butelka, wino, ulica
SYGNALIZACJA ŚWIETLNA: czerwone, zielone, skrzyżowanie, stać, żółte
PASY BEZPIECZEŃSTWA: samochód, zapinać, wypadek, siedzenie, chronić
PRZEJŚCIE DLA PIESZYCH: pasy, zebra, ulica, chodzić, światła
KOŁO ZAPASOWE: opona, bagażnik, guma, wymienić, samochód
KASK: głowa, rower, chronić, budowa, motocykl

# Bajki, legendy i fantazja
KOPCIUSZEK: pantofelek, bal, macocha, książę, północ
CZERWONY KAPTUREK: wilk, babcia, koszyk, las, bajka
KRÓLEWNA ŚNIEŻKA: krasnoludki, jabłko, macocha, siedem, lustro
ŚPIĄCA KRÓLEWNA: sto lat, wrzeciono, książę, pocałunek, bajka
JAŚ I MAŁGOSIA: piernik, chatka, czarownica, las, okruszki
PINOKIO: nos, kłamać, drewno, pajacyk, Geppetto
KOT W BUTACH: bajka, miauczeć, zwierzę, kapelusz, sprytny
BRZYDKIE KACZĄTKO: łabędź, Andersen, bajka, ptak, wyśmiewać
CALINECZKA: mała, kwiat, kret, Andersen, jaskółka
ALADYN: lampa, dżin, dywan, życzenia, Arabia
DŻIN: lampa, życzenia, trzy, butelka, tonik
KSIĘŻNICZKA: król, zamek, książę, korona, suknia
CZAROWNICA: miotła, latać, czary, nos, kot
CZARODZIEJ: różdżka, magia, broda, zaklęcie, kapelusz
KRASNOLUDEK: mały, czapka, Śnieżka, broda, ogród
JEDNOROŻEC: koń, róg, tęcza, bajka, magiczny
ANIOŁ: skrzydła, niebo, aureola, stróż, biały
DIABEŁ: piekło, rogi, widły, ogon, czerwony
WRÓŻKA ZĘBUSZKA: mleczny, poduszka, moneta, dziecko, noc
ZOMBIE: trup, mózg, chodzić, gryźć, martwy
WILKOŁAK: księżyc, pełnia, wyć, zamieniać się, człowiek
OLBRZYM: wielki, wysoki, bajka, człowiek, wielkolud
SUPERBOHATER: peleryna, latać, ratować, moce, maska
ROBIN HOOD: łuk, bogaci, biedni, las, kraść
SHERLOCK HOLMES: detektyw, Watson, fajka, Londyn, zagadka
SMOK WAWELSKI: Kraków, szewc, owca, siarka, jama
PAN TWARDOWSKI: diabeł, księżyc, kogut, Rzym, legenda
BAZYLISZEK: wzrok, lustro, Warszawa, potwór, legenda
ZEUS: piorun, bóg, Olimp, Grecja, mitologia
IKAR: skrzydła, wosk, słońce, spaść, Dedal
KOŃ TROJAŃSKI: drewniany, Grecy, podstęp, miasto, wirus
WEHIKUŁ CZASU: przeszłość, podróż, przyszłość, maszyna, cofnąć się
CZAPKA NIEWIDKA: bajka, znikać, widzieć, głowa, zakładać

# Sztuka i muzyka
FORTEPIAN: klawisze, Chopin, grać, czarny, pianino
SKRZYPCE: smyczek, struny, grać, instrument, broda
PERKUSJA: bębny, pałeczki, głośno, rytm, zespół
TRĄBKA: dmuchać, instrument, hejnał, grać, orkiestra
AKORDEON: harmonia, grać, klawisze, rozciągać, instrument
MIKROFON: śpiewać, mówić, głos, scena, karaoke
KOŁYSANKA: spać, dziecko, śpiewać, mama, dobranoc
HYMN: śpiewać, państwo, stać, Dąbrowski, mecz
KOMIKS: obrazki, dymki, czytać, superbohater, rysunki
KRYMINAŁ: morderstwo, detektyw, książka, zagadka, policja
HORROR: straszny, film, bać się, krew, krzyczeć
KOMEDIA: śmiać się, film, śmieszny, romantyczna, gatunek
BAJKA: dzieci, opowiadać, morał, księżniczka, dobranoc
WIERSZ: rym, poeta, zwrotka, recytować, strofa
MONA LISA: uśmiech, Leonardo da Vinci, obraz, Luwr, kobieta
OBRAZ: malarz, ściana, rama, muzeum, farby
RZEŹBA: kamień, dłuto, artysta, marmur, posąg
GRAFFITI: ściana, sprej, mur, malować, wandal
ORIGAMI: papier, składać, Japonia, żuraw, kartka
BALET: taniec, puenty, tutu, scena, Jezioro łabędzie
OPERA: śpiewać, scena, głos, aria, teatr
GAZETA: czytać, wiadomości, artykuł, papier, kiosk
PAMIĘTNIK: pisać, sekret, codziennie, zeszyt, kłódka

# Szkoła i praca
ŚCIĄGA: szkoła, sprawdzian, kartka, oszukiwać, odpisywać
WAGARY: szkoła, uciekać, lekcje, uczeń, nieobecność
PRACA DOMOWA: szkoła, lekcje, zeszyt, odrabiać, zadać
WYWIADÓWKA: rodzice, szkoła, oceny, nauczyciel, zebranie
ŚWIADECTWO: oceny, szkoła, czerwony pasek, koniec roku, papier
EGZAMIN: zdać, szkoła, uczyć się, stres, pytania
TABLICZKA MNOŻENIA: liczby, matematyka, razy, uczyć się, szkoła
DYKTANDO: ortografia, błędy, pisać, szkoła, polski
ALFABET: litery, abecadło, kolejność, pisać, od A do Z
WYPŁATA: pieniądze, praca, miesiąc, pensja, konto
PODATKI: państwo, płacić, PIT, pieniądze, urząd
KREDYT: bank, spłacać, mieszkanie, raty, pożyczyć
URLOP: praca, wolne, wakacje, szef, wyjazd
ROZMOWA O PRACĘ: CV, pytania, zatrudnić, stres, szef
DELEGACJA: praca, wyjazd, hotel, służbowy, firma
STRAJK: praca, protest, robotnicy, fabryka, żądać
PONIEDZIAŁEK: weekend, dzień, praca, niedziela, początek
WEEKEND: sobota, niedziela, wolne, tydzień, piątek

# Uczucia, ciało i codzienność
MIŁOŚĆ: serce, kochać, uczucie, para, romans
ZAZDROŚĆ: uczucie, związek, mieć, inny, zdrada
STRACH: bać się, uczucie, horror, lęk, uciekać
ZŁOŚĆ: krzyczeć, czerwony, nerwy, uczucie, wściekły
NUDA: nic, robić, ziewać, czas, ciekawe
SZCZĘŚCIE: radość, uśmiech, koniczyna, los, pech
PECH: czarny kot, trzynaście, szczęście, lustro, zły
WSTYD: czerwony, policzki, głupio, uczucie, rumienić się
TAJEMNICA: mówić, sekret, szeptać, ukrywać, wiedzieć
KŁAMSTWO: prawda, oszukiwać, Pinokio, nos, krótkie nogi
PRZYJAŹŃ: lubić, kolega, zaufanie, znać się, relacja
MARZENIE: chcieć, sen, spełnić, życzenie, pragnienie
CISZA: głośno, słychać, nic, milczeć, biblioteka
PRZYSZŁOŚĆ: czas, jutro, wróżka, będzie, przeszłość
KOMPLEMENT: miły, powiedzieć, ładnie, chwalić, kobieta
PLOTKA: sąsiadka, mówić, powtarzać, za plecami, prawda
DIETA: odchudzać się, jeść, kalorie, waga, sałata
KAC: alkohol, głowa, impreza, boleć, woda
GORĄCZKA: temperatura, termometr, chory, stopnie, czoło
KATAR: nos, chusteczka, smarkać, przeziębienie, kichać
ALERGIA: kichać, pyłki, uczulenie, kot, wysypka
CZKAWKA: przestraszyć, dźwięk, przepona, pić, oddech
CHRAPANIE: spać, głośno, nos, mąż, noc
ŁASKOTKI: śmiać się, dotykać, stopy, pachy, palce
ZIEWANIE: usta, zmęczony, spać, zaraźliwe, nuda
POCAŁUNEK: usta, buziak, całować, miłość, policzek
OPALENIZNA: słońce, skóra, brązowa, plaża, solarium
WĄSY: broda, golić, nos, twarz, mężczyzna
ŁYSINA: włosy, głowa, brak, mężczyzna, golić
PIEGI: twarz, rude, kropki, nos, słońce
MALINKA: szyja, ślad, ssać, owoc, całować
RANDKA: chłopak, dziewczyna, kolacja, spotkanie, kwiaty
ZARĘCZYNY: pierścionek, klęknąć, ślub, tak, narzeczona
ROZWÓD: małżeństwo, sąd, rozstać się, mąż, ślub
PODRÓŻ POŚLUBNA: wesele, wyjazd, małżeństwo, miodowy, para
PRZEPROWADZKA: kartony, mieszkanie, pakować, nowe, meble
REMONT: malować, mieszkanie, ściany, ekipa, kurz
ZAKUPY: sklep, pieniądze, torby, lista, kupować
PROMOCJA: taniej, sklep, procent, cena, okazja
LOTERIA: los, wygrać, liczby, milion, kupon
DRZEMKA: spać, krótka, popołudnie, budzik, odpocząć
KOSZMAR: sen, straszny, noc, zły, budzić się
FLAGA: biało-czerwona, maszt, kraj, powiewać, państwo
WYBORY: głosować, urna, prezydent, karta, partia

# Powiedzenia
CZARNA OWCA: rodzina, inny, biała, stado, zwierzę
BUJAĆ W OBŁOKACH: chmury, marzyć, myśleć, niebo, rozkojarzony
MIEĆ MUCHY W NOSIE: zły, humor, owad, obrażony, twarz
ROBIĆ Z IGŁY WIDŁY: przesadzać, szyć, siano, problem, wyolbrzymiać
KUPOWAĆ KOTA W WORKU: widzieć, zwierzę, płacić, ryzyko, torba
RZUCAĆ GROCHEM O ŚCIANĘ: mówić, słuchać, warzywo, mur, tłumaczyć
SŁOMIANY ZAPAŁ: zaczynać, skończyć, chęć, siano, szybko
WIERCIĆ DZIURĘ W BRZUCHU: prosić, męczyć, wiertarka, pytać, marudzić
ZBIJAĆ BĄKI: nic nie robić, leniuchować, owad, nuda, obijać się
MIEĆ DWIE LEWE RĘCE: niezdarny, dłoń, prawa, umieć, praca
SIEDZIEĆ JAK NA SZPILKACH: czekać, nerwowy, niecierpliwy, kłuć, krzesło
WYJŚĆ JAK ZABŁOCKI NA MYDLE: interes, stracić, zarobić, myć, zysk
STRZELIĆ GAFĘ: wpadka, powiedzieć, głupio, wstyd, niezręczny
OWIJAĆ W BAWEŁNĘ: wprost, mówić, szczerze, materiał, delikatnie
LAĆ WODĘ: mówić, wypracowanie, dużo, kran, temat
SPAĆ JAK SUSEŁ: mocno, zwierzę, łóżko, głęboko, noc
TRZYMAĆ KCIUKI: palce, życzyć, powodzenie, egzamin, ręka
RAZ NA RUSKI ROK: rzadko, czas, nigdy, Rosja, często
NABIĆ W BUTELKĘ: oszukać, naiwny, szkło, nabrać, okłamać
MIEĆ WĘŻA W KIESZENI: skąpy, pieniądze, gad, żałować, płacić
PUŚCIĆ FARBĘ: sekret, powiedzieć, wygadać, malować, tajemnica
WPAŚĆ JAK ŚLIWKA W KOMPOT: owoc, kłopoty, napój, problem, zakochać się
PIĄTE KOŁO U WOZU: niepotrzebny, cztery, zbędny, para, przeszkadzać
GRUBA RYBA: ważny, pieniądze, bogaty, pływać, szef
ZŁOTA RĄCZKA: naprawiać, majsterkować, dłoń, umieć, narzędzia
LWIA CZĘŚĆ: większość, zwierzę, dużo, kawałek, grzywa
WILCZY APETYT: głodny, jeść, zwierzę, las, dużo
KROKODYLE ŁZY: płakać, udawać, gad, sztuczne, smutny
MARTWY PUNKT: samochód, lusterko, widzieć, wyprzedzać, utknąć
`;

export const CARDS = RAW.trim()
  .split("\n")
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => {
    const [word, rest] = line.split(":");
    return { id: word.trim(), word: word.trim(), forbidden: rest.split(",").map((w) => w.trim()) };
  });
