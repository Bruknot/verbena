export const GROUPS = [['es', 'España'], ['la', 'Latino'], ['in', 'Internacional'], ['mu', 'Por el mundo'], ['sp', 'Especiales']];
const c = (g, id, name, def) => ({ g, id, name, def: !!def });
export const CATS = [
  c('es', 'es60', 'Años 60 y 70', 1), c('es', 'es80', 'La Movida y los 80', 1), c('es', 'popes', 'Pop español', 1), c('es', 'rockes', 'Rock español'), c('es', 'indiees', 'Indie español'), c('es', 'rumba', 'Rumba, flamenco y copla', 1),
  c('la', 'latino', 'Pop latino', 1), c('la', 'urbano', 'Reguetón y urbano', 1), c('la', 'bailes', 'Salsa, merengue y bachata', 1), c('la', 'rocklat', 'Rock latino'), c('la', 'mexico', 'Rancheras y México'), c('la', 'boleros', 'Boleros y románticas'),
  c('in', 'pop', 'Pop', 1), c('in', 'ochenta', 'Ochenteras', 1), c('in', 'rock', 'Rock clásico', 1), c('in', 'alter', 'Alternativo e indie'), c('in', 'metal', 'Heavy y metal'), c('in', 'disco', 'Disco, soul y funk', 1), c('in', 'dance', 'Dance y electrónica', 1), c('in', 'hiphop', 'Hip hop y R&B'), c('in', 'reggae', 'Reggae y ska'),
  c('mu', 'italia', 'Italiana'), c('mu', 'francia', 'Francesa'), c('mu', 'corea', 'K-pop'),
  c('sp', 'fiesta', 'Verbena y pelotazos', 1), c('sp', 'bso', 'Cine', 1), c('sp', 'series', 'Series y tele'), c('sp', 'disney', 'Disney', 1), c('sp', 'navidad', 'Navidad')
];
export const ERAS = [['Todos', 0, 0], ['Antes de 1960', 0, 1959], ['60', 1960, 1969], ['70', 1970, 1979], ['80', 1980, 1989], ['90', 1990, 1999], ['2000', 2000, 2009], ['2010', 2010, 2019], ['2020', 2020, 2029]];
