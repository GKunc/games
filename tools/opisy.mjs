// Opisy gier dla wyszukiwarek i dla osób, które trafiły na stronę gry pierwszy raz.
// Wstawia je do games/<slug>/index.html skrypt tools/strony.mjs, pod ekranem startowym gry.
// W czasie gry opisu nie widać (klasa about w assets/css/game.css).
//
// Są tu tylko gry, których ekran startowy rysuje JavaScript. Pozostałe mają zasady wpisane w HTML.
//   title: tytuł strony w wynikach wyszukiwania (najwyżej ok. 60 znaków)
//   text: akapity, faq: [pytanie, odpowiedź], related: gry w „Zobacz też”
// Bez cudzych nazw handlowych: te są tylko w słowach kluczowych wyszukiwarki w catalog.js.
// Liczby haseł podajemy w przybliżeniu w dół („ponad 700”), żeby nie trzeba było ich poprawiać po każdej zmianie talii.

export const DESCRIPTIONS = {
  quiz: {
    title: "Quiz online ze znajomymi, każdy na swoim telefonie",
    text: [
      "Quiz dla całego towarzystwa: na domówkę, urodziny, wieczór planszówek albo długą podróż. Jedna osoba zakłada pokój, reszta dołącza z listy albo kodem, a pytania pojawiają się u wszystkich w tej samej chwili. Nikt niczego nie instaluje ani nie zakłada konta.",
      "W bazie jest ponad 1100 pytań po polsku w dziesięciu kategoriach, od geografii i historii po film, sport i jedzenie. Do tego każdy może dopisać własne pytania, na przykład o solenizantce albo o wspólnych wakacjach.",
    ],
    faq: [
      ["Ile osób może grać?", "Od dwóch do dwudziestu telefonów. Gdy gości jest więcej, grajcie drużynami: jeden telefon na stolik."],
      ["Czy pytania można pokazać na telewizorze?", "Tak. Laptop albo telewizor z przeglądarką dołącza do pokoju jako wspólny ekran z pytaniami i wynikami."],
      ["Czy da się zrobić quiz o konkretnej osobie?", "Tak. W poczekalni dopisujecie własne pytania, do 60 na jedną grę. Autor na swoje pytanie nie odpowiada, a reszta nie widzi go przed grą."],
    ],
    related: ["szpieg", "kryptonim", "kalambury"],
  },

  kalambury: {
    title: "Kalambury online: hasła po polsku i licznik czasu",
    text: [
      "Kalambury bez wycinania karteczek. Telefon losuje hasło, odmierza czas i liczy punkty, a wy pokazujecie albo rysujecie na kartce. Wystarczy jeden telefon na całe towarzystwo.",
      "Hasła są podzielone na zwierzęta, zawody, czynności, przedmioty, sport i przysłowia. Kategorie wybiera się przed grą, więc dla dzieci można zostawić same zwierzęta, a dorosłym dorzucić przysłowia.",
    ],
    faq: [
      ["Ile osób potrzeba do kalamburów?", "Co najmniej cztery, żeby powstały dwie drużyny po dwie osoby. Drużyn może być do czterech."],
      ["Ile trwa tura?", "30, 45, 60 albo 90 sekund, jak ustawicie przed grą. Tak samo wybiera się liczbę tur."],
      ["Czy hasła się powtarzają?", "Telefon pamięta pokazane hasła i losuje je ponownie dopiero wtedy, gdy przejdziecie całą talię."],
    ],
    related: ["zakazane-slowa", "na-czole", "para-rira-raj"],
  },

  "zakazane-slowa": {
    title: "Zakazane Słowa: gra w opisywanie haseł po polsku",
    text: [
      "Masz opisać hasło swojej drużynie, ale pięciu najprostszych słów nie wolno ci użyć. PLAŻA bez piasku, morza i słońca? Druga drużyna zagląda ci przez ramię i tylko czeka na wpadkę.",
      "W talii jest ponad 700 haseł po polsku, więc starczy na wiele wieczorów. Karty, zegar i punkty są w jednym telefonie, który krąży między drużynami.",
    ],
    faq: [
      ["Co się dzieje, gdy ktoś powie zakazane słowo?", "Drużyna traci punkt. Zakazane są też inne formy tego słowa. Trudne hasło można pominąć bez kary."],
      ["Ile osób może grać?", "Najlepiej od czterech do dwunastu, w dwóch, trzech albo czterech drużynach."],
      ["Czy gra działa bez internetu?", "Tak, po pierwszym otwarciu strona zapisuje się na telefonie i działa także na działce czy w pociągu."],
    ],
    related: ["kalambury", "rewolwer", "na-czole"],
  },

  "na-czole": {
    title: "Na czole: zgadnij, kim jesteś. Gra na telefon",
    text: [
      "Przykładasz telefon do czoła, a drużyna podpowiada, co na nim widać. Zgadłeś? Przechyl telefon w dół i od razu masz następne hasło. Nie wiesz? Przechyl w górę.",
      "Jest ponad 200 haseł po polsku: zwierzęta, jedzenie, zawody, przedmioty, miejsca, sport i postacie, od bohaterów legend po osoby z podręczników historii.",
    ],
    faq: [
      ["Jak wolno podpowiadać?", "Jak chcecie: opisujcie, pokazujcie, nućcie. Nie wolno tylko powiedzieć samego hasła."],
      ["Przechylanie nie działa. Co zrobić?", "Na iPhonie przy pierwszym starcie trzeba zezwolić stronie na dostęp do ruchu telefonu. Zawsze można też oceniać przyciskami pod hasłem."],
      ["Czy trzeba instalować aplikację?", "Nie. Gra działa w przeglądarce, za darmo i bez konta."],
    ],
    related: ["kalambury", "para-rira-raj", "zakazane-slowa"],
  },

  "para-rira-raj": {
    title: "Para Rira Raj: czytanie z ruchu warg w słuchawkach",
    text: [
      "Jedna osoba zakłada słuchawki z muzyką, druga mówi do niej hasło, a ona próbuje je odczytać z ruchu warg. Reszta słyszy obie strony i na tym polega cała zabawa.",
      "Haseł jest ponad 400, od filmowych i codziennych po łamańce dla odważnych. Jest też kategoria na święta i sylwestra. Muzykę gra sam telefon, więc nie trzeba niczego szukać ani włączać.",
    ],
    faq: [
      ["Jakie słuchawki są potrzebne?", "Dowolne, które da się połączyć z telefonem kablem albo przez Bluetooth. Możecie też puścić muzykę z innego telefonu."],
      ["Ile osób może grać?", "Co najmniej cztery, w dwóch drużynach. W każdej turze gra dwójka: jedna osoba mówi, druga zgaduje."],
      ["Czy hasło trzeba powtórzyć słowo w słowo?", "Tak, choć o drobnych pomyłkach decyduje druga drużyna."],
    ],
    related: ["na-czole", "kalambury", "rewolwer"],
  },

  rewolwer: {
    title: "Rewolwer: gra w skojarzenia dla dwóch drużyn i więcej",
    text: [
      "Wszystkie drużyny polują na to samo hasło. Podpowiadający na zmianę mówią po jednym słowie, a każda nieudana próba zabiera z bębenka jeden nabój i jeden punkt. Kto zgadnie wcześniej, zarobi więcej.",
      "Podpowiedzi rywali słyszą wszyscy, więc czasem opłaca się poczekać, aż druga drużyna podsunie brakujące skojarzenie. W grze jest prawie 200 haseł i wystarczy jeden telefon.",
    ],
    faq: [
      ["Jaka podpowiedź jest dozwolona?", "Jedno słowo, bez gestów, bez części hasła i bez słów z tym samym rdzeniem."],
      ["Ile osób może grać?", "Od czterech do dwunastu, podzielonych na drużyny."],
      ["Kto patrzy na ekran?", "Tylko podpowiadający. Siadają razem przy telefonie i widzą to samo hasło."],
    ],
    related: ["zakazane-slowa", "kryptonim", "szubienica"],
  },

  "na-szczyt": {
    title: "Na szczyt: quiz na telewizor i telefony dla znajomych",
    text: [
      "Quiz imprezowy na jeden duży ekran i telefony. Telewizor albo laptop pokazuje pytania, a każdy odpowiada u siebie. Przed pytaniem możecie rzucić komuś kłodę pod nogi: zamrozić mu odpowiedzi, zabłocić telefon albo zasypać go lawiną.",
      "Partia ma dwanaście rund: pytania z kategorii wybranych w głosowaniu, dwa wyzwania na czas i wspinaczkę na górę. Punkty decydują, jak wysoko się zaczyna, ale na szczyt trzeba dojść szybkimi i dobrymi odpowiedziami.",
    ],
    faq: [
      ["Co jest potrzebne do gry?", "Telewizor albo laptop z przeglądarką i od dwóch do ośmiu telefonów z internetem. Nikt niczego nie instaluje ani nie zakłada konta."],
      ["Czy da się grać bez telewizora?", "Wystarczy dowolne urządzenie, które wszyscy widzą, na przykład laptop albo tablet. Ekran nie bierze udziału w grze, ale bez niego partia nie ruszy."],
      ["Ile trwa partia?", "Około piętnastu minut."],
    ],
    related: ["quiz", "szpieg", "kalambury"],
  },

  szpieg: {
    title: "Szpieg: gra imprezowa online na telefony, po polsku",
    text: [
      "Wszyscy dostają na telefon to samo miejsce, tylko jedna osoba widzi, że jest szpiegiem. Zadajecie sobie na głos pytania i próbujecie ją rozpoznać, zanim domyśli się, gdzie jesteście.",
      "W grze jest 30 miejsc, każde z rolami dla graczy i pytaniami pomocniczymi na wypadek, gdy brakuje pomysłu. Runda trwa około dziesięciu minut, więc łatwo zagrać jeszcze jedną.",
    ],
    faq: [
      ["Ile osób potrzeba?", "Od trzech do dziesięciu. Każdy gra na swoim telefonie, bez instalowania i bez konta."],
      ["Czy potrzebny jest prowadzący?", "Nie, ale można go wybrać. Prowadzący nie gra: zna miejsce i szpiega, pilnuje czasu i rozstrzyga remisy."],
      ["Czy szpieg może wygrać, gdy zostanie wykryty?", "Tak. Wskazany szpieg ma jeszcze jedną szansę: może zgadnąć miejsce."],
    ],
    related: ["kosci-klamcy", "kryptonim", "quiz"],
  },

  "kosci-klamcy": {
    title: "Kości kłamcy online: licytacja i blef na telefonach",
    text: [
      "Każdy ma pięć kości i widzi tylko swoje. Licytujecie, ile kości z daną liczbą oczek leży razem na stole, a kto nie wierzy, mówi „Sprawdzam”. Przegrany oddaje jedną kość.",
      "Telefon zastępuje kubek: dotykasz, żeby podejrzeć kości, i zakrywasz, zanim ktoś zajrzy. Nie potrzebujecie prawdziwych kości ani stołu.",
    ],
    faq: [
      ["Ile osób może grać?", "Od dwóch do ośmiu, każdy na swoim telefonie."],
      ["Co znaczą jedynki?", "To jokery i liczą się do każdej liczby oczek. Przed grą można je wyłączyć."],
      ["Czy to hazard?", "Nie. W grze nie ma pieniędzy ani stawek, przegrywa się tylko kości."],
    ],
    related: ["szpieg", "quiz", "statki"],
  },

  kryptonim: {
    title: "Kryptonim: drużynowa gra słowna na telefony",
    text: [
      "Na stole leży 25 słów. Kapitan widzi, które należą do jego drużyny, i podpowiada jednym słowem i liczbą, na przykład „morze 2”. Agenci szukają pasujących kart i starają się ominąć zabójcę.",
      "Każdy gra na swoim telefonie: kapitanowie widzą kolory, agenci tylko słowa. Lista ma ponad 400 polskich słów, w większości takich, które znaczą więcej niż jedno.",
    ],
    faq: [
      ["Ile osób potrzeba?", "Od czterech do dziesięciu, w dwóch drużynach. Każda ma jednego kapitana."],
      ["Kiedy drużyna przegrywa od razu?", "Gdy odkryje kartę zabójcy."],
      ["Czy można grać zdalnie?", "Tak. Telefony łączą się przez internet, więc do rozmowy wystarczy telefon albo komunikator."],
    ],
    related: ["rewolwer", "szpieg", "zakazane-slowa"],
  },

  szubienica: {
    title: "Szubienica online: hasła po polsku albo własne",
    text: [
      "Klasyczna szubienica na jednym ekranie. Telefon losuje hasło z wybranej kategorii albo ktoś z was wpisuje własne, a reszta zgaduje litery.",
      "Hasła są po polsku, z ą, ę i całą resztą: zwierzęta, jedzenie, miejsca, przedmioty, zawody i przysłowia. Do końca rysunku macie dziesięć pomyłek.",
    ],
    faq: [
      ["Czy można grać samemu?", "Tak, wystarczy wylosować hasło."],
      ["Jak wpisać własne hasło, żeby nikt go nie zobaczył?", "Pole jest zakryte jak hasło do konta. Można dodać podpowiedź, na przykład „film”."],
    ],
    related: ["slowko", "literowka", "rewolwer"],
  },

  literowka: {
    title: "Literówka: układanie słów na planszy, po polsku",
    text: [
      "Układasz słowa z siedmiu liter na planszy 15 na 15 pól i krzyżujesz je z tymi, które już leżą. Można grać z komputerem na trzech poziomach albo w kilka osób, każdy na swoim telefonie.",
      "Słowa sprawdza telefon, w słowniku ponad trzech milionów form, więc koniec z kłótniami, czy dane słowo istnieje. Przed zatwierdzeniem widać, ile punktów da ruch.",
    ],
    faq: [
      ["Ile osób może grać?", "Od jednej do czterech. W pojedynkę gra się z komputerem."],
      ["Czy błędne słowo zabiera kolejkę?", "Nie. Gra po prostu nie pozwoli go zatwierdzić."],
      ["Czy da się grać bez internetu?", "Tak, z komputerem. Gra na kilku telefonach potrzebuje połączenia."],
    ],
    related: ["platanina", "ul", "slowko"],
  },

  platanina: {
    title: "Plątanina: szukanie słów w siatce liter na czas",
    text: [
      "Masz siatkę liter i zegar. Łączysz palcem sąsiednie litery, w dowolną stronę i po skosie, i szukasz jak najdłuższych słów. Osiem liter daje dwanaście razy więcej punktów niż trzy.",
      "W kilka osób punktują tylko słowa, których nie znalazł nikt inny, dlatego opłaca się szukać nieoczywistych. Po rundzie widać też wszystko, co przeoczyliście.",
    ],
    faq: [
      ["Czy liczą się odmienione słowa?", "Tak. Punkty daje i „kot”, i „kotami”. Słowo musi mieć co najmniej trzy litery."],
      ["Ile trwa runda?", "Minutę, dwie albo trzy, do wyboru przed grą."],
      ["Ile osób może grać?", "Od jednej do ośmiu, każdy na swoim telefonie."],
    ],
    related: ["literowka", "ul", "slowko"],
  },

  statki: {
    title: "Statki online we dwoje albo z komputerem",
    text: [
      "Statki takie jak na kartce w kratkę, tylko bez kartki. Ustawiasz dziesięć statków i strzelasz na zmianę z przeciwnikiem. Trafienie daje kolejny strzał.",
      "Można grać z komputerem albo we dwoje na dwóch telefonach, także z różnych miejsc. Podczas gry da się do siebie pisać.",
    ],
    faq: [
      ["Jakie statki ustawia każdy gracz?", "Jeden czteromasztowiec, dwa trójmasztowce, trzy dwumasztowce i cztery jednomasztowce."],
      ["Czy statki mogą się stykać?", "Nie, nawet rogami."],
      ["Jak zagrać z kimś na odległość?", "Załóż pokój i wyślij link. Druga osoba otwiera go w przeglądarce i dołącza do gry."],
    ],
    related: ["bitwa", "kosci-klamcy", "czworki"],
  },

  bitwa: {
    title: "Bitwa żuków: turowa strzelanka dla 2–4 osób",
    text: [
      "Drużyny żuków na mapie, która rozpada się od wybuchów. Na zmianę ruszacie się, celujecie z poprawką na wiatr i strzelacie, aż zostanie jedna drużyna.",
      "Jest siedem map i dwadzieścia pięć rodzajów broni i sprzętu. Można grać na jednym urządzeniu albo na kilku telefonach, wtedy także z czatem.",
      "Na mapie stoją beczki i trampoliny, co kilka tur coś się dzieje (trzęsienie ziemi, tornado, deszcz min), a każda mapa kończy się inaczej. Kto oberwie, zbiera furię na jeden superatak, a w trzy i cztery osoby pokonana drużyna wraca jako duch.",
    ],
    faq: [
      ["Ile osób może grać?", "Dwie, trzy albo cztery. Każda ma własną drużynę żuków."],
      ["Czy da się grać na komputerze?", "Tak, klawiaturą i myszą. Na telefonie przyciski są na ekranie, a najwygodniej trzymać go poziomo."],
      ["Czy to gra dla dzieci?", "Raczej dla starszych. Żuki giną w przesadzonych, krwawych scenach."],
    ],
    related: ["rebajly", "statki", "nokaut"],
  },

  rebajly: {
    title: "Rębajły: pojedynek rycerzy dla dwóch osób",
    text: [
      "Dwaj rycerze na pomoście i po trzy ruchy planowane w tajemnicy. Potem wszystko dzieje się naraz i okazuje się, kto kogo przejrzał, a kto stracił rękę.",
      "Można grać na dwóch telefonach albo na jednym urządzeniu. Liczy się przewidywanie, a nie refleks: tarcza chroni głowę i ręce, skok omija ciosy w nogi.",
    ],
    faq: [
      ["Ile trwa pojedynek?", "Około dziesięciu minut."],
      ["Czy to gra dla dzieci?", "Nie. Jest rysunkowa i żartobliwa, ale leje się krew i odpadają kończyny."],
      ["Czy można przegrać bez ciosu?", "Tak. Pod pomostem czekają krokodyle, kolce albo lawa, a od trzeciej tury deski odpadają od brzegów."],
    ],
    related: ["nokaut", "bitwa", "statki"],
  },

  nokaut: {
    title: "Nokaut: bijatyka 3D w przeglądarce, bez instalacji",
    text: [
      "Sześcioro zawodników, pięć aren i cztery przyciski: dwa na pięści, dwa na nogi. Ciosy łączą się w serie, a podbitego przeciwnika można dobić, zanim spadnie.",
      "Jest turniej, walka z komputerem, trening i pojedynek we dwoje na jednym urządzeniu. Cała gra waży mniej niż jedno zdjęcie z telefonu, więc szybko się otwiera.",
    ],
    faq: [
      ["Czy działa na telefonie?", "Tak, przyciski są wtedy na ekranie. Na komputerze gra się klawiaturą albo padem."],
      ["Czego wymaga gra?", "Przeglądarki z WebGL 2, czyli aktualnego Chrome, Firefoksa, Edge albo Safari."],
      ["Czy można grać we dwoje?", "Tak, na jednym urządzeniu. Gry przez internet tu nie ma."],
    ],
    related: ["rebajly", "bitwa", "statki"],
  },

  "gluchy-rysunek": {
    title: "Głuchy rysunek: głuchy telefon z rysowaniem, online",
    text: [
      "Głuchy telefon, tylko że co drugie ogniwo to rysunek. Ania pisze: „Pingwin naprawia pralkę”. Bartek to rysuje, Celina widzi już tylko rysunek i opisuje, co na nim jest, a Darek rysuje jej opis. Po kilku takich krokach z pingwina zostaje ksiądz przy kuchence.",
      "Każda osoba gra na swoim telefonie i ma w ręku inny łańcuch, więc nikt nie czeka na swoją kolej. W finale łańcuchy odtwarzają się wszystkim naraz, kreska po kresce. Kto nie ma pomysłu na początek, losuje jedno z ponad 150 gotowych zdań.",
    ],
    faq: [
      ["Ile osób może grać?", "Od czterech do dziesięciu, każda ze swoim telefonem. Im więcej osób, tym dłuższe łańcuchy."],
      ["Czy trzeba umieć rysować?", "Nie. Najlepsze łańcuchy powstają wtedy, gdy nikt nie umie."],
      ["Co się dzieje, gdy ktoś nie zdąży?", "Dalej idzie to, co jest na ekranie, a jeśli nie ma nic, pusta kartka. Uśpiony telefon nie zatrzymuje gry."],
    ],
    related: ["kalambury", "na-skali", "quiz"],
  },

  "panstwa-miasta": {
    title: "Państwa-miasta online na kilka telefonów, z punktacją",
    text: [
      "Gra z zeszytów w kratkę, tylko bez zeszytów. Telefon losuje literę, a każda osoba wpisuje u siebie państwo, miasto, rzekę i resztę kategorii. Punkty dodają się same.",
      "Do wyboru jest prawie trzydzieści kategorii, a własne można dopisać, na przykład „wymówka na spóźnienie”. Sporne odpowiedzi rozstrzyga głosowanie, więc nie trzeba się kłócić, czy Kopydłowo to miasto. Chociaż można.",
    ],
    faq: [
      ["Jak liczą się punkty?", "15 punktów za jedyną odpowiedź w kategorii, 10 za taką, której nie ma nikt inny, i 5 za powtórzoną."],
      ["Ile trwa runda?", "Od minuty do trzech, jak ustawicie. Kto wypełni wszystko, może nacisnąć „Stop” i zostawić reszcie 10 sekund."],
      ["Czy telefon sprawdza, czy odpowiedź jest prawdziwa?", "Nie, sprawdza tylko pierwszą literę. O reszcie decydujecie wy: na każdą odpowiedź można zgłosić sprzeciw."],
    ],
    related: ["literowka", "quiz", "platanina"],
  },

  "tajne-misje": {
    title: "Tajne misje: gra integracyjna w tle na wesele i imprezę",
    text: [
      "Gra, która toczy się obok imprezy. Telefon losuje każdej osobie cel i zadanie, na przykład skłonić kogoś do pokazania zdjęcia z wakacji. W tym samym czasie ktoś inny próbuje podejść ciebie i nie wiadomo kto.",
      "Nadaje się na wesele, urodziny, wyjazd integracyjny albo długi weekend. Misji jest ponad 100, wszystkie da się wykonać w zwykłej rozmowie. Nikt nie odpada, a spóźnieni dołączają w dowolnej chwili.",
    ],
    faq: [
      ["Ile osób może grać?", "Od czterech do dwudziestu. Każda potrzebuje telefonu, ale tylko na chwilę."],
      ["Skąd wiadomo, że misja się udała?", "Złapana osoba podaje swój czterocyfrowy kod, a ty wpisujesz go u siebie. Potem obie osoby dostają nowe zadania."],
      ["Jak długo trwa gra?", "Tyle, ile impreza. Można ustawić godzinę końca albo zakończyć grę ręcznie."],
    ],
    related: ["szpieg", "gluchy-rysunek", "quiz"],
  },

  "na-skali": {
    title: "Na skali: gra w skojarzenia dla dwóch drużyn",
    text: [
      "Między „zimne” a „gorące” jest ukryty punkt. Jedna osoba go widzi i ma podać jedno hasło, które leży dokładnie w tym miejscu. Letnia herbata? Piasek w lipcu? Drużyna przesuwa wskazówkę i kłóci się, co autor miał na myśli.",
      "Skal jest 140, od „zimne i gorące” po „przereklamowane i niedoceniane”, a wskazówkę widać na wszystkich telefonach naraz. Gra się na głos, w jednym pokoju albo w czasie rozmowy wideo.",
    ],
    faq: [
      ["Ile osób może grać?", "Najlepiej od czterech do dwunastu, w dwóch drużynach po co najmniej dwie osoby."],
      ["Co robi druga drużyna?", "Obstawia, czy cel leży na lewo, czy na prawo od wskazówki, i może zdobyć punkt w cudzej rundzie."],
      ["Ile to trwa?", "Około dwudziestu minut. Gra się do dziesięciu punktów."],
    ],
    related: ["rewolwer", "kryptonim", "gluchy-rysunek"],
  },

  kreski: {
    title: "Kreski: gra na telewizor, a telefony to pady",
    text: [
      "Na telewizorze albo laptopie jest arena, a na niej do ośmiu kresek, które bez przerwy rosną. Telefon ma tylko dwa przyciski: w lewo i w prawo. Kto wjedzie w ścianę, w cudzą albo we własną kreskę, odpada.",
      "Runda trwa kilkanaście sekund, więc nikt długo nie czeka. Za każdą osobę, którą się przetrwa, jest punkt. We dwoje, w trzy albo cztery osoby można też grać na jednej klawiaturze, bez telefonów i bez internetu.",
    ],
    faq: [
      ["Co jest potrzebne?", "Telewizor z przeglądarką, laptop albo tablet jako wspólny ekran i po jednym telefonie na osobę. Telefony dołączają kodem QR."],
      ["Czy trzeba coś instalować?", "Nie. Wszystko działa w przeglądarce, na telefonach i na ekranie."],
      ["Co, jeśli sterowanie się spóźnia?", "Przed grą można sprawdzić opóźnienie i wybrać spokojniejsze tempo. Najlepiej, żeby telefony i ekran miały dobre Wi-Fi."],
    ],
    related: ["na-szczyt", "bitwa", "waz"],
  },

  rozbrajanie: {
    title: "Rozbrajanie: kooperacyjna gra w rozbrajanie bomby",
    text: [
      "Saper widzi bombę: kable, dziwne symbole, migające światła. Reszta, czyli centrala, ma instrukcję, ale nie widzi bomby. Zostało pięć minut, a jedyne, co wolno, to rozmawiać.",
      "Każda osoba w centrali dostaje inne strony instrukcji, więc trzeba słuchać siebie nawzajem. Bomba i instrukcja są za każdym razem inne, więc nie da się nauczyć rozwiązań na pamięć. Gra działa też na odległość, w czasie rozmowy telefonicznej albo wideo.",
    ],
    faq: [
      ["Ile osób może grać?", "Od dwóch do sześciu. Już we dwoje jest nerwowo."],
      ["Ile błędów można zrobić?", "Dwa. Trzeci kończy grę wybuchem."],
      ["Czy są poziomy trudności?", "Tak, trzy: od trzech modułów w bombie do sześciu. Czasu jest zawsze tyle samo."],
    ],
    related: ["szpieg", "saper", "szyfr"],
  },

  pierogarnia: {
    title: "Pierogarnia: gra planszowa online o zbieraniu kart",
    text: [
      "Prowadzicie konkurencyjne pierogarnie. Zbierasz składniki, kupujesz za nie przepisy, a każdy kupiony przepis obniża cenę następnych. Na początku nie stać cię na nic, a pod koniec bierzesz najlepsze dania prawie za darmo.",
      "Zasady mieszczą się w kilku zdaniach, a decyzji nie brakuje: zbierać na drogi przepis, podebrać komuś tani czy ściągnąć do lokalu wymagających gości? Karty, żetony i liczenie są po stronie telefonów.",
    ],
    faq: [
      ["Ile osób może grać i jak długo?", "Od dwóch do czterech osób, około pół godziny."],
      ["Kiedy kończy się gra?", "Gdy ktoś zdobędzie 15 gwiazdek, dogrywacie rundę, żeby każda osoba miała tyle samo tur."],
      ["Czy trzeba mieć planszę?", "Nie. Stół widać na każdym telefonie, a laptop albo telewizor może go pokazywać wszystkim."],
    ],
    related: ["literowka", "kosci-klamcy", "bitwa"],
  },

  sudoku: {
    title: "Sudoku online po polsku, cztery poziomy trudności",
    text: [
      "Sudoku na cztery poziomy trudności, z notatkami, podpowiedziami i cofaniem. Gra zapisuje się sama, więc można ją przerwać i wrócić do niej później.",
      "Po pierwszym otwarciu działa także bez internetu. Nie ma konta ani ograniczenia liczby plansz.",
    ],
    faq: [
      ["Czy da się grać na klawiaturze?", "Tak. Strzałki przesuwają zaznaczenie, cyfry wpisują, a Shift z cyfrą dodaje notatkę."],
      ["Czy podpowiedź psuje rekord?", "Tak, rekord liczy się tylko bez podpowiedzi."],
    ],
    related: ["obrazki", "saper", "2048"],
  },

  saper: {
    title: "Saper online: klasyczna gra na telefon i komputer",
    text: [
      "Odkrywasz pola i omijasz miny, kierując się liczbami. Na telefonie flagę stawia się przytrzymaniem palca, na komputerze prawym przyciskiem myszy.",
      "Są trzy poziomy trudności i rekordy czasu dla każdego z nich. Gra działa też bez internetu.",
    ],
    faq: [
      ["Czy można trafić na minę pierwszym ruchem?", "Nie, pierwsze odkryte pole jest zawsze bezpieczne."],
      ["Jak szybciej odkrywać pola?", "Dotknij odkrytej liczby, gdy stoi przy niej już tyle flag, ile pokazuje. Reszta sąsiadów odkryje się naraz."],
    ],
    related: ["sudoku", "obrazki", "2048"],
  },
};
