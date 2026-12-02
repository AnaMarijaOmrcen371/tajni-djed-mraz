# Tajni Djed Mraz

Izvlačenje za Tajnog Djeda Mraza na daljinu, bez prijave.

1. Organizator napravi lobi: upiše svoje ime i koliko vas je ukupno.
2. Dobije link (npr. `https://tvoja-stranica.onrender.com/l/K7XQ2`) i pošalje ga prijateljima.
3. Svatko otvori link i upiše svoje ime.
4. Kad su svi upisani, otključa se gumb **Otkrij koga sam dobio**. Server izvuče parove, i to tako da nitko ne dobije sebe.
5. Svatko vidi samo svoj par. Server nikome ne šalje tuđe parove.

Aplikacija pamti tko si po tajnom ključu spremljenom u pregledniku. Kad se vratiš na isti link, opet vidiš svoj par. Ako želiš otvoriti lobi na drugom uređaju, na dnu stranice nalaziš svoj osobni link.

## Pokretanje na svom računalu

Treba samo [Node.js](https://nodejs.org) 18 ili noviji. Vanjski paketi nisu potrebni.

```
node server.js
```

Zatim otvori http://localhost:3000. Ovako možeš isprobati aplikaciju, ali prijatelji izvana neće moći pristupiti tvom računalu.

## Postavljanje na internet (besplatno, npr. Render)

1. Napravi besplatni račun na [GitHubu](https://github.com) i u novi repozitorij učitaj ovu mapu (`server.js`, `package.json`, `public/`).
2. Napravi račun na [render.com](https://render.com) → **New → Web Service** → poveži taj repozitorij.
3. Postavke: Runtime **Node**, Build Command ostavi prazno (ili `npm install`), Start Command `node server.js`, plan **Free**.
4. Nakon par minuta dobiješ adresu tipa `https://tajni-djed-mraz.onrender.com`. To je tvoja aplikacija.

**Napomena za besplatni Render:** server se uspava nakon 15 minuta bez posjeta. Prvo otvaranje nakon toga traje oko 30–60 sekundi. Na besplatnom planu se i podaci (`data.json`) brišu kad se server ponovno pokrene ili kad objaviš novu verziju. Zato je najbolje da se svi upišu i otkriju parove u roku od dan-dva od stvaranja lobija. Ako ti treba trajnije spremanje, na plaćenom planu dodaj Render Disk i postavi varijablu okruženja `DATA_FILE=/var/data/data.json`.

Isto radi i na drugim servisima koji pokreću Node.js (Railway, Fly.io, vlastiti VPS): naredba za pokretanje je `node server.js`, a port se čita iz varijable `PORT`.

## Postavke

| Varijabla | Zadano | Opis |
|---|---|---|
| `PORT` | `3000` | Port servera |
| `DATA_FILE` | `./data.json` | Gdje se spremaju lobiji |

Lobiji stariji od 60 dana automatski se brišu.
