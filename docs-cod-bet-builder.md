# Cod Superbet pentru bilete cu mai multe piețe la același meci

Un bilet cu 2+ piețe la același meci NU poate fi pus pe biletul obișnuit (Superbet păstrează o singură selecție per meci).
Se folosește „Multi Bet Builder” (https://superbet.ro/multi-bet-builder/fotbal), care combină câte un Bet Builder per meci pe același bilet.
Procedură (browserul din aplicația desktop):
1. Deschide pagina, extinde cardul meciului (click pe numele echipei gazdă), alege categoria (Goluri / Cornere), sub-fila (Total goluri, Prima repriză - Total goluri, Ambele echipe marchează (GG), Total cornere), apoi apasă butonul `button.odd-button` din rândul liniei dorite (Peste = a doua coloană).
2. Verifică în bara biletului numărul de Bet Builder-uri (unul pe meci) și cota totală.
3. Deschide biletul, bifează „Pregătiți biletul pentru agenție”, „Pregătire bilet”, citește `PIN BILET`, apasă OK. Nu apăsa „Pariază acum”.
4. `node scripts/cod-cereri.mjs --done <issue> <ticketId> <COD> <cotă>`.
