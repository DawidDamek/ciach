# Materiały na stronę

- `logo.svg`: logo
- `patterns/`: wszystkie 36 wzorów jako SVG w kolorach rozdziałów i 6 wzorów od ręki (`free-*.svg`)
- `screens/`: zrzuty z gry, po polsku i po angielsku, komputer i telefon

## Kolory (stół / papier / tekst)

| Rozdział | Stół | Papier | Tekst |
|---|---|---|---|
| Na pół | #f5b8cf | #c8202e | #3b0a14 |
| Na cztery | #f6c23b | #1b4fa0 | #1a1c33 |
| Na skos | #1c614a | #ffd23f | #fff8e6 |
| Gwiazdy | #17305e | #f28ab2 | #ffffff |
| Korowód | #f47a3c | #4a1d63 | #2a0d12 |
| Mistrzowskie | #c8202e | #17131a | #ffffff |
| Od ręki | #9fd3b4 | #c2186b | #10281c |
| Wyzwania | #17131a | #ffd23f | #fff8e6 |

Font: Brygada 1918 (wolna licencja OFL), polski krój z 1918 roku. Narożniki przycisków są ścięte tak samo jak litery logo.

## Krótki opis

PL: Złóż papier. Utnij kawałek. Rozłóż i zobacz, co wyszło.

EN: Fold the paper. Snip a piece. Open it and see what you made.

## Osadzenie gry na stronie

Każdy ekran ma własny adres, więc poziom da się wstawić w ramkę:

```html
<iframe src="/ciach/play/#/star-5" title="Ciach" loading="lazy"></iframe>
```

Portfolio na Netlify blokuje ramki nagłówkiem `X-Frame-Options: DENY`, więc tam ramka się nie pokaże. Parametr `?lang=pl` albo `?lang=en` przed `#` ustawia język.

Adresy: `#/`, `#/daily`, `#/studio`, `#/half-1` do `#/master-6`, `#/free-heart`, `#/free-leaf`, `#/free-butterfly`, `#/free-dolls`, `#/free-camomile`, `#/free-roosters`, `#/memory`, `#/onecut`, `#/gauntlet`.
