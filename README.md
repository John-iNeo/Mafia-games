# 🎭 Mafija — Momčadija Edition

Mobilna društvena igra **Mafija** u stilu „Momčadija" kanala. Igrači se prijavljuju (10+), formiraju tim, igra im dodeljuje uloge (Mafija, Detektiv, Doktor, Građani), zatim **pričaju i glasaju** — sve preko mobilnih telefona, na istoj Wi-Fi mreži.

## Kako se igra

1. **Domaćin** pokrene server (vidi dole) i otvori `http://<IP>:8787` na svom računaru.
2. Domaćin klikne **„Napravi sobu"** i dobije 4-cifreni kod.
3. Ostali igrači na svojim telefonima otvore `http://<IP>:8787`, unesu ime i kod, i čekaju u lobiju.
4. Kada ima **10+ igrača**, domaćin klikne **„Startuj igru"**.
5. Svako otkriva svoju tajnu ulogu (dodirni karticu).
6. **Noć**: Mafija bira žrtvu 🔫, Doktor bira koga će spasiti 💉, Detektiv istražuje 🕵️.
7. **Rezolucija**:
   - Ako Doktor **nije** spasio metu → **PUCANJ!** + „X je ubijen" (X ispada iz igre).
   - Ako je Doktor spasio → **tiho** — „bio je samo pokušaj ubistva", niko ne ispada.
8. **Dan**: rasprava (chat) + glasanje koga izbaciti.
9. **Pobeda**: Mafija kad je broj mafijaša ≥ broja ostalih; Grad kad su sve mafije otkrivene.

## Uloge

| Uloga | Moć |
|-------|-----|
| 🔫 Mafija | Noću bira žrtvu (ne sme da cilja kolegu) |
| 🕵️ Detektiv | Noću sazna da li je neko mafija |
| 💉 Doktor | Noću spasi jednu osobu od ubistva |
| 👤 Građanin | Nema moć — glasa danju |

## Pokretanje

```bash
npm install
npm start        # build + server na http://localhost:8787
```

Za razvoj (Vite hot-reload na :5173, WS proxy ka :8787):
```bash
npm run dev      # frontend na :5173
npm run server   # backend na :8787
```

Svi igrači moraju biti na **istoj Wi-Fi mreži** i pristupati preko IP adrese domaćina (npr. `http://192.168.0.28:8787`).

## Tehnologije

React 18 + Vite + Tailwind + GSAP (animacije), Web Audio API (zvuk pucnja, otkucaj srca, gong, fanfare), Node + Express + `ws` (WebSocket real-time multiplayer).
