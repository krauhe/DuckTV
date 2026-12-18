# Løbeænder og vinterhaven · 18. december 2026

## Det kan man se

Ved gang flytter brystet sig over støttefoden. Hovedet følger fremdriften jævnt, mens halsen optager kroppens rul og små hop. Prøv især at se på den hvide ring under Anders' hoved, når han vender sig. Næbbet drejer først, halsen følger efter, og kroppen tager svinget med korte skridt. Ved et stop trækker han hovedet lidt tilbage. Ved svømning ligger brystet lavere, og fødderne padler under overfladen.

Et blik fastholder kort en retning i haven. Ænderne vælger hver for sig, hvor længe de kigger, og kan reagere på en nabo, kameraet eller et kommende sving. Disse valg bruger deres egen talfølge, så nye blik ikke bestemmer, hvornår anden finder mad eller går i bad. De særlige bevægelser under fødesøgning, fjerpleje og søvn og de indspillede træningspositurer har fortsat deres egne forløb.

Åbn **Indstillinger** og vælg **Snevejr og vinterdække**. Aftrykkene sættes, hvor den løftede fod rammer jorden, også ved en vending. Efter tøvejr bliver sporene væk. Træet ved hækken og granguirlanden på andehuset vises fra 1. december til og med 4. januar. Snevejr kan vælges uafhængigt af julen. Blomsterne vises fra april til og med oktober, hvis vejret tillader det.

## Kontrol af bevægelser

Sammenligningen bruger `c0bb318` som udgangspunkt. I prøven går den lyse hun lige frem i fire sekunder ved 30 billeder i sekundet. Efter det første sekund tælles skift mellem fødderne. Rul måles fra yderstilling til yderstilling. Tallene beskriver animationen. De er ikke opmålinger af Kristians fugle.

| Fart i sceneenheder pr. sekund | Skridt pr. sekund før | Skridt pr. sekund nu | Rul før | Rul nu |
| --- | ---: | ---: | ---: | ---: |
| 0,25 | 7,5 | 3,3 | 0,10° | 3,83° |
| 0,50 | 10,0 | 4,3 | 0,07° | 3,73° |
| 0,80 | 10,0 | 5,5 | 0,07° | 3,25° |
| 1,30 | 10,0 | 6,6 | 0,06° | 2,74° |

De tidligere grænser for sidesvaj og rul tillod næsten ingen vægtoverføring. Testene kræver nu et synligt og afgrænset svaj ved gang og et mindre udsving ved vending på stedet. Støttefoden skal stadig stå fast. Ved jævn gang med fast blik testes også, at hovedet hverken låser eller skyder frem ved hvert skridt. En filmkontrol viste, at tæerne kunne bryde vandfladen, selv når anklen var under vand. Testen måler nu hele foden mellem bund og vandoverflade.

## Billedtid og belastning

Chrome på samme pc med GeForce RTX 3080. Begge produktionsbygninger kørte med samme fire startpositioner, tilfældighedsfrø, kamera, vejr, klokkeslæt og dybdeskarphed. Hver version var først opvarmet i 45 billeder. I hver prøve skiftede rækkefølgen mellem før og efter. Tabellen viser medianen af otte perioder på hver 30 billeder pr. version og vejr. Hver periode sluttede med læsning af en pixel, så grafikkortets arbejde var med. Efter skiftet til juli fik haven 90 billeder til at skifte vejr.

| Visning | Vejr | Før, ms pr. billede | Nu, ms pr. billede | Trekanter før → nu, ca. |
| --- | --- | ---: | ---: | ---: |
| 1280 × 720, høj kvalitet | December, sne | 15,51 | 11,40 | 1.286.000 → 727.000 |
| 1280 × 720, høj kvalitet | Juli, klart | 13,20 | 11,35 | 1.326.000 → 951.000 |
| 360 × 740, lav kvalitet | December, sne | 11,59 | 8,29 | 1.280.000 → 668.000 |
| 360 × 740, lav kvalitet | Juli, klart | 10,72 | 7,56 | 1.320.000 → 823.000 |

Den lille skærm og berøring blev emuleret. Den interne billedflade var 324 × 666. Testen måler arbejdstid ved faste simuleringstrin på 1/30 sekund. Ande-TV sigter fortsat efter 30 viste billeder pr. sekund. Enkeltstående kørsler varierede meget, og en tidlig separat pc-prøve var langsommere efter ændringen. I de 32 parvise perioder var den nye version hurtigst hver gang. Det dokumenterer resultaterne på testmaskinen. En rigtig telefons batteriforbrug, temperatur og billedrytme er ikke målt.

Hækken sender kun synlige blade og skud til tegning. På afstand tegnes hver krops- og hovedfjer med færre trekanter. Nærbilleder bruger fortsat alle detaljer. Kollisionskontrollen slutter, når et gennemløb ikke længere flytter nogen and. Den kan fortsat gentage beregningen op til 24 gange i en tæt flok.

## Gentag kontrollen

Kør `pnpm test` og `pnpm build`. Førversionen bestod 198 test, og denne version bestod 205. Sammenlign i haven med sne, rimfrost, en klar dag i juli og oktobervejr. Afprøv også et pastakast, et bad og et skift fra hvile til gang. I en separat kontrol af den lokale visning gav både museklik og emuleret berøring fem stykker pasta. Over fire sekunder med automatisk kameraføring viste Chrome ca. 28 billeder pr. sekund i begge størrelser.

Den lokale sammenligningsfilm viser de to Ande-TV-modeller på en fælles prøverute ved halv hastighed med samme vinterbaggrund. Film, private originaler og lokale målefiler indgår ikke i Git.
