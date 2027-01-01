// Para añadir canciones: una por línea, "Título|Artista". Nada más.
// En los packs con film:true la segunda parte es la película y puede haber una
// tercera con el texto exacto que se busca.
const L = s => s.trim().split('\n').map(x => x.trim()).filter(Boolean);
export const PACKS = [
{ id: 'clasicos', name: 'Clásicos de aquí', songs: L(`
Chica de ayer|Nacha Pop
La chica ye-yé|Concha Velasco
Mediterráneo|Joan Manuel Serrat
Eva María|Fórmula V
Un rayo de sol|Los Diablos
Cuéntame|Fórmula V
Black Is Black|Los Bravos
Libre|Nino Bravo
Un beso y una flor|Nino Bravo
Mi gran noche|Raphael
Escándalo|Raphael
Porque te vas|Jeanette
Soy rebelde|Jeanette
Como una ola|Rocío Jurado
Se nos rompió el amor|Rocío Jurado
Soy minero|Antonio Molina
Hijo de la luna|Mecano
Me colé en una fiesta|Mecano
Mujer contra mujer|Mecano
Cruz de navajas|Mecano
La fuerza del destino|Mecano
Escuela de calor|Radio Futura
Veneno en la piel|Radio Futura
Insurrección|El Último De La Fila
Cadillac solitario|Loquillo
Mil calles llevan hacia ti|La Guardia
Cien gaviotas|Duncan Dhu
En algún lugar|Duncan Dhu
Bailando|Alaska y los Pegamoides
A quién le importa|Alaska y Dinarama
Ni tú ni nadie|Alaska y Dinarama
Devuélveme a mi chica|Hombres G
Venezia|Hombres G
La puerta de Alcalá|Ana Belén y Víctor Manuel
Y nos dieron las diez|Joaquín Sabina
19 días y 500 noches|Joaquín Sabina
Entre dos aguas|Paco de Lucía
Soy gitano|Camarón de la Isla
Volando voy|Camarón de la Isla
El límite|La Frontera
Soldadito marinero|Fito & Fitipaldis
Maneras de vivir|Leño
¿Y cómo es él?|José Luis Perales
Un velero llamado libertad|José Luis Perales
Soy un truhán, soy un señor|Julio Iglesias
Me olvidé de vivir|Julio Iglesias
`) },
{ id: 'fiesta', name: 'Verbena y verano', songs: L(`
Macarena|Los Del Rio
Aserejé|Las Ketchup
Paquito el Chocolatero|King Africa
La bomba|King Africa
Salta|King Africa
El venao|Los Cantantes
Saturday Night|Whigfield
Follow the Leader|The Soca Boys
Bulería|David Bisbal
Ave María|David Bisbal
Dile que la quiero|David Civera
Que la detengan|David Civera
Yo quiero bailar|Sonia y Selena
La barbacoa|Georgie Dann
El chiringuito|Georgie Dann
El tiburón|Proyecto Uno
Mayonesa|Chocolate
Sarandonga|Lolita
La flaca|Jarabe de Palo
Bailar pegados|Sergio Dalma
Suavemente|Elvis Crespo
La vida es un carnaval|Celia Cruz
Devórame otra vez|Azúcar Moreno
Bamboleo|Gipsy Kings
Volare|Gipsy Kings
Bailando|Paradisio
Tractor amarillo|Zapato Veloz
Opá, yo viazé un corrá|El Koala
El africano|Wilfrido Vargas
No rompas mi corazón|Coyote Dax
Dragostea din tei|O-Zone
Danza Kuduro|Don Omar
Chiquilla|Seguridad Social
Livin' la vida loca|Ricky Martin
La copa de la vida|Ricky Martin
Zapatillas|El Canto del Loco
`) },
{ id: 'pop', name: 'Pop español 90-2000', songs: L(`
Rosas|La Oreja de Van Gogh
La playa|La Oreja de Van Gogh
Puedes contar conmigo|La Oreja de Van Gogh
20 de enero|La Oreja de Van Gogh
Sin miedo a nada|Alex Ubago
Corazón partío|Alejandro Sanz
Amiga mía|Alejandro Sanz
Y, ¿si fuera ella?|Alejandro Sanz
Antes de que cuente diez|Fito & Fitipaldis
Por la boca vive el pez|Fito & Fitipaldis
La madre de José|El Canto del Loco
Besos|El Canto del Loco
Princesas|Pereza
Todo|Pereza
Caminando por la vida|Melendi
Tu jardín con enanitos|Melendi
Antología|Shakira
Ciega, sordomuda|Shakira
La tortura|Shakira
Torero|Chayanne
Ella y yo|Aventura
Obsesión|Aventura
Bonito|Jarabe de Palo
Depende|Jarabe de Palo
El universo sobre mí|Amaral
Sin ti no soy nada|Amaral
Marta, Sebas, Guille y los demás|Amaral
Dulce locura|La Oreja de Van Gogh
Aunque tú no lo sepas|El Canto del Loco
Me muero|La Quinta Estación
El sol no regresa|La Quinta Estación
Colgando en tus manos|Carlos Baute
Limón y sal|Julieta Venegas
Me voy|Julieta Venegas
Clavado en un bar|Maná
Rayando el sol|Maná
Color esperanza|Diego Torres
A Dios le pido|Juanes
La camisa negra|Juanes
Fiesta pagana|Mägo de Oz
Molinos de viento|Mägo de Oz
Ella|Bebe
Malo|Bebe
Peter Pan|El Canto del Loco
Solamente tú|Pablo Alborán
`) },
{ id: 'latino', name: 'Latino y reguetón', songs: L(`
Gasolina|Daddy Yankee
Despacito|Luis Fonsi
Lo que pasó, pasó|Daddy Yankee
Dile|Don Omar
Rakata|Wisin & Yandel
Vivir mi vida|Marc Anthony
Bailando|Enrique Iglesias
Duele el corazón|Enrique Iglesias
Súbeme la radio|Enrique Iglesias
Mi gente|J Balvin
Ginza|J Balvin
Hawái|Maluma
Felices los 4|Maluma
Propuesta indecente|Romeo Santos
Tusa|Karol G
Bichota|Karol G
Provenza|Karol G
Tití me preguntó|Bad Bunny
Dákiti|Bad Bunny
Me porto bonito|Bad Bunny
Callaíta|Bad Bunny
Malamente|Rosalía
Despechá|Rosalía
Con altura|Rosalía
Todo de ti|Rauw Alejandro
Pepas|Farruko
Waka Waka|Shakira
Hips Don't Lie|Shakira
La bicicleta|Carlos Vives
Playa del Inglés|Quevedo
Columbia|Quevedo
Robarte un beso|Carlos Vives
Tacones rojos|Sebastián Yatra
Sofía|Alvaro Soler
El mismo sol|Alvaro Soler
Échame la culpa|Luis Fonsi
La Gozadera|Gente de Zona
Calma|Pedro Capó
Mayores|Becky G
Lo malo|Aitana
Mon amour|Zzoilo y Aitana
Potra salvaje|Isabel Aaiún
SloMo|Chanel
Tu calorro|Estopa
La raja de tu falda|Estopa
`) },
{ id: 'inter', name: 'Internacional de siempre', songs: L(`
Bohemian Rhapsody|Queen
We Will Rock You|Queen
Don't Stop Me Now|Queen
I Want to Break Free|Queen
Dancing Queen|ABBA
Mamma Mia|ABBA
Gimme! Gimme! Gimme!|ABBA
Billie Jean|Michael Jackson
Thriller|Michael Jackson
Beat It|Michael Jackson
Like a Prayer|Madonna
La Isla Bonita|Madonna
Girls Just Want to Have Fun|Cyndi Lauper
Take On Me|a-ha
Sweet Dreams|Eurythmics
The Final Countdown|Europe
Livin' on a Prayer|Bon Jovi
It's My Life|Bon Jovi
Eye of the Tiger|Survivor
Every Breath You Take|The Police
Hotel California|Eagles
Stayin' Alive|Bee Gees
I Will Survive|Gloria Gaynor
Y.M.C.A.|Village People
September|Earth, Wind & Fire
Let It Be|The Beatles
Hey Jude|The Beatles
Twist and Shout|The Beatles
Smells Like Teen Spirit|Nirvana
Wonderwall|Oasis
Zombie|The Cranberries
Losing My Religion|R.E.M.
With or Without You|U2
Sweet Child O' Mine|Guns N' Roses
Highway to Hell|AC/DC
Thunderstruck|AC/DC
Africa|Toto
Never Gonna Give You Up|Rick Astley
Wake Me Up Before You Go-Go|Wham!
Last Christmas|Wham!
I Will Always Love You|Whitney Houston
My Heart Will Go On|Céline Dion
Wannabe|Spice Girls
Barbie Girl|Aqua
Blue|Eiffel 65
Rhythm Is a Dancer|Snap!
What Is Love|Haddaway
Bailando|Loona
I Want It That Way|Backstreet Boys
...Baby One More Time|Britney Spears
Believe|Cher
`) },
{ id: 'hoy', name: 'Internacional 2000-hoy', songs: L(`
Viva la Vida|Coldplay
Yellow|Coldplay
Crazy in Love|Beyoncé
Umbrella|Rihanna
Diamonds|Rihanna
Poker Face|Lady Gaga
Bad Romance|Lady Gaga
I Gotta Feeling|The Black Eyed Peas
Rolling in the Deep|Adele
Someone Like You|Adele
Hello|Adele
Shape of You|Ed Sheeran
Perfect|Ed Sheeran
Uptown Funk|Mark Ronson
Just the Way You Are|Bruno Mars
Happy|Pharrell Williams
Get Lucky|Daft Punk
One More Time|Daft Punk
Firework|Katy Perry
Roar|Katy Perry
Shake It Off|Taylor Swift
Love Story|Taylor Swift
Blinding Lights|The Weeknd
Flowers|Miley Cyrus
Wrecking Ball|Miley Cyrus
As It Was|Harry Styles
Levitating|Dua Lipa
New Rules|Dua Lipa
Dance Monkey|Tones and I
bad guy|Billie Eilish
Espresso|Sabrina Carpenter
Wake Me Up|Avicii
Titanium|David Guetta
Seven Nation Army|The White Stripes
Mr. Brightside|The Killers
Lose Yourself|Eminem
Can't Get You Out of My Head|Kylie Minogue
Single Ladies|Beyoncé
Party Rock Anthem|LMFAO
Gangnam Style|PSY
Call Me Maybe|Carly Rae Jepsen
Somebody That I Used to Know|Gotye
Thunder|Imagine Dragons
Believer|Imagine Dragons
Señorita|Shawn Mendes
Beggin'|Måneskin
Sorry|Justin Bieber
Baby|Justin Bieber
APT.|ROSÉ
`) },
{ id: 'disney', name: 'Disney', film: true, songs: L(`
Suéltalo|Frozen
¿Y si hacemos un muñeco?|Frozen
Hakuna Matata|El Rey León
El ciclo de la vida|El Rey León
Voy a ser el rey león|El Rey León
Bajo del mar|La Sirenita
Parte de él|La Sirenita
Un mundo ideal|Aladdín
Qué festín|La Bella y la Bestia
Bella y Bestia son|La Bella y la Bestia
Busca lo más vital|El Libro de la Selva
Quiero ser como tú|El Libro de la Selva
Hay un amigo en mí|Toy Story
Recuérdame|Coco
Un poco loco|Coco
No se habla de Bruno|Encanto
Colores en el viento|Pocahontas
En mi corazón vivirás|Tarzán
Supercalifragilisticoespialidoso|Mary Poppins
Qué hay más allá|Vaiana
De nada|Vaiana
Todos quieren ser ya gato jazz|Los Aristogatos
No importa la distancia|Hércules
Mi reflejo|Mulán
`) }
].map(p => Object.assign(p, { songs: p.songs.map(s => {
  const x = s.split('|');
  return { t: x[0], a: x[1], q: x[2] || '', film: !!p.film };
}) }));
