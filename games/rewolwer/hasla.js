// Własna lista haseł do Rewolweru: pojedyncze słowa, do których łatwo o skojarzenia.

export const WORDS = `
Księżyc Słońce Gwiazda Tęcza Burza Śnieg Lód Mgła Wiatr Deszcz
Morze Rzeka Góra Wyspa Pustynia Las Jezioro Wodospad Wulkan Plaża
Zamek Most Wieża Latarnia Pałac Kościół Szkoła Szpital Lotnisko Dworzec
Pociąg Samolot Rower Statek Rakieta Taksówka Tramwaj Balon Hulajnoga Łódź
Kot Pies Koń Lew Słoń Pingwin Sowa Wąż Pająk Pszczoła
Motyl Rekin Wilk Lis Niedźwiedź Kura Krowa Świnia Żaba Wiewiórka
Jabłko Cytryna Czekolada Chleb Ser Miód Kawa Herbata Mleko Pizza
Pierogi Tort Lody Zupa Jajko Sól Pieprz Masło Banan Truskawka
Klucz Zegar Lustro Parasol Telefon Książka Długopis Okulary Plecak Portfel
Świeca Lampa Krzesło Łóżko Poduszka Kołdra Drzwi Okno Schody Dach
Gitara Pianino Bęben Trąbka Skrzypce Mikrofon Koncert Taniec Piosenka Teatr
Lekarz Strażak Policjant Nauczyciel Kucharz Pilot Rolnik Sędzia Król Pirat
Rycerz Smok Czarownica Duch Anioł Robot Kosmita Wampir Olbrzym Krasnoludek
Wakacje Urodziny Wesele Święta Prezent Choinka Pisanka Fajerwerki Karnawał Piknik
Piłka Bramka Medal Puchar Narty Łyżwy Basen Siłownia Maraton Szachy
Miłość Strach Sen Pamięć Cisza Czas Szczęście Złość Tęsknota Nadzieja
Pieniądze Złoto Diament Korona Skarb Mapa Kompas Kotwica Żagiel Wyspa
Komputer Internet Kamera Bateria Prąd Magnes Lodówka Pralka Odkurzacz Żelazko
Zima Wiosna Lato Jesień Poranek Noc Północ Weekend Poniedziałek Kalendarz
Ogień Woda Ziemia Powietrze Kamień Piasek Drewno Szkło Papier Metal
`
  .split(/\s+/)
  .filter(Boolean)
  .filter((word, i, all) => all.indexOf(word) === i);
