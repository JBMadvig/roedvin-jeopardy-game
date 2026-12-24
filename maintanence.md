# Rødvin Quiz – opgaver til senere

Tilføj et punkt med `- [ ]`, og skriv gerne, hvad vi skal undersøge eller afprøve. Markér det med `- [x]`, når det er afklaret, og notér beslutningen.

## Spil og buzzer

- [ ] **Kan vi kompensere for netværksforsinkelse, så det er fair, hvem der buzzer først på tværs af wi-fi og mobilnet?**

  I dag vinder det første gyldige buzz, som [serveren](game/server.js) behandler. [Spilreglerne](game/rules.js) lukker straks for flere buzz. En spiller med hurtigere forbindelse kan derfor vinde, selv om en anden trykkede først.

  **Næste skridt** er at simulere to spillere med kendte tryktidspunkter og forskellig forsinkelse. Byt deres forbindelser, gentag forsøget, og mål, hvor ofte den spiller, der trykkede først, vinder. Sammenlign den nuværende regel med en mulig kompensation, og mål også, hvor længe spillerne skal vente på afgørelsen.

  Når værten åbner for buzz igen efter et forkert svar, skal gamle buzz stadig afvises, og kun én spiller må få turen. Afgørelsen må ikke afhænge af, at telefonernes ure går ens. Se de [eksisterende tests](game/rules.test.js).
