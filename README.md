# RenditaBreve — Calcolatore Affitti Brevi & Riconciliatore CSV OTA (Italia)

Strumento web gratuito e 100% client-side (zero server, zero tracking, zero upload dei tuoi CSV) per host e piccoli property manager in Italia.

- **App live gratuita:** https://renditabreve.pages.dev/
- **Guida riconciliazione (esempio 633,00 € → 384,23 €):** https://renditabreve.pages.dev/guida-riconciliazione-bonifico-ota.html

## Cosa calcola

1. **Confronto netto annuo:** affitto breve vs locazione 4+4 e canone concordato, con punto di pareggio occupazione e aliquota cedolare secca parametrica (21% o 26% dal 2° al 4° immobile).
2. **Riconciliatore CSV Airbnb e Booking.com:** auto-rilevamento separatore (`;`, `,`, TAB), mapping automatico a due passaggi senza collisioni, esclusione cancellazioni, commissioni OTA, IVA 22% reverse charge (**TD17**), ritenuta d'acconto 21%, tassa di soggiorno (partita di giro) ed export CSV protetto da formula injection.
3. **Rendiconto mensile proprietario:** prospetto stampabile in PDF con righe extra e promemoria saldo F24.

## Uso locale e test

```bash
# Avvia un server statico locale
python3 -m http.server 8000

# Esegui i test unitari (Node.js >= 18, zero dipendenze)
node test/unit.test.js
```

## Versione Excel Pro (opzionale)

Se preferisci un file Excel `.xlsx` multi-immobile 2026/2027 offline (3.060 formule, zero macro, scadenzario F24/TD17 e rendiconti annuali), è disponibile **[RenditaBreve Pro — 29 $ USD una tantum](https://buy.polar.sh/polar_cl_oBjOo1ZL2WafmIJhaTga3muJZIu8f1hZSHLFA2VVVTv)** (IVA/tasse locali calcolate al checkout da Polar, nessun abbonamento).

---

*Progetto open-source (licenza MIT) realizzato e mantenuto da **SYNCERELABS LLC** (non affiliato ad Airbnb o Booking.com). I calcoli hanno finalità puramente indicative: verifica sempre la tua posizione fiscale con un dottore commercialista.*
