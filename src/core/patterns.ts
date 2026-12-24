export interface Pattern {
  pl: string
  en: string
  recipe: string
}

export const PATTERNS = {
  half: [
    { pl: 'Romb', en: 'Diamond', recipe: '8|v4|4,2 3,3 2,4 3,5 4,6' },
    { pl: 'Serce', en: 'Heart', recipe: '8|v4|1,0 2,1 3,2 4,3;0,4 1,5 2,6 3,7 4,8' },
    { pl: 'Domek', en: 'Cottage', recipe: '8|v4|4,5 3,5 3,6 3,7 3,8;3,0 2,1 1,2 0,3' },
    { pl: 'Kot', en: 'Cat', recipe: '8|v4|2,8 1,7 0,6;1,0 2,1 3,2 4,2' },
    { pl: 'Tulipan', en: 'Tulip', recipe: '8|v4|1,0 2,1 3,2 3,1 4,0;0,6 1,7 2,8' },
    { pl: 'Sowa', en: 'Owl', recipe: '8|v4|0,5 1,6 2,7 2,8;4,3 3,2 2,1 1,2 2,3 3,3 4,4' },
  ],
  quarter: [
    { pl: 'Okno', en: 'Window', recipe: '8|v4 h4|4,1 3,2 2,3 1,4;0,0 1,1 2,0' },
    { pl: 'Guzik', en: 'Button', recipe: '8|v4 h4|0,2 1,1 2,0;2,4 1,3 0,4' },
    { pl: 'Kokarda', en: 'Bow', recipe: '8|v4 h4|2,0 3,1 4,2;1,4 1,3 1,2 2,3 3,4' },
    { pl: 'Oko', en: 'Eye', recipe: '8|v4 h4|4,3 3,3 3,4;0,4 1,3 2,2 3,1 2,1 1,2 0,3' },
    { pl: 'Motyl', en: 'Butterfly', recipe: '8|v4 h4|2,0 1,1 2,1 3,2 4,3;1,4 2,3 3,4' },
    { pl: 'Skrzynia', en: 'Chest', recipe: '8|v4 h4|0,4 1,3 2,2 2,3 2,4;4,4 3,3 4,2' },
  ],
  diagonal: [
    { pl: 'Domino', en: 'Domino', recipe: '8|d0 a8|4,0 5,1 6,2;4,4 4,3 4,2 3,2 2,2' },
    { pl: 'Latawiec', en: 'Kite', recipe: '8|d0 a8|5,0 4,1 3,2 2,1 1,0;3,3 4,3 5,3' },
    { pl: 'Cukierek', en: 'Sweet', recipe: '8|d0 a8|6,2 5,1 5,2 4,3 4,4;2,2 3,1 4,0' },
    { pl: 'Ramka', en: 'Frame', recipe: '8|d0 a8|2,2 3,1 4,0;6,2 5,2 4,2 4,1 5,1 6,1 7,1' },
    { pl: 'Strzały', en: 'Arrows', recipe: '8|d0 a8|7,1 6,1 5,1 6,0;1,1 2,1 3,1 4,1 3,2 4,3 4,4' },
    { pl: 'Iskra', en: 'Spark', recipe: '8|d0 a8|3,3 3,2 3,1 4,2 5,3;7,1 6,1 5,2 6,2' },
  ],
  star: [
    { pl: 'Gwiazda', en: 'Star', recipe: '8|v4 h4 d0|2,2 2,1 2,0;3,0 4,1' },
    { pl: 'Młyn', en: 'Mill', recipe: '8|v4 h4 d0|2,0 1,1;4,2 3,1 2,1 3,2 4,3' },
    { pl: 'Kwiat', en: 'Flower', recipe: '8|v4 h4 d0|3,3 3,2 4,1;4,0 3,1 3,0' },
    { pl: 'Śnieżynka', en: 'Snowflake', recipe: '8|v4 h4 d0|2,2 2,1 3,2 4,3;4,0 3,1 3,0' },
    { pl: 'Gwiazdka', en: 'Little star', recipe: '8|v4 h4 d0|4,0 3,1 4,2;3,3 3,2 4,3;1,0 1,1' },
    { pl: 'Rozeta', en: 'Rosette', recipe: '8|v4 h4 d0|1,1 2,0;4,0 3,1 4,2;2,2 3,2 4,3' },
  ],
  strip: [
    { pl: 'Płot', en: 'Fence', recipe: '8|v4 v2|2,3 1,2 1,1 1,0;2,8 1,7 0,6' },
    { pl: 'Kamienice', en: 'Townhouses', recipe: '8|v4 v2|1,0 1,1 1,2 2,1;2,2 1,3 1,4 1,5 1,6 2,6' },
    { pl: 'Maska', en: 'Mask', recipe: '8|v4 v2 h4|2,3 1,4;2,0 1,1 0,2' },
    { pl: 'Kości', en: 'Dice', recipe: '8|v4 v2 h4|2,3 1,4;2,3 1,2 2,1' },
    { pl: 'Latarnie', en: 'Lanterns', recipe: '8|v4 v2 h4|2,0 1,1 0,2;2,1 1,2 2,3' },
    { pl: 'Tancerze', en: 'Dancers', recipe: '8|v4 v2 h4|2,4 1,3 1,4;0,2 1,1 1,2 0,3' },
  ],
  master: [
    { pl: 'Kompas', en: 'Compass', recipe: '16|v8 h8 d0|2,2 3,1 4,0;8,5 7,5 7,4 7,3 8,3;8,3 7,2 7,1 8,0;8,7 7,6 6,5 6,4 5,5' },
    { pl: 'Koniczyna', en: 'Clover', recipe: '16|v8 h8 d0|8,0 7,1 6,2 5,2 5,1 5,0;8,7 7,6 6,5 6,6;8,1 7,2 6,3 7,4 8,5;2,2 3,1 4,0' },
    { pl: 'Dywan', en: 'Carpet', recipe: '16|v8 h8 d0|8,0 7,1 6,2 7,3 8,2;4,4 5,4 6,4 5,3 4,3 3,3;6,6 7,5 8,4;2,2 2,1 2,0' },
    { pl: 'Witraż', en: 'Stained glass', recipe: '16|v8 h8 d0|1,1 2,1 3,0;8,6 7,6 6,6;8,1 7,2 6,3 5,4 6,4 7,5 8,6;4,4 5,3 4,2 4,1 3,2 2,2' },
    { pl: 'Kryształ', en: 'Crystal', recipe: '16|v8 h8 d0|7,7 7,6 7,5 7,4 8,3;8,0 7,1 6,2 5,3 6,3 7,3 7,2 8,2;5,0 4,1 3,2 2,1 1,0;3,3 4,2 4,3 5,4 5,5' },
    { pl: 'Arcydzieło', en: 'Masterpiece', recipe: '16|v8 h8 d0|8,2 7,2 6,1 7,0;8,4 7,5 6,4 5,3 6,2 6,3 7,3 8,2;2,2 3,2 2,1 1,0;4,4 5,4 6,5 7,6 8,5' },
  ],
} satisfies Record<string, Pattern[]>
