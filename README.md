# Ciach

Łamigłówka o wycinankach w przeglądarce. Dostajesz wzór i kartkę papieru. Składasz ją, tniesz nożyczkami, rozkładasz i patrzysz, czy wyszło to samo.

```bash
npm install
npm run dev
```

- http://localhost:4341/ i http://localhost:4341/pl/: strona o grze, po angielsku i po polsku
- http://localhost:4341/play/: gra

Build produkcyjny (`npm run build`) to statyczny folder `dist/`, który można wrzucić pod dowolną ścieżkę.

## Strona o grze

Kod jest w `site/`, a teksty w `site/text.ts`. HTML powstaje przy budowaniu w `site/page.ts`. Kartka na górze to ten sam silnik co w grze: po rozłożeniu wycinanka staje się ornamentem całej strony i jej ikoną.

`npm run portfolio` buduje całość i kopiuje ją do `../portfolio/public/ciach`, a sześć wzorów do sekcji Ciach w portfolio zapisuje w `../portfolio/src/data/ciach.json`. Niczego nie commituje. Adres strony i linki do portfolio są ustawione w `site/page.ts`.

`npm run site-shots` (przy włączonym `npm run dev`) odświeża obrazki w `public/site/`.

## Zasady

- Kartkę składasz wzdłuż jej osi symetrii, najwyżej cztery razy.
- Cięcie idzie od brzegu do brzegu. Odpada mniejsza część, na wszystkich warstwach naraz.
- Kartka musi zostać w jednym kawałku.
- Dziury w środku nie da się wyciąć bez zgięcia. Na tym polega łamigłówka.
- Obrócony albo odbity wzór też się liczy.

## Od ręki

Sześć wzorów z krzywiznami (`#/free-heart` do `#/free-roosters`), cięcie dowolną linią i wynik w procentach. Procent mówi, jaka część wyciętego papieru pokrywa się z tym, co należało wyciąć, więc czysta kartka to 0%. Składać można klawiaturą, ale ciąć tylko myszą albo palcem.

Silnik jest w `src/core/freehand.ts`: kartka to maska 768 × 768, a każda warstwa złożonej kartki to dokładne odbicie tej maski. `trace.ts` zamienia maskę na gładkie kontury do rysowania.

Nowy wzór dopisuje się w `src/core/free-recipes.ts` jako złożenia i krzywe nożyczek, więc każdy na pewno da się wyciąć. Potem `npm run free-patterns` zapisuje gotowe kontury w `free-patterns.ts` (tylko one trafiają do gry) i rysuje podgląd `tools/out/free.html`.

## Wyzwania

- **Z pamięci** (`#/memory`): wzór leży na stole pięć sekund, potem tniesz go od ręki. Jedna ocena.
- **Jedno cięcie** (`#/onecut`): losowe wzory na siatce, na każdy jedno cięcie, do pierwszej pomyłki. Co trzy wzory dochodzi złożenie, najwyżej trzy.
- **Bez cofania** (`#/gauntlet`): sześć wzorów od ręki, po jednej kartce na każdy. Liczy się średnia.

Wzór dnia liczy serię dni z rzędu. Rekordy i postęp są tylko w `localStorage` przeglądarki.

## Sterowanie

| Akcja | Mysz i dotyk | Klawiatura |
|---|---|---|
| Złóż | znak przy brzegu kartki | Tab, potem Enter |
| Zacznij ciąć | naciśnij kropkę | strzałki wybierają kropkę, Enter zaczyna |
| Prowadź nożyczki | przeciągnij | strzałki, a Enter zaznacza róg |
| Utnij | puść na innym brzegu | Enter na innym brzegu |
| Cofnij róg, przerwij | wróć po linii, puść w środku | Backspace, Esc |
| Rozłóż, cofnij | przyciski | R (po angielsku U), Z |

Na ukos z klawiatury: przesuń kursor na przykład w prawo i w dół, a linia sama pójdzie po skosie.

## Co jest w środku

- 36 wzorów w 6 rozdziałach, 6 wzorów od ręki, 3 wyzwania, codziennie nowy „wzór dnia” i pracownia bez celu z eksportem do SVG i PNG oraz linkiem do udostępnienia.
- TypeScript, Canvas 2D i Web Audio. Bez frameworka i silnika gry, jedyną zależnością jest font Brygada 1918.
- Dźwięki są syntezowane w kodzie, gra nie ma plików audio ani obrazków.

## Jak to działa

`src/core` nie wie nic o rysowaniu. Arkusz to siatka trójkątów (cztery na kratkę), a każda oś złożenia przenosi tę siatkę dokładnie na siebie. Dzięki temu złożenie jest zwykłą tablicą „który trójkąt leży gdzie i na której warstwie”, a wzory porównuje się dokładnie, bez progów i pikseli.

- `paper.ts`: składanie, cięcie, warunek jednego kawałka
- `solve.ts`: najmniejsza liczba cięć dla danego wzoru przy jednym sposobie złożenia
- `generate.ts`: generator wzorów z ziarna, używany też we wzorze dnia
- `src/modes`: tryb od ręki i wyzwania
- `src/game`: stół, animacje, sterowanie, dźwięk
- `src/ui`: strona główna, panele, tłumaczenia

## Testy

```bash
npm test
npm run playtest
```

`npm test` sprawdza silnik i to, że liczba cięć „mistrza” w każdym poziomie jest najmniejsza możliwa przy jednym sposobie złożenia. `npm run playtest` (przy włączonym `npm run dev`, wymaga Chrome) przechodzi wszystkie poziomy dwa razy, myszką i samą klawiaturą, a do tego przypadki brzegowe, wzory od ręki, wyzwania i stronę o grze.

`npm run press` odtwarza zrzuty, logo i wzory w folderze `press/`.
