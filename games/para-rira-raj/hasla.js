// Własna lista haseł do Para Rira Raj, po jednym w linii.
// Najlepiej widać na ustach P, B, M, F, W, O i U. Głoski K, G i H powstają w głębi ust,
// więc hasła, w których jest ich dużo, są trudne.

const list = (text) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export const CATEGORIES = [
  {
    id: "slowa",
    name: "Jedno słowo",
    words: list(`
      Pomidor
      Parasol
      Motyl
      Żyrafa
      Autobus
      Małpa
      Balon
      Makaron
      Telewizor
      Buziak
      Wampir
      Łopata
      Pizza
      Fotel
      Lodówka
      Kiełbasa
      Samolot
      Pająk
      Wulkan
      Papuga
      Rower
      Zupa
      Mikrofon
      Bałwan
      Muchomor
      Poduszka
      Ośmiornica
      Komputer
      Gitara
      Karuzela
      Dentysta
      Truskawka
      Piłka
      Wąsy
      Budzik
      Hipopotam
      Sałatka
      Policjant
      Babcia
      Złotówka
      Foka
      Wiewiórka
      Piżama
      Kapusta
      Trampolina
      Fryzjer
      Hamburger
      Ślimak
      Łabędź
      Wujek
      Odkurzacz
      Pierogi
      Szampan
      Żaba
      Wesele
      Majtki
      Księżyc
      Naleśnik
      Kaktus
      Robot
      Skarpetka
      Wieloryb
      Mumia
      Bocian
      Perfumy
      Dinozaur
      Kapelusz
      Pocałunek
      Klaun
      Łazienka
      Mucha
      Pomarańcza
      Teściowa
      Zegarek
      Widelec
      Banan
      Lokomotywa
      Żółw
      Helikopter
      Pomnik
      Brokuł
      Rekin
      Marmolada
      Szafa
      Chrapanie
      Opalenizna
      Parówka
      Bumerang
      Sowa
    `),
  },
  {
    id: "codzienne",
    name: "Na co dzień",
    words: list(`
      Gdzie są moje klucze?
      Podaj mi sól
      Zamknij drzwi
      Jestem głodny jak wilk
      Która jest godzina?
      Wyłącz światło
      Umyj ręce przed obiadem
      Nie mam nic do ubrania
      Kto zjadł ostatni kawałek?
      Spóźnimy się na pociąg
      Zadzwoń do mamy
      Pada deszcz
      Rozładował mi się telefon
      Muszę iść do toalety
      Kup chleb i masło
      Dzień dobry, sąsiedzie
      Poproszę rachunek
      Jakie jest hasło do wi-fi?
      Wynieś śmieci
      Obudź mnie o siódmej
      Boli mnie głowa
      Zaraz wracam
      Zapomniałem portfela
      Chodźmy na spacer
      Co dzisiaj na obiad?
      Zrób mi herbatę
      Masz coś między zębami
      Zgubiłem drugą skarpetkę
      Jutro mam wolne
      Nie słyszę cię
      Możesz mówić głośniej?
      Zaparkowałem na chodniku
      Popraw krawat
      Kocham cię
      Wszystkiego najlepszego
      Idziemy na zakupy
      Nie mogę znaleźć pilota
      Znowu nie ma ciepłej wody
      Posuń się trochę
      Zróbmy sobie zdjęcie
      Kto ostatni w kolejce?
      Ale dzisiaj zimno
      Nastaw pranie
      Zepsuła się winda
      Kawa bez cukru
      Mamy nowych sąsiadów
      Zamówmy pizzę
      Jestem w pracy
      Wracam pierwszym autobusem
      Nie chce mi się wstawać
      Podlej kwiaty w salonie
      Smacznego
      Weź parasol
      Dwa bilety poproszę
      Oddaj mi moją bluzę
      Ciszej, dziecko śpi
      Włącz ogrzewanie
      Mam okropny katar
      Zatankuj do pełna
      Skręć w lewo
      Dobranoc, śpij dobrze
      Muszę iść do fryzjera
      Kto dzisiaj zmywa?
      Ta zupa jest za słona
      Przepraszam za spóźnienie
      Umówiłem się do dentysty
      Napisz, jak dojedziesz
      Pożyczysz mi dwie dychy?
      Zamknąłeś samochód?
      Wieczorem oglądamy film
    `),
  },
  {
    id: "smieszne",
    name: "Głupoty",
    words: list(`
      Babcia tańczy na stole
      Mój pies mówi po francusku
      Wujek zjadł całą choinkę
      Pocałuj żabę w nos
      Mam banana w uchu
      Teściowa jeździ na hulajnodze
      Ośmiornica gra na perkusji
      Ksiądz tańczy disco polo
      Ukradli mi majtki z balkonu
      Dziadek został raperem
      Szef śpi pod biurkiem
      Pingwin prowadzi autobus
      Kot obraził się na tatę
      Wampir boi się dentysty
      Krowa wpadła do basenu
      Śmierdzą ci skarpety
      Zakochałem się w lodówce
      Kosmici porwali sąsiada
      Kup mi różowego słonia
      Żyrafa utknęła w windzie
      Babcia ma tatuaż na plecach
      Połknąłem muchę
      Prezydent zgubił spodnie
      Mam w kieszeni kiełbasę
      Chomik zjadł moją wypłatę
      Tata nosi szpilki mamy
      Wąż pije wodę przez słomkę
      Listonosz ma pelerynę
      Zjadłbym konia z kopytami i siodłem
      Małpa ukradła mi portfel
      Pani od matmy jest ninja
      Wieloryb w wannie
      Kaczka jedzie na nartach
      Smok gotuje bigos
      Policjant boi się pająków
      Mumia zgubiła papier toaletowy
      Moja poduszka chrapie
      Ziemniaki uciekły z garnka
      Pan młody uciekł przez okno
      Ożenił się z odkurzaczem
      Papuga zamówiła pizzę
      Umyłem zęby majonezem
      Zombie biega maraton
      Napoleon jedzie tramwajem
      Hydraulik śpiewa w operze
      Bocian pomylił adres
      Kura zniosła piłkę
      Mój fryzjer jest łysy
      Pirat ma chorobę morską
      Dinozaur w przymierzalni
      Zjedz moje buty
      Bałwan opala się na plaży
      Mam wąsy z bitej śmietany
      Osioł wygrał w szachy
      Rekin prosi o widelec
      Sto pączków na śniadanie
      Mops w stroju baletnicy
      Robot płacze na filmie
      Wróżka zgubiła okulary
      Kangur schował mi telefon
      Ślimak dostał mandat za prędkość
      Czemu masz spodnie na głowie?
      Prosiaczek w pralce
      Całuj mnie, bo zwariuję
      Goryl na weselu
      Biedronka podnosi ciężary
      Wujek Staszek jest modelem
      Klaun uczy matematyki
      Jeż w balonie
      Mamo, kupiłem czołg
    `),
  },
  {
    id: "powiedzenia",
    name: "Powiedzenia",
    words: list(`
      Gdzie kucharek sześć
      Nie ma dymu bez ognia
      Bez pracy nie ma kołaczy
      Raz kozie śmierć
      Mądry Polak po szkodzie
      Czym chata bogata
      Kto rano wstaje
      Bułka z masłem
      Gość w dom, Bóg w dom
      Apetyt rośnie w miarę jedzenia
      Nie chwal dnia przed zachodem słońca
      Stara miłość nie rdzewieje
      Jak pies z kotem
      Trafiła kosa na kamień
      Co dwie głowy, to nie jedna
      Cicha woda brzegi rwie
      Wszędzie dobrze, ale w domu najlepiej
      Prawdziwych przyjaciół poznaje się w biedzie
      Mowa jest srebrem, a milczenie złotem
      Niedaleko pada jabłko od jabłoni
      Darowanemu koniowi w zęby się nie zagląda
      Kłamstwo ma krótkie nogi
      Lepszy wróbel w garści
      Nosił wilk razy kilka
      Nie wszystko złoto, co się świeci
      Ćwiczenie czyni mistrza
      Tonący brzytwy się chwyta
      Bujać w obłokach
      Mieć muchy w nosie
      Spać jak suseł
      Zbijać bąki
      Rzucać grochem o ścianę
      Robić z igły widły
      Trzymaj się ciepło
      Biały kruk
      Lać wodę
      Mucha nie siada
      Palce lizać
      Raz na ruski rok
      Złota rączka
      Czarna owca
      Musztarda po obiedzie
      Masło maślane
      Śpiewać każdy może
      Z deszczu pod rynnę
      Kopnąć w kalendarz
      Mieć węża w kieszeni
      Zrobić kogoś w balona
      Nie mój cyrk, nie moje małpy
      Pierwsze koty za płoty
      Wpaść jak śliwka w kompot
      Dzielić włos na czworo
      Od przybytku głowa nie boli
      Myszy harcują, gdy kota nie czują
      Strach ma wielkie oczy
      Zdrowie na budowie
    `),
  },
  {
    id: "swieta",
    name: "Święta i sylwester",
    words: list(`
      Wesołych świąt
      Podaj barszcz z uszkami
      Karp pływa w wannie
      Święty Mikołaj utknął w kominie
      Kto zjadł pierogi?
      Choinka się przewróciła
      Pierwsza gwiazdka na niebie
      Znowu dostałem skarpety
      Szczęśliwego Nowego Roku
      Podzielmy się opłatkiem
      Renifer ma czerwony nos
      Puste miejsce przy stole
      Otwórz szampana
      Kot zrzucił bombkę
      Dwanaście potraw
      Babcia dokłada bigosu
      Pada śnieg
      Lepimy bałwana
      Prezenty pod choinką
      Ciocia fałszuje kolędy
      Już nic więcej nie zmieszczę
      Makowiec czy sernik?
      Zaplątałem się w lampki
      Kompot z suszu
      Mikołaju, gdzie mój prezent?
      Byłem bardzo grzeczny
      Kolejka po karpia
      Od jutra się odchudzam
      Fajerwerki o północy
      Śledź w śmietanie
      Kupiłeś mi rózgę?
      Pierniki z lukrem
      Zimne ognie
      Wujek przebrał się za Mikołaja
      Zostaw miejsce na deser
      Barszcz na białym obrusie
      Pasterka o północy
      Postanowienie noworoczne
      Zwierzęta mówią ludzkim głosem
      Sanki bez śniegu
    `),
  },
  {
    id: "lamance",
    name: "Łamańce, bardzo trudne",
    words: list(`
      Stół z powyłamywanymi nogami
      W Szczebrzeszynie chrząszcz brzmi w trzcinie
      Król Karol kupił królowej Karolinie korale
      Szedł Sasza suchą szosą
      Czarna krowa w kropki bordo
      Jola lojalna, lojalna Jola
      Czy tata czyta cytaty Tacyta?
      Koszt poczt w Tczewie
      Grzegorz Brzęczyszczykiewicz
      Konstantynopolitańczykowianeczka
      Leży Jerzy na wieży
      Pchła pchłę pchała
      Trzy cytrzystki
      Bezczeszczenie cietrzewia
      Ząb zupa zębowa, dąb zupa dębowa
      Żółta żyrafa w żłobie
      Rewolwerowiec na rowerze
      Chłop pcha pchełkę
      Cesarz czesał włosy cesarzowej
      Spod czeskich strzech szło Czechów trzech
      Dżdżownica w dżdżysty dzień
      Szczoteczka szczeka na szczypiorek
      Lojalny jamnik Jarka
    `),
  },
];
