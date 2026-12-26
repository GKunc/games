// Własna lista haseł do Para Rira Raj, po jednym w linii.
// Każde hasło ma co najmniej pięć słów. Nie musi mieć sensu, im głupsze, tym lepiej.
// Najlepiej widać na ustach P, B, M, F, W, O i U. Głoski K, G i H powstają w głębi ust,
// więc hasła, w których jest ich dużo, są trudne.

const list = (text) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

export const CATEGORIES = [
  {
    // Id po dawnej kategorii „Jedno słowo”, żeby zapisane na telefonach ustawienia i gry dalej działały.
    id: "slowa",
    name: "Bajki i filmy",
    words: list(`
      Mam buty od kota ze Shreka
      Shrek wyrzucił mnie ze swojego bagna
      Osioł ze Shreka gada przez sen
      Pożyczyłem pelerynę od Batmana na wesele
      Batman wozi ziemniaki swoim batmobilem
      Spiderman przykleił się do sufitu w łazience
      Elsa zamroziła mi całą zupę pomidorową
      Olaf zjadł swój nos na śniadanie
      Kubuś Puchatek wyjadł mi miód z lodówki
      Prosiaczek boi się własnych uszu
      Tygrysek skacze po mojej nowej kanapie
      Kłapouchy zgubił ogon w autobusie
      Harry Potter lata na moim mopie
      Voldemort nie ma nosa do interesów
      Hagrid nie mieści się w maluchu
      Gandalf nie przepuścił mnie w kolejce
      Gollum ukradł mi pierścionek z komunii
      Frodo poszedł boso po bułki
      Darth Vader jest moim wujkiem
      Mistrz Yoda parkuje lepiej od ciebie
      Chewbacca był wczoraj u fryzjera
      Smerfy pomalowały mi łazienkę na niebiesko
      Gargamel ugotował bigos ze smerfów
      Papa Smerf pożyczył moją maszynkę do golenia
      Muminek utknął w naszej wannie
      Mała Mi ugryzła pana listonosza
      Buka usiadła mi na torcie
      Reksio zakopał pilota w ogródku
      Bolek i Lolek rozbili mi namiot
      Pszczółka Maja wpadła mi do piwa
      Miś Uszatek usiadł na moich okularach
      Koziołek Matołek szuka Pacanowa w telefonie
      Krecik wykopał basen pod blokiem
      Wilk goni zająca po Biedronce
      Kopciuszek zgubił kalosz na dyskotece
      Śpiąca Królewna znowu zaspała do pracy
      Królewna Śnieżka ma alergię na jabłka
      Siedmiu krasnoludków śpi w mojej szafie
      Czerwony Kapturek zamówił babci pizzę
      Wilk przebrał się za moją babcię
      Trzy świnki wzięły kredyt na dom
      Jaś i Małgosia zjedli nam płot
      Pinokio kłamie i dłubie w nosie
      Roszpunka zatkała włosami całą wannę
      Mała Syrenka nie umie pływać pieskiem
      Aladyn zgubił dywan na lotnisku
      Dżin z lampy spełnia tylko głupie życzenia
      Piotruś Pan nadal mieszka z mamą
      Król Lew ma łupież na grzywie
      Timon i Pumba wyjedli wszystkie robaki
      Nemo pomylił morze z moją zupą
      King Kong wspina się na Pałac Kultury
      Godzilla podeptała mi grządkę z marchewką
      Titanic zatonął mi w wannie
      Kevin znowu został sam w domu
      Grinch ukradł mi rower i skarpetki
      Rambo boi się małych pająków
      Rocky przegrał walkę z pierogami
      James Bond popija rosół z kubka
      Indiana Jones zgubił kapelusz w tramwaju
      Minionki zjadły mi wszystkie banany
      SpongeBob pozmywał u nas wszystkie naczynia
      Scooby Doo zjadł kanapkę z duchem
      Tom i Jerry demolują nam kuchnię
      Królik Bugs mieszka pod naszym balkonem
      Pikachu ładuje mi telefon za darmo
      Barbie i Ken kupili mieszkanie w Pcimiu
      Zorro wyciął mi dziurę w spodniach
      Robin Hood zabrał mi pół kanapki
      Obeliks wpadł do garnka z żurkiem
      Asterix podbija Rzym na hulajnodze
      Wiedźmin szuka pracy w zoo
      Pan Kleks połknął mój długopis
      Drakula pije tylko sok pomidorowy
      Terminator obiecał, że wróci na obiad
    `),
  },
  {
    id: "codzienne",
    name: "Na co dzień",
    words: list(`
      Gdzie znowu są moje klucze?
      Podaj mi sól i pieprz
      Zamknij drzwi, bo strasznie wieje
      Jestem głodny jak stado wilków
      Wyłącz światło i chodź spać
      Umyj ręce, zanim siądziesz do obiadu
      Nie mam nic do ubrania
      Kto zjadł ostatni kawałek ciasta?
      Przez ciebie spóźnimy się na pociąg
      Zadzwoń do mamy, bo się martwi
      Znowu pada, a pranie wisi na balkonie
      Rozładował mi się telefon w autobusie
      Muszę natychmiast iść do toalety
      Kup chleb, masło i dziesięć bułek
      Dzień dobry, sąsiedzie, ładna dziś pogoda
      Poproszę rachunek i pudełko na wynos
      Jakie jest hasło do wi-fi?
      Wynieś śmieci, zanim same wyjdą
      Obudź mnie jutro o siódmej
      Boli mnie głowa od tej muzyki
      Zaraz wracam, nie jedzcie beze mnie
      Zapomniałem portfela, możesz za mnie zapłacić?
      Chodźmy na spacer, póki nie pada
      Co dzisiaj mamy na obiad?
      Zrób mi herbatę z miodem i cytryną
      Masz coś zielonego między zębami
      Pralka znowu zjadła mi skarpetkę
      Jutro mam wolne i nie wstaję
      Nic nie słyszę, mów do mnie głośniej
      Ktoś zaparkował na moim miejscu
      Popraw krawat, bo wyglądasz jak wujek
      Kocham cię, ale oddaj mi kołdrę
      Wszystkiego najlepszego z okazji urodzin
      Idziemy tylko po mleko i bułki
      Nie mogę znaleźć pilota od telewizora
      Znowu nie ma ciepłej wody
      Posuń się, bo spadnę z łóżka
      Zróbmy sobie zdjęcie całą rodziną
      Kto z państwa jest ostatni w kolejce?
      Ale dzisiaj zimno, załóż czapkę
      Nastaw pranie i rozwieś ręczniki
      Zepsuła się winda, a mieszkam na dziesiątym
      Poproszę dużą kawę bez cukru
      Nowi sąsiedzi wiercą w niedzielę rano
      Zamówmy pizzę, nie chce mi się gotować
      Jestem w pracy, oddzwonię po południu
      Wracam do domu pierwszym autobusem
      Nie chce mi się dzisiaj wstawać
      Podlej kwiaty, jak mnie nie będzie
      Weź parasol, bo zapowiadali burzę
      Poproszę dwa bilety na ostatni seans
      Oddaj mi moją ulubioną bluzę
      Ciszej, bo obudzisz mi dziecko
      Włącz ogrzewanie, bo zamarzły mi stopy
      Mam okropny katar i bolą mnie uszy
      Zatankuj do pełna i umyj szyby
      Skręć w lewo za tym kościołem
      Dobranoc, śpij dobrze i nie chrap
      Muszę pilnie iść do fryzjera
      Kto dzisiaj zmywa po obiedzie?
      Ta zupa jest strasznie słona
      Przepraszam za spóźnienie, uciekł mi tramwaj
      Umówiłem się do dentysty na piątek
      Napisz mi, jak dojedziesz do domu
      Pożyczysz mi dwie dychy do piątku?
      Zamknąłeś samochód czy mam sprawdzić?
      Wieczorem oglądamy film pod kocem
      Nie pamiętam, po co tu przyszedłem
      Od poniedziałku przechodzę na dietę
      Mamo, gdzie są moje spodnie?
      Twoja paczka jest już w paczkomacie
      Zrobiłem listę zakupów i jej zapomniałem
      Babcia pyta, czy na pewno zjadłeś
      Nie wchodź w butach na dywan
      Mam pięć minut na prysznic i śniadanie
      Kto wypił moją kawę z mlekiem?
    `),
  },
  {
    id: "smieszne",
    name: "Głupoty",
    words: list(`
      Babcia tańczy na stole w kaloszach
      Mój pies mówi płynnie po francusku
      Wujek zjadł całą choinkę z bombkami
      Pocałuj żabę w nos na szczęście
      Mam banana w lewym uchu
      Teściowa jeździ na hulajnodze po kuchni
      Ośmiornica gra na ośmiu bębnach naraz
      Ksiądz tańczy disco polo na plebanii
      Wiatr porwał mi majtki z balkonu
      Dziadek został raperem i kupił łańcuch
      Szef śpi pod biurkiem z misiem
      Pingwin prowadzi autobus do Zakopanego
      Kot obraził się na cały blok
      Wampir boi się wizyty u dentysty
      Krowa skoczyła do basenu na bombę
      Twoje skarpety same chodzą po domu
      Zakochałem się w lodówce od pierwszego wejrzenia
      Kosmici porwali sąsiada i szybko oddali
      Kup mi różowego słonia na raty
      Żyrafa nie mieści się w windzie
      Babcia ma tatuaż z wielkim smokiem
      Połknąłem muchę i teraz bzyczę
      Prezydent zgubił spodnie na spacerze
      Mam w kieszeni ciepłą kiełbasę
      Chomik zjadł mi całą wypłatę
      Tata poszedł do pracy w szpilkach
      Wąż pije wodę przez słomkę
      Listonosz lata z paczkami w pelerynie
      Zjadłbym konia z kopytami i siodłem
      Małpa ukradła mi portfel i banana
      Pani od matmy jest tajnym ninja
      Wieloryb wypił nam wodę z wanny
      Kaczka jedzie na nartach bez kijków
      Smok gotuje bigos własnym oddechem
      Policjant boi się małych kotków
      Mumii zabrakło dziś papieru toaletowego
      Moja poduszka chrapie głośniej ode mnie
      Ziemniaki uciekły z garnka przez okno
      Pan młody uciekł na osiołku
      Mój wujek ożenił się z odkurzaczem
      Papuga zamówiła pizzę na mój adres
      Umyłem zęby majonezem zamiast pastą
      Zombie biega maraton, ale bardzo powoli
      Napoleon jedzie tramwajem bez biletu
      Hydraulik śpiewa w naszej rurze
      Bocian pomylił adres i przyniósł pizzę
      Kura zniosła mi piłkę do nogi
      Mój fryzjer jest łysy jak kolano
      Pirat ma chorobę morską w wannie
      Dinozaur nie mieści się w przymierzalni
      Zjedz moje buty, są z czekolady
      Bałwan opala się na plaży
      Mam wąsy z bitej śmietany
      Osioł wygrał ze mną w szachy
      Rekin prosi o widelec i serwetkę
      Zjadłem sto pączków i poproszę deser
      Mops tańczy w stroju baletnicy
      Robot płacze na filmie o tosterach
      Wróżka zgubiła okulary i nic nie widzi
      Kangur schował mi telefon do kieszeni
      Ślimak dostał mandat za szybką jazdę
      Czemu masz spodnie na głowie?
      Prosiak wygrał konkurs piękności w Radomiu
      Goryl zatańczył z panną młodą
      Biedronka podnosi ciężary na siłowni
      Wujek Staszek jest modelem od kapeluszy
      Klaun uczy mojego brata matematyki
      Jeż nie powinien siadać na balonie
      Mamo, kupiłem czołg na wyprzedaży
      Mam spodnie z firanki po babci
      Zupa pomidorowa patrzy na mnie krzywo
      Mój sweter gryzie, szczeka i warczy
      Zamiast samochodu kupiłem trzy kozy
      Sąsiad hoduje w piwnicy małe chmury
      Popcorn wybuchł mi w plecaku
      Moja ciocia pływa w rosole
      Foka pracuje u nas w recepcji
      Zgubiłem brodę w lesie pod Poznaniem
      Pomidor udaje, że jest strażakiem
      Budzik się obraził i nie dzwoni
      Mój plecak jest pełen parówek
      Dwie lewe nogi tańczą najlepiej
      Pożyczyłem zęby od swojego dziadka
      Wielbłąd pije kawę z moim szefem
      Łabędź pobił mnie bułką w parku
      Ufo wylądowało na dachu Biedronki
      Babcia wygrała turniej w piłkarzyki
      Mam w domu pokój dla ziemniaka
      Mój kapelusz ma własny kapelusz
      Pies sąsiada zapisał się na jogę
      Kupiłem w kiosku bilet na Marsa
      Kopałem dołek i wyszedłem w Australii
      Nie dotykaj, to jest mój ser
      Mój ogórek ma dzisiaj urodziny
      Ubrałem psa w garnitur na wesele
      Lody z kiełbasą to mój pomysł
      Bobry zbudowały nam balkon z patyków
      Kurczak przebiegł maraton i się spocił
      Moje kapcie pojechały nad morze beze mnie
      Piję herbatę tylko z kalosza
      Owca robi na drutach sweter dla pasterza
      Dentysta zapłacił mi w cukierkach
      Nie siadaj tam, to kaktus
      Mrówki wyniosły mi z domu telewizor
      Moja żaba nie lubi poniedziałków
      Obiad był pyszny, zjadłem też obrus
      Połóż tego pieroga i odejdź powoli
      Wypadł mi ząb prosto do piwa
      Muchomor zaprosił mnie na obiad
      W moim bucie mieszka mała mysz
      Fotel połknął pilota i dwie ciocie
      Wujek parkuje traktor w salonie
      Śpiewam pod prysznicem, a prysznic płacze
      Gdzie kucharek sześć, tam jest pizza
      Kto rano wstaje, ten chodzi niewyspany
      Bez pracy nie ma wolnej soboty
      Mucha nie siada, bo nie ma krzesła
      Lepszy pączek w garści niż sałata na talerzu
      Nie mój cyrk, ale małpy fajne
    `),
  },
  {
    id: "powiedzenia",
    name: "Powiedzenia",
    words: list(`
      Gdzie kucharek sześć, tam nie ma co jeść
      Nie ma dymu bez ognia
      Bez pracy nie ma kołaczy
      Czym chata bogata, tym rada
      Kto rano wstaje, temu Pan Bóg daje
      Gość w dom, Bóg w dom
      Apetyt rośnie w miarę jedzenia
      Nie chwal dnia przed zachodem słońca
      Co dwie głowy, to nie jedna
      Wszędzie dobrze, ale w domu najlepiej
      Prawdziwych przyjaciół poznaje się w biedzie
      Mowa jest srebrem, a milczenie złotem
      Niedaleko pada jabłko od jabłoni
      Darowanemu koniowi w zęby się nie zagląda
      Lepszy wróbel w garści niż gołąb na dachu
      Nosił wilk razy kilka, ponieśli i wilka
      Nie wszystko złoto, co się świeci
      Śpiewać każdy może, trochę lepiej lub trochę gorzej
      Wpaść jak śliwka w kompot
      Nie mój cyrk, nie moje małpy
      Od przybytku głowa nie boli
      Myszy harcują, gdy kota nie czują
      Wstać z łóżka lewą nogą
      Łapać dwie sroki za ogon
      Nie kupuj kota w worku
      Nie rób z igły wideł
      Nie wywołuj wilka z lasu
      Nie dziel skóry na niedźwiedziu
      Nie czyń drugiemu, co tobie niemiłe
      Nie ucz ojca dzieci robić
      Nie zasypiaj gruszek w popiele
      Nie od razu Kraków zbudowano
      Kto pod kim dołki kopie, sam w nie wpada
      Kto się czubi, ten się lubi
      Kto nie ryzykuje, ten nie pije szampana
      Gdzie diabeł nie może, tam babę pośle
      Jak sobie pościelesz, tak się wyśpisz
      Jak Kuba Bogu, tak Bóg Kubie
      Jak cię widzą, tak cię piszą
      Jak nie drzwiami, to oknem
      Jedna jaskółka wiosny nie czyni
      Łyżka dziegciu w beczce miodu
      Potrzebny jak dziura w moście
      Pasuje jak pięść do nosa
      Pasuje jak wół do karety
      Wyrwał się jak filip z konopi
      Spadł mi kamień z serca
      Mam to w małym palcu
      Wszystkie drogi prowadzą do Rzymu
      Co ma wisieć, nie utonie
      Co nagle, to po diable
      Czego oczy nie widzą, tego sercu nie żal
      Baba z wozu, koniom lżej
      Dzieci i ryby głosu nie mają
      Grosz do grosza, a będzie kokosza
      Kruk krukowi oka nie wykole
      Na bezrybiu i rak ryba
      Uderz w stół, a nożyce się odezwą
      W zdrowym ciele zdrowy duch
      Kwiecień plecień, bo przeplata trochę zimy, trochę lata
      Zamienił stryjek siekierkę na kijek
      Z rodziną najlepiej wychodzi się na zdjęciu
      Zjeść z kimś beczkę soli
      Gdyby kózka nie skakała, toby nóżki nie złamała
      Uciekaj tam, gdzie pieprz rośnie
      Siedzieć cicho jak mysz pod miotłą
      Czuć się jak ryba w wodzie
      Żyją jak pies z kotem
      Szukać igły w stogu siana
      Z dużej chmury mały deszcz
      Z próżnego i Salomon nie naleje
      Obiecanki cacanki, a głupiemu radość
      Robić dobrą minę do złej gry
    `),
  },
  {
    id: "swieta",
    name: "Święta i sylwester",
    words: list(`
      Wesołych świąt dla całej rodziny
      Podaj mi barszcz z uszkami
      Karp pływa nam w wannie
      Święty Mikołaj utknął w kominie
      Kto zjadł wszystkie pierogi z kapustą?
      Choinka przewróciła się na wujka
      Widzę pierwszą gwiazdkę na niebie
      Znowu dostałem pod choinkę skarpety
      Szczęśliwego Nowego Roku, kochani sąsiedzi
      Podzielmy się opłatkiem, zanim wystygnie barszcz
      Renifer ma czerwony nos od mrozu
      Puste miejsce przy stole zajął kot
      Otwórz szampana, ale nie w babcię
      Kot zrzucił dziś dwanaście bombek
      Zjadłem dwanaście potraw i poproszę dokładkę
      Babcia znowu dokłada mi bigosu
      Nareszcie pada śnieg na święta
      Ulepiliśmy bałwana podobnego do taty
      Pies rozpakował prezenty pod choinką
      Ciocia głośno fałszuje wszystkie kolędy
      Już nic więcej nie zmieszczę
      Wolisz makowiec czy sernik babci?
      Zaplątałem się w lampki na choinkę
      Kompot z suszu smakuje jak ognisko
      Mikołaju, gdzie jest mój prezent?
      Byłem w tym roku bardzo grzeczny
      Dwie godziny stałem w kolejce po karpia
      Od jutra naprawdę się odchudzam
      O północy oglądamy fajerwerki z balkonu
      Śledź w śmietanie puścił do mnie oko
      Mikołaj przyniósł wujkowi wielką rózgę
      Pierniki z lukrem zniknęły przed świętami
      Nie podpalaj obrusu zimnymi ogniami
      Wujek przebrał się za Świętego Mikołaja
      Zostaw trochę miejsca na deser
      Barszcz wylał się na biały obrus
      Zasnąłem na pasterce i chrapałem
      Moje postanowienie wytrzymało do drugiego stycznia
      W Wigilię pies wreszcie coś powiedział
      Jeździmy na sankach po błocie
      Elfy zastrajkowały i chcą podwyżki
      Renifery zaparkowały na naszym dachu
      Mikołaj ma brodę z waty cukrowej
      Kevin znowu leci w telewizji
      Bałwan prosi o nową marchewkę
      Karp uciekł przez okno do rzeki
      Mikołaj zjadł ciastka i wypił mleko
      Pod jemiołą stoi tylko wujek Marek
      Kupiłem sobie prezent i się ucieszyłem
      Mama mówi, że prezentów nie będzie
      Dziadek zasnął w sałatce jarzynowej
      Sałatka jarzynowa starczy nam do Wielkanocy
      Zjedliśmy choinkę, bo była z czekolady
      Pękły mi spodnie przy drugim daniu
      W sylwestra tańczę tylko z miotłą
      Szampan wystrzelił prosto w żyrandol
      Kto schował opłatek do zamrażarki?
      Śpiewajmy kolędy, dopóki sąsiad nie puka
      Babcia zrobiła pierogi dla całego wojska
      Zapomnieliśmy kupić prezent dla teściowej
    `),
  },
  {
    id: "lamance",
    name: "Łamańce, bardzo trudne",
    words: list(`
      Stół z powyłamywanymi nogami stoi krzywo
      W Szczebrzeszynie chrząszcz brzmi w trzcinie
      Król Karol kupił królowej Karolinie korale
      Szedł Sasza suchą szosą, bo gdy susza, szosa sucha
      W czasie suszy szosa sucha
      Czarna krowa w kropki bordo
      Jola lojalna i Jola nielojalna
      Czy tata czyta cytaty Tacyta?
      Koszt poczt w Tczewie rośnie
      Grzegorz Brzęczyszczykiewicz mieszka w Chrząszczyżewoszycach
      Konstantynopolitańczykowianeczka poprosiła o kluseczki z makiem
      Wyindywidualizowaliśmy się z rozentuzjazmowanego tłumu
      Leży Jerzy na wieży i nie wierzy
      Pchła pchłę pchała, pchła przez pchłę płakała
      Trzy cytrzystki grały na cytrze
      Cietrzew trzepocze skrzydłami w trzcinie
      Ząb zupa zębowa, dąb zupa dębowa
      Żółta żyrafa żuje żelki w żłobie
      Rozrewolwerowany rewolwerowiec jedzie na rowerze
      Chłop pcha pchełkę pod górkę
      Cesarz czesał cesarzową, cesarzowa czesała cesarza
      Spod czeskich strzech szło Czechów trzech
      W dżdżysty dzień dżdżownica zdejmuje dżinsy
      Szczoteczka szczeka na szczypiorek w szczawiu
      Lojalny jamnik Jarka je jajka
      Nie pieprz, Pietrze, pieprzem wieprza
      Matka tka i tatka tka
      Kurkiem kranu kręci kruk, kroplą tranu brudząc bruk
      Bzyczy bzyg znad Bzury zbzikowane bzdury
      Turlał goryl po Urlach kolorowe korale
      Przeleciały trzy pstre przepiórzyce przez trzy pstre kamienice
      Sześć szczurów szeleści w szafie Szymona
      Czterech szczerbatych strażaków szuka szczoteczki
      Żuk żółwiowi żuje żółty żakiet
      Szczwany szczygieł szczypie szczupłego szczeniaka
      Gżegżółka i piegża grzebią w grzędzie
      Trzej jeźdźcy jedzą jajka w jeżynach
      Paweł popchnął Piotra pod pralkę
      Pójdźże, kiń tę chmurność w głąb flaszy
    `),
  },
];
