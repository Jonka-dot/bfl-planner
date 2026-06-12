# Muj Beats plan

Jednoducha staticka webova aplikace pro planovani vybranych interpretu na Beats for Love 2026.

## Soubory

- `index.html` - hlavni stranka aplikace
- `styles.css` - vzhled aplikace
- `app.js` - logika vyhledavani, ukladani a detekce konfliktu
- `data.js` - timetable vytazeny z oficialniho webu B4L

## Jak spustit

Otevri `index.html` v prohlizeci.

Na skolni hosting nahraj celou slozku `b4l-planner`, hlavne vsechny tyto soubory musi zustat vedle sebe:

- `index.html`
- `styles.css`
- `app.js`
- `data.js`

## Co to umi

- vyhledat interpreta v oficialnim timetable
- filtrovat podle dne a stage
- pridat interpreta do planu
- ukazat plan pro kazdy den
- oranzove oznacit vystoupeni, ktera se casove prekryvaji
- ulozit plan do prohlizece pomoci `localStorage`

Zdroj dat: https://www.b4l.cz/timetable/
