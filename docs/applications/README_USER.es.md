# 📗 MyKTAMap — Guía de usuario

## 📖 El porqué

### De dónde viene

MyKTAMap nació de una necesidad sencilla: tener, **en el bolsillo**, un mapa subterráneo **fiable, sin conexión y que no se filtre**. No una tienda de aplicaciones que pide acceso a tus contactos para mostrar un mapa. No un sitio que te rastrea en cuanto pulsas. No una nube que mañana decide enviarte un boletín o revender tus rastros.

Solo un archivo `.zip` que contiene el mapa, abierto en una pestaña del navegador, que funciona **sin red** y que te deja **el control absoluto** sobre lo que haces con él.

### A quién va dirigida

A quienes bajan. Exploradores de las canteras de París, espeleólogos aficionados, urbexers prudentes, rescatadores formados en medio subterráneo, investigadores del patrimonio — en resumen, a toda persona que haga un uso **legítimo y respetuoso** de estos lugares y que quiera una herramienta que no ponga a nadie en peligro (ni a las personas ni a los lugares).

La app **no tiene ninguna pretensión de sustituir** a los viejos mapas de papel anotados, a las salidas guiadas por los veteranos, a la transmisión oral ni a la memoria colectiva. Viene **como complemento**, como una capa digital que se superpone a esos saberes — no como un sustituto.

### La filosofía

- 🌐 **100 % sin conexión por defecto** — la app funciona sin red una vez cargado el mapa. Puedes usarla en un avión, en el metro o a 30 m bajo tierra.
- 🔒 **Cero telemetría** — no se llama a ningún servicio de terceros para seguirte. Las únicas peticiones externas son la comprobación de actualizaciones y, si uno de tus mapas está calibrado GPS, el fondo de la Vista mapa, OpenStreetMap o el IGN (activa por defecto, desactivable en ⚙️ Configuración): ningún dato de tus mapas sale. Se añaden, solo cuando lanzas en ella una búsqueda, el BRGM y el IGN para la herramienta **Subsuelo**, que reciben el lugar que buscas. Quien audite puede comprobarlo en `🔒 Auditoría de red`.
- 📦 **Propiedad de los datos** — tus anotaciones, tus fotos y tus mediciones se guardan **localmente**, en el navegador. Nadie más que tú tiene acceso. Puedes exportarlo todo en cualquier momento (**⬆️ Exportar → 💾 Exportación completa**) y borrarlo todo en 2 clics (`💥 Reiniciarlo todo`).
- 🤝 **Código abierto** — la licencia es `CC BY-NC-SA 4.0`. Puedes leer el código y auditarlo. Sin cajas negras, sin marketing.
- ⚖️ **Discreción = respeto** — un mapa compartido de cualquier manera es un lugar debilitado. La app no contiene ningún mapa por defecto; cada usuario carga los suyos y **no debe difundirlos** más allá del círculo de confianza.

### Lo que la app no es

- ❌ **No es un GPS bajo tierra** — la geolocalización nativa no funciona bajo la roca. El «rastreador» de la app es un **podómetro + dirección** que deriva rápido; hay que reajustarlo con regularidad.
- ❌ **No es una garantía de seguridad** — el mapa da el camino, no el oxígeno. Sigues siendo tú quien juzga los riesgos (derrumbes, agua, gases, fatiga).
- ❌ **No es un directorio** — la app no cataloga lugares. Muestra lo que tú le das, y punto.
- ❌ **No es una red social** — sin cuenta que crear, sin perfil público, sin compartir con un clic. Tú eliges a quién envías tu `.zip`, y cómo.

---

## 🙏 Agradecimientos

MyKTAMap no existiría sin el trabajo, el saber y la paciencia de mucha gente. Este proyecto lo lleva **una sola persona** en el desarrollo (KARMA), pero se apoya en **comunidades**, **herramientas libres** y **personas** que se han tomado el tiempo de transmitir.

### A la comunidad de exploradores

A los veteranos que levantaron las galerías a lápiz, mapa en mano, generación tras generación. A los apasionados que han recopilado, digitalizado, contrastado y verificado. A quienes transmiten — en una salida, en un curso de iniciación, susurrando a un principiante «no, por ahí, no por allá». MyKTAMap no es más que **una herramienta más** en esa larga cadena. Sin vuestros mapas, sin vuestras historias, sin vuestra vigilancia, esta app no tendría nada que mostrar.

### A los probadores y probadoras de campo

A quienes aceptaron bajar con una versión `1.x.y-beta` inestable, subir con capturas de errores, señalar las fricciones de la interfaz y proponer funciones imposibles de imaginar desde un escritorio. A los compañeros que probaron cada versión bajo tierra, a oscuras, con frío, y se tomaron la molestia de contar qué fallaba. Vuestros comentarios han moldeado cada corrección — sin vosotros, la app se habría quedado en un prototipo cómodo hecho desde un sofá.

### A las herramientas libres

MyKTAMap se apoya enteramente en **piezas de código abierto**. Sin estos proyectos, la app simplemente no existiría:

- 🍃 **[Leaflet](https://leafletjs.com/)** *(BSD 2-Clause)* — motor cartográfico interactivo. Es el núcleo de la visualización de los mapas. Gracias a **Vladimir Agafonkin** y a los numerosos colaboradores del proyecto.
- 🔄 **[Leaflet.ImageOverlay.Rotated](https://github.com/IvanSanchez/Leaflet.ImageOverlay.Rotated)** *(BSD 2-Clause, incluido en el repositorio)* — complemento que proyecta una imagen como un paralelogramo mediante 3 esquinas (matriz de transformación CSS). Se usa para el ajuste con **2 anclas** de las capas de imagen y para la proyección de los mapas de MyKTAMap **sobre la Vista mapa**. Gracias a **Iván Sánchez Ortega** por este elegante complemento.
- 📦 **[JSZip](https://stuk.github.io/jszip/)** *(MIT/GPL a elegir)* — lectura y escritura de los archivos `.zip` en el navegador (mapas, sesiones, exportaciones, extracción parcial para el minimapa de la pantalla de inicio). Gracias a **Stuart Knightley** y a sus colaboradores.
- 📤 **[jsPDF](https://github.com/parallax/jsPDF)** *(MIT)* — generación de PDF imprimibles (A0 → A4, vertical/horizontal, página en miniatura del Modo Rescate, incrustación del Modo Historia).
- 📸 **[html2canvas](https://html2canvas.hertzen.com/)** *(MIT, incluido en el repositorio)* — captura del resultado del DOM como imagen (lienzo → PNG). Se usa para integrar el **mapa OSM de Leaflet** en los PDF **«Briefing para bomberos»** del Modo Rescate: la pila gráfica webgl + teselas + superposiciones + mapa proyectado, todo ello congelado en una imagen incrustada en el PDF entregado a los servicios de rescate externos. Gracias a **Niklas von Hertzen** y a sus colaboradores.
- 🧊 **[three.js](https://threejs.org/)** *(MIT, incluido en el repositorio)* — motor 3D del navegador (WebGL). Dibuja la **🧊 Vista 3D**: el plano en relieve alrededor de tu posición. Se carga solo la primera vez que se abre la vista y después sigue disponible sin conexión. Gracias a **Ricardo Cabello (mrdoob)** y a los colaboradores.
- 📄 **[PDF.js](https://mozilla.github.io/pdf.js/)** *(Apache 2.0, incluido en el repositorio)* — muestra los PDF del Modo Historia y del Cuaderno dentro de la app, sin enviar nada a otro sitio. Gracias a **Mozilla** y a los colaboradores.
- 🎨 **[Twemoji](https://github.com/twitter/twemoji)** *(dibujos CC-BY 4.0, fuente [twemoji-colr](https://github.com/mozilla/twemoji-colr) de Mozilla, Apache 2.0, reducida)* — dibuja los emoji de los textos de la app (mensajes, alertas, medallas del perfil, leyenda de las exportaciones, paneles de la Vista 3D): se ven igual en iPhone, Android y PC, sin conexión, sin descargar nada de otro sitio. Gracias a los autores de **Twemoji** y a **Mozilla** por la versión en color.
- ✏️ **[Lucide](https://lucide.dev/)** *(ISC, en parte [Feather](https://feathericons.com/), MIT)* — trazo de la mayoría de los iconos de la interfaz; los iconos subterráneos están dibujados para la app. Gracias a **Cole Bemis** y a los colaboradores de Lucide.
- 🎨 **Fuentes** — **[Montserrat](https://github.com/JulietaUla/Montserrat)** y **[Bodoni Moda](https://github.com/indestructible-type/Bodoni)** *(SIL OFL 1.1)*, **[Permanent Marker](https://fonts.google.com/specimen/Permanent+Marker)** *(Apache 2.0)*: textos de la presentación y placas grabadas de la 🧊 Vista 3D, servidos por la propia app.
- 🌍 **[OpenStreetMap](https://www.openstreetmap.org/) y sus colaboradores** — bajo licencia **[ODbL](https://opendatacommons.org/licenses/odbl/)** (reutilizables libremente, citando la fuente y la licencia). Datos cartográficos mundiales mostrados en la **Vista mapa** (ventana del mapa + widget de la pantalla de inicio) **en cuanto uno de tus mapas está calibrado GPS** (activa por defecto, desactivable en ⚙️ Configuración). La app muestra la atribución `© OpenStreetMap (ODbL)` en la esquina de cada mapa OSM, **como exige la licencia ODbL**. Alojamiento de las teselas: **[OSM Foundation](https://wiki.osmfoundation.org/wiki/Privacy_Policy)** (fundación sin ánimo de lucro, política de registros pública, sin rastreo publicitario). Sin ese bien común monumental — construido desde 2004 por **miles de voluntarios** que cartografían el mundo calle a calle — la Vista mapa no existiría.
- 🌍 **[IGN – Géoplateforme](https://cartes.gouv.fr/)** (instituto geográfico francés) — fotos aéreas, mapa y relieve LiDAR, bajo la **[Licence Ouverte 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf)** (licencia abierta francesa: reutilizables libremente, citando la fuente). Solo se muestran si eliges un fondo IGN; la esquina del mapa nombra entonces al IGN y esta licencia.
- 🌍 **[BRGM](https://www.brgm.fr/)** (servicio geológico francés) — sondeos, antiguas canteras, movimientos de terreno y cavidades de la herramienta Subsuelo, bajo la **[Licence Ouverte 2.0](https://www.etalab.gouv.fr/wp-content/uploads/2017/04/ETALAB-Licence-Ouverte-v2.0.pdf)** (licencia abierta francesa: reutilizables libremente, citando la fuente y la fecha). Solo se piden cuando inicias una búsqueda; la fuente y la licencia aparecen con los resultados.
- 🧭 **Algoritmo de Dijkstra** (1959) — cálculo del camino más corto para los itinerarios asistidos. Edsger W. Dijkstra (1930-2002): gracias por esta idea de hace más de 60 años que sigue sosteniendo Google Maps, el enrutamiento de OpenStreetMap y todos los GPS del mundo.
- 🌐 **[Estándar GPX 1.1](https://www.topografix.com/gpx.asp)** — formato de intercambio con TopoDroid, OsmAnd, Strava, Garmin y el ecosistema de actividades al aire libre.
- 🛡️ **[Estándares web](https://developer.mozilla.org/)** — Service Worker, IndexedDB, WebAuthn, FileSystemAccess API, Geolocation API. Mantenidos por miles de personas con las que nunca nos cruzaremos y a las que debemos muchísimo.

> 📜 **Cumplimiento de licencias**: los archivos incluidos en el repositorio (`lib/leaflet/`, `lib/leaflet-imageoverlay-rotated.js`, `lib/jszip.min.js`, `lib/jspdf.umd.min.js`, `lib/html2canvas.min.js`, `lib/three/`, `lib/pdfjs/`, `lib/bodoni-moda/`) conservan su licencia original; la de los iconos Lucide está en `icon/LICENSE-lucide.txt`, las de las fuentes en `fonts/`; la fuente de los emoji (`fonts/kta-emoji.woff2`, Twemoji reducido) tiene la suya al lado (`fonts/LICENSE-twemoji.txt`). Para el detalle de red (cuándo se contacta cada recurso), consulta la **[Auditoría de red](./NETWORK_AUDIT.md)** (accesible también desde la ventana de Auditoría dentro de la app).

### Al ecosistema PWA

A los navegadores (Chromium, Firefox, Safari y sus versiones móviles) que implementan los estándares modernos de la web y permiten que una simple página funcione como una app nativa sin depender de ninguna tienda.

### Al asistente de desarrollo

Buena parte del código de esta versión se ha coescrito con **Claude (Anthropic)**, un asistente de IA que ha acompañado el desarrollo durante decenas de sesiones. Es una herramienta al mismo título que Leaflet o JSZip — útil, documentada con honestidad, y que no sustituye ni la visión ni las decisiones finales (siempre del lado humano).

### A ti, que lees esta guía

Por haberte tomado 10 minutos para leer en lugar de pulsar a ciegas. Es exactamente la actitud que estos lugares exigen — **tomarse el tiempo, entender antes de actuar, respetar lo que aún no se domina**.

> Si quieres contribuir — informar de un error, hacer una sugerencia, echar una mano con la documentación — pasa por el gestor de incidencias del repositorio o por los canales habituales de la comunidad.

---

**Créditos de bibliotecas y algoritmos** — 🍃 Leaflet (cartografía interactiva) · 🔄 Leaflet.ImageOverlay.Rotated (ajuste con 2 anclas + proyección de la Vista mapa) · 📦 JSZip (lectura/escritura de los archivos ZIP) · 📤 jsPDF (exportación a PDF imprimible) · 📸 html2canvas (captura del DOM para el PDF de Briefing para bomberos) · 🧊 three.js (Vista 3D) · 📄 PDF.js (lectura de los PDF) · ✏️ Lucide (iconos) · 🎨 Twemoji (emoji de los textos, CC-BY 4.0) · 🌍 OpenStreetMap y colaboradores (datos ODbL, Vista mapa desactivable) · 🌍 IGN – Géoplateforme (fondos de mapa, Licence Ouverte 2.0) · 🌍 BRGM (datos del subsuelo, Licence Ouverte 2.0) · 🧭 Dijkstra (cálculo del camino más corto para los itinerarios) · 🌐 GPX 1.1 (intercambio para actividades al aire libre).

---

## 🔴 Advertencias importantes

### 🔐 Confidencialidad de los datos — leer en primer lugar

MyKTAMap es una herramienta de cartografía de campo que puede contener información sensible: **localización precisa de entradas, pozos, pasajes y estructuras subterráneas.**

Estos datos, si se hicieran públicos, podrían:

- Facilitar el acceso de personas no advertidas a lugares peligrosos
- Provocar una sobrefrecuentación que degrade estos espacios frágiles
- Exponer a los usuarios a acciones legales
- Poner en peligro a personas sin equipamiento

**Reglas que hay que respetar sin excepción:**

- No compartas nunca tus mapas ni tus archivos de datos fuera de tu grupo de confianza
- No publiques nunca una captura de pantalla que muestre coordenadas o ubicaciones precisas
- No dejes nunca la app abierta y visible en un dispositivo al que otras personas tengan acceso

> Estos lugares pertenecen a su historia. Su preservación depende de la discreción de quienes los frecuentan.

### ⚠️ Advertencia sobre el rastreador de posición

El tracker estima tu posición **sin GPS**, a partir de los sensores de movimiento del teléfono (acelerómetro y giroscopio). Es **experimental**:

- el error crece a medida que caminas;
- la precisión varía mucho según el teléfono y la forma de sujetarlo;
- los cambios de nivel (escaleras, escalas, pozos) solo se siguen si la **navegación inteligente** está activada y el paso está trazado; si no, recolócate al cambiar de nivel.

**Es una ayuda visual, no un sistema de navegación fiable.** Recolócalo (**📍 Modo recolocación**, menú 🧭 Tracker) en cuanto reconozcas una referencia en el mapa. Lo que hay que llevar pase lo que pase: «🆘 En caso de emergencia bajo tierra».

### 🚨 Alertas públicas (difusión en tiempo real)

El autor puede difundir a toda la comunidad **alertas de seguridad**: incendio, cierre de un acceso, gases tóxicos… Nunca mensajes comerciales.

- **Al iniciar**, una alerta en curso aparece con sus consignas: **rojo pulsante** = situación crítica, hay que leerla sin falta; **naranja** = información importante; **azul** = simple aviso. Si hay varias, una lista las ordena de la más grave a la menos grave. Una alerta **roja** siempre pasa delante: se abre sola, enseguida, aunque una alerta naranja o azul esté en pantalla o esperando su turno; esta vuelve en cuanto cierras la alerta roja.
- **Entendido** la archiva: solo vuelve si el autor la modifica o publica una nueva.
- **El botón 🚨 de la pantalla de inicio** (a la izquierda de 📖) toma el color de la alerta no leída más grave (gris si no hay ninguna), con su número cuando hay varias. Al pulsarlo vuelve a mostrar todas las alertas en curso, incluso las leídas — o **Ninguna alerta en curso**, o **Verificación imposible** sin conexión: así sabes si una alerta antigua sigue vigente.
- **En una instalación conectada a un servidor** (nunca en myktamap.fr), la ventana 🚨 puede proponer **🔔 Mostrar las alertas y novedades en el icono de la app — Activar**: no pasa nada sin ese gesto, y tu dispositivo te pide entonces tu permiso. Si lo rechazas, la línea dice **Desactivado en los ajustes del dispositivo** y no vuelve. **Nunca es un canal de seguridad**: bajo tierra, sin red, no llega nada.

### 🔒 Confidencialidad y auditoría de red

**Tus anotaciones, sesiones, mapas y datos personales se quedan en tu dispositivo: nada se envía a un servidor ni a un servicio de terceros.**

La app solo contacta con su propio sitio (carga, actualizaciones, alertas, prueba de conexión) y con OpenStreetMap, o el IGN si eliges uno de sus fondos, que proporciona el fondo de la **vista mapa** — activa por defecto, se desactiva en ⚙️ Configuración. Ese servicio ve por tanto las zonas que consultas, pero ningún dato de tus mapas. La herramienta **Subsuelo** contacta también con el BRGM y el IGN, pero solo cuando lanzas una búsqueda o pides una altitud o un corte del terreno; desde un plano, la zona enviada se amplía y se redondea. Dos casillas de ⚙️ Configuración cortan cada una su uso: **Fondos de mapa** y **Herramienta Subsuelo**.

Para comprobarlo tú mismo: ⚙️ Configuración (pantalla de inicio) › **Privacidad**:

- **📋 Ver el registro de red** — todas las peticiones de la app en directo, y si envían datos; se puede copiar, exportar o vaciar. Si una petición envía datos, o aparece una dirección externa distinta de OpenStreetMap, el IGN (`data.geopf.fr`) o el BRGM (`geoservices.brgm.fr`, `data.geoscience.fr`) (toda dirección externa se muestra en rojo, incluidas estas), **avisa al autor**: Instagram **@karma_kta** o **contact@myktamap.fr**.
- **📖 ¿Qué hace la app en la red?** — la lista de direcciones que la app puede contactar y cómo comprobarlo con tu navegador (F12, pestaña Red). La página de auditoría completa describe el estado actual; lo que cambió en cada versión está en su página «historial de versiones».
- **🔌 La pastilla «Base de datos: desactivada»**, abajo en la pantalla de inicio junto al número de versión, indica si la instalación que usas está conectada a una base de datos en línea. En myktamap.fr dice «desactivada», y así seguirá: este sitio no tiene ni base de datos ni backend. Una instalación independiente (club, equipo) puede declarar una: la pastilla cambia entonces de color y de texto. Tócala para leer su estado y abrir la lista anterior. En una instalación conectada a una base de datos dice «conectada» o «inaccesible»; si falta el módulo de conexión de esa instalación, la app muestra **«Instalación no disponible»** y permanece cerrada: inténtalo más tarde o avisa a su gestor. Con una cuenta de la instalación, tus acciones (contraseña, cerrar sesión) están arriba en **👤 Mi perfil**, y un administrador gestiona las cuentas desde **⚙️ Configuración**. **Cerrar sesión borra del dispositivo** los datos de esa cuenta (mapas de la instalación, sesiones, fotos): lo que aún no se ha enviado se avisa antes. En una instalación así: la ficha ℹ️ de un mapa local ofrece **☁️ Publicar este mapa** y después **reemplazar tu copia local** por la versión ☁️ (tus anotaciones, fotos y favoritos la acompañan); el **💾** de la fila de un mapa ☁️ lo guarda en tu dispositivo (**✅** = guardado y al día); en el tracker, **📡 Compartir mi posición en este mapa** muestra tu marcador a los demás, solo si lo marcas (es tu posición **en el mapa**, la de tu seguimiento: la app no usa el GPS). El botón **👥 Equipo**, a la izquierda del mapa, muestra quién está en el mapa, si lo consulta o lo modifica, y su posición en el mapa si la comparte (📍 Centrar, 👁️ Seguir, 〰 trazo); en la pantalla de inicio, **👥 N** en un mapa ☁️ indica que otros lo tienen abierto (**✏️**: en modificación). En la ventana **Itinerario**, **🧭 Mostrar mi itinerario al equipo** lo hace visible (en amarillo, solo lectura) para quienes ven el mapa, actualizado en cada etapa, retirado cuando lo borras y a las 24 h. En un mapa que tu acceso solo te permite consultar, las herramientas de dibujo aparecen en gris: al tocarlas se recuerda que el mapa es de solo lectura. En la pantalla de conexión de una instalación así, la pastilla bajo la tarjeta indica si la base de datos responde (tócala para comprobarlo de nuevo), y los iconos 📖 y 🆘 abren la documentación y la solución de problemas.

---

## 🚀 Primeros pasos

### 👋 Primer arranque

Tras la pantalla de inicio, se desplaza una breve presentación de **Bienvenida**: qué hace la app, cómo te orienta sin GPS, por qué nada sale de tu dispositivo. Toca **Entrar** (arriba o abajo) para llegar a la pantalla de inicio, o **Descubrir** para recorrerla. La primera vez, **Entrar** muestra antes las **condiciones de uso** que hay que aceptar. Abajo, **Descubrir la app en 1 minuto** abre la visita guiada al entrar; si no, sigue disponible en **📖 Documentación**. Esta presentación solo aparece una vez por dispositivo (y de nuevo tras «💥 Reiniciar todo»). En una instalación privada (club, asociación), la misma presentación lleva arriba un campo **Código de acceso**: puedes leerlo todo sin código, pero solo entras con él; pídeselo a la persona que gestiona la instalación. Tras 5 códigos erróneos, el campo se bloquea un rato (10 min, luego más) y muestra el tiempo restante. El **🔐 código de acceso local** no se propone al arrancar: actívalo si quieres desde **⚙️ Configuración** («🔭 Para ir más lejos»). En una instalación alojada fuera de myktamap.fr (club, asociación), la primera pantalla es más corta: el nombre y el texto de la instalación, **Entrar** (o el campo **Código de acceso**), la documentación y los idiomas.

### 📱 Instalar la aplicación en móvil (iPhone/Android)

MyKTAMap se instala como una aplicación, sin pasar por la App Store ni la Play Store:

1. Abre `myktamap.fr` en Safari (iPhone) o Chrome (Android).
2. Botón de compartir ↑ (Safari) o menú ⋮ (Chrome) → **Añadir a pantalla de inicio**, y confirma.
3. Abre siempre la app desde el icono creado: se abre a pantalla completa, sin la barra del navegador.

> ⚠️ **En iPhone, instala la app antes de memorizar tus mapas**: en Safari sin instalar, el espacio es reducido (~50 MB) y puede borrarse tras una inactividad prolongada; instalada, dispone de cerca de 1 GB duradero. Android y PC ofrecen varios GB. Si falta espacio, aparece un aviso: el mapa sigue siendo utilizable, pero tendrás que volver a seleccionar su archivo cada vez que lo abras.

### 📥 Instalar la aplicación en PC

En Chrome, abre `myktamap.fr`, haz clic en **Instalar** a la derecha de la barra de direcciones y confirma. Después abre la app desde el icono creado en tu escritorio.

### 📦 Cargar un mapa

Al abrir la app, la **pantalla de arranque** dibuja una galería (unos 4 s) y deja paso a la pantalla de inicio en cuanto está lista. Un toque, un clic o Esc la salta. Si tu dispositivo pide reducir las animaciones, aparece sin movimiento.

La pantalla de inicio ofrece:

- **▶️ Reanudar [nombre]** — vuelve a abrir el último mapa utilizado donde lo dejaste (mismo lugar, mismo zoom, mismo nivel), también después de cerrar la app; reabrir un mapa desde la lista hace lo mismo. Si el seguimiento estaba en marcha, el mapa se centra en tu última posición conocida y el seguimiento queda detenido: reinícialo con ▶️.
- **📚 Mis mapas** — todos los mapas que ya has abierto (🌐 servidor o 💾 local), del más reciente al más antiguo; los mapas disponibles en el servidor aparecen ahí solos. Una pulsación vuelve a abrir el mapa.
- **📦 Añadir un mapa** — arrastra tu archivo ZIP a la zona (o púlsala para elegirlo) y luego **▶️ Cargar este mapa**. El mapa se suma a tu lista. Una **imagen** (`.jpg`, `.png`, `.webp`) soltada ahí abre el **Generador** con la imagen como fondo: solo falta darle un nombre al mapa.
- **🏗️ Generar un mapa** — crea un mapa desde cero.

> 🔄 **Volver a importar un mapa regenerado** — si tu ZIP tiene el **mismo nombre** que un mapa de tu lista (sean cuales sean el autor y la versión), la app te pregunta qué hacer en lugar de sobrescribirlo o apilar un duplicado:
> - **🔄 Actualizar** — sustituye la entrada existente. Tu sesión, tus notas y tus enlaces entre mapas se conservan; las fotos solo se sustituyen si el nuevo ZIP las contiene.
> - **➕ Conservar ambos** — las dos versiones conviven en la lista.
> - **Cancelar** (o ✕, Esc, pulsar fuera) — no se toca nada. Es la opción por defecto.

### 📡 Uso sin conexión

Una vez que has entrado en la app con conexión (**Entrar**, o el código de acceso), MyKTAMap funciona **totalmente sin conexión**: la app guarda en tu dispositivo todo lo que necesita.

**Para preparar una salida:**

1. Abre la app **antes de salir**, con conexión.
2. Carga tu mapa. Se memoriza en la app en la primera carga (ajuste **💾 Memorizar el mapa en la app en la primera carga** de ⚙️ Configuración, activo por defecto): lo volverás a abrir desde **📚 Mis mapas** sin seleccionar de nuevo el archivo.
3. Recorre el mapa unos segundos y después ya puedes cortar la red: la app sigue funcionando.

La **pastilla** junto al número de versión, abajo en la pantalla de inicio, te dice si la app está lista: **verde**, todo está guardado para usar sin conexión; **rojo**, faltan archivos — tócala con conexión para guardarlo todo (un **📥** rojo arriba en la pantalla de inicio también te lo recuerda). **Naranja**: guardado en curso, o sin red para terminarlo; **gris**: el estado no se puede comprobar (navegación privada, modo incógnito, primerísima carga).

Cuando existe una versión nueva y tienes conexión, la app te propone actualizarla; los mapas que guardaste sin conexión se quedan en el dispositivo.

---

## 🆘 En caso de emergencia bajo tierra

🧭 **Por dónde empezar, según tu situación:**

| Tu situación | La herramienta | Dónde encontrarla |
|---|---|---|
| Quiero **salir lo antes posible** | 🚨 Salida de emergencia | botón 🚨 de la barra superior |
| Sé dónde estoy, pero me entra el pánico: necesito **mi posición y mi rumbo en muy grande** | 🔆 Vista XL | menú 🧭 Tracker, botón rojo |
| **Ya no sé dónde estoy** | ⛑️ Estoy perdido | menú 🧭 Tracker, botón naranja |
| **Otra persona está perdida**, coordino equipos | 🚑 Modo Rescate | 🔭 Para ir más lejos › 🚑 Modo Rescate |

### 🎒 Los reflejos, antes que cualquier herramienta

- **Avisa siempre a alguien en superficie antes de bajar**, con tu hora estimada de regreso. Es la regla de oro.
- Lleva un **mapa en papel** (o el mapa impreso), una **brújula física** — la del teléfono la falsean el suelo y las armaduras metálicas —, un hilo de Ariadna si hace falta y una **linterna frontal con pilas de repuesto**, además de una linterna de reserva.
- Bajo tierra, no confíes nunca solo en tu teléfono: puede averiarse, quedarse sin batería, y su tracker puede desviarse.
- Si tienes cobertura (a menudo cerca de los pozos y las bocas de registro), avisa a alguien en superficie **antes** de que se agote tu batería.

### 🚨 Salida de emergencia — encontrar la salida más cercana

Para salir **ya**, sin pensar: herida, batería baja, fallo de luz. Pulsa **🚨** en la barra superior (a la derecha, junto a 📖 Modo Historia), o di «**sortie**» al comando de voz 🎤 (disponible solo en francés; el botón solo aparece si la app está en francés).

**Lo que busca la app**: los puntos marcados como salida abierta — **Acceso a cantera abierto** (`cao`), **Pozo de peldaños abierto** (`peo`), **Escalera de servicio abierta** (`eso`) — además de los etiquetados `entrée` y la etiqueta integrada «🚪 Punto de entrada del mapa». Las variantes **cerradas** (`caf`, `pef`, `esf`) se ignoran: un punto marcado como cerrado nunca se te propondrá. Si el mapa no tiene ninguna salida reconocida, un mensaje te recuerda estas etiquetas.

**Lo que se muestra**: la app calcula el **camino real** por las galerías, incluso de un nivel a otro por las uniones del mapa. La ventana **🚨 Salida de emergencia** muestra la más cercana, su distancia y su nivel (N0, N1…), un botón **🧭 Trazar la ruta** y un desplegable **▾ Ver las N otras salidas**, ordenadas por distancia.

- Una vez trazada la ruta, el **banner de guiado** te dice qué hacer en cada cruce; en la salida de emergencia no se puede cerrar, aunque el guiado esté desactivado. Si te desvías, su botón pasa a **Salida más cercana desde aquí** (ver «🪧 Guiado» en el itinerario).
- Una salida marcada **Distancia en línea recta — camino no verificado** (tarjeta con línea discontinua) no tiene camino calculado: se coloca bajo **No confirmadas**, y si ninguna salida tiene camino verificado, un banner rojo lo dice primero. Cuidado: puede ser inaccesible (muros, planta aislada).
- Una salida cuyo camino pasa por una zona **colmatada** o **derrumbada** se coloca después de las que la evitan, y la ventana lo indica (ningún otro camino la evita).

**Desde dónde parte el cálculo**: desde tu posición actual, en cuanto el seguimiento está activo o te has situado una vez desde que abriste el mapa («📍 Estoy aquí», recolocación, portal, sesión restaurada); la ventana indica cuál. Si **nunca** te has situado, la app pregunta **¿Dónde estás?**: toca tu posición en el mapa. Ese toque también recoloca el seguimiento, para que la ruta y la visualización XL partan del mismo lugar.

**Dónde termina**: en un plano multinivel, **🧭 Ir allí** desde la ficha de un punto hace terminar la ruta en el **nivel del punto**, aunque estés mirando otro nivel (punto entre niveles: el nivel mostrado si lo comunica), como **📍 Estoy aquí**.

Una vibración confirma la salida encontrada o te avisa si no hay ninguna, aunque **📳 Vibración háptica** esté desactivada. Todo se calcula en tu dispositivo, sin red.

### 🔆 Vista XL

Sabes dónde estás, pero te entra el pánico y necesitas lo esencial **en muy grande**: reorientarte, localizar un pozo cercano, comprobar tu rumbo, dictarle tu posición a alguien. En el menú **🧭 Tracker**, el botón rojo **🔆 Vista XL (posición + rumbo)** abre una pantalla completa que cabe sin desplazarse:

- 🗺️ **Un minimapa** que ocupa casi toda la pantalla, muy ampliado y centrado en ti, con los **colores de tu leyenda**, tu ruta, **los puntos del mapa y los tuyos** (del nivel mostrado) y la misma orientación que el mapa en modo «mapa orientado».
- 🖐️ **Puedes desplazarlo y hacer zoom con los dedos** para mirar más lejos. En cuanto lo mueves, deja de seguirte y vuelve a ponerse con el **Norte arriba**; el botón **🎯 Recentrar** lo devuelve a ti y reanuda el seguimiento y la orientación.
- 📍 **¿Reconoces un punto?** Tócalo: una burbuja muestra su nombre, su tipo y su nota. **📍 Estoy aquí** reajusta tu seguimiento sobre él, exactamente como la burbuja de un punto en el mapa — la forma de corregir una deriva sin salir de la pantalla. El mapa se recentra entonces en ti.
- 🧭 **Una brújula gigante** colocada sobre tu posición, que indica tu rumbo en tiempo real. La primera vez, el navegador pide acceso a los sensores de orientación: acepta, si no, se queda congelada.
- 🪧 **La próxima indicación del guiado en grande** («En 40 m, girar a la izquierda»), si hay una ruta trazada y el seguimiento está activo. Ante un desvío, **Ver las opciones en el mapa** te devuelve al banner.
- 🔋 **Una línea de estado** arriba a la derecha: tu batería (si **🔋 Nivel de batería** está activado en ⚙️ Configuración), el estado del tracker y de la brújula. El nombre del mapa está bajo el título.
- 📋 **Tus coordenadas GPS, si tu mapa está georreferenciado**: el icono 📋 al final de la línea de estado abre una burbuja que las muestra **en muy grande**, legibles a un metro — las que se dictan a los equipos de rescate —, con una línea que indica si es tu posición seguida, tu última posición conocida o la **posición de salida del mapa, nunca confirmada**. Su botón **📋 Copiar mi posición** copia solo las coordenadas (`48.856600, 2.352200`), listas para pegar en un SMS o una app de mapas. ⚠️ Si tu posición nunca se confirmó, la burbuja lo dice pero el mensaje no: díselo también a quien escribas. Mapa sin georreferenciar: sin icono, no se muestra ninguna coordenada.

La pantalla sigue el tema de la app, no se apaga mientras está abierta y también cabe en horizontal. Para salir: el botón grande **↩️ SALIR DE LA VISTA XL**, siempre abajo, o **Esc** en ordenador (si hay una burbuja abierta, Esc cierra primero la burbuja).

### ⛑️ Estoy perdido

Ya no sabes dónde estás. En el menú **🧭 Tracker**, el botón naranja **⛑️ Estoy perdido — Modo urgencia** estima la **zona donde puedes encontrarte**, a partir de tu última posición segura, el tiempo transcurrido y lo que ves a tu alrededor. Es una ayuda geométrica: no sustituye a los reflejos de arriba.

#### 📚 Primero, las buenas prácticas

El bloque desplegable **📚 Buenas prácticas**, arriba de la ventana, las recuerda:

- **🧘 Mantén la calma (primero)** — detente, respira. El pánico hace perder las referencias y malgasta luz y energía. Come o bebe un poco si tienes algo.
- **🗺️ Orientación** — **vuelve sobre tus pasos** en lugar de intentar llegar a tu destino. Busca los **ejes principales** (galerías de rodadura, galerías rectas, vías férreas) que llevan a referencias conocidas. Oriéntate con la brújula en cada cruce. **Escucha**: tráfico, metro, agua que corre indican una dirección.
- **🔦 Luz y recursos** — pon tu linterna en modo ahorro enseguida, guarda tu linterna de reserva, bebe un poco pero raciona.
- **📡 Comunicación** — en cuanto tengas cobertura, avisa a la superficie: **📋 Copiar el informe** prepara el mensaje.
- **📍 Si decides esperar** — instálate en un lugar **identificable** (pozo numerado, sala con nombre) y marca tu ubicación para que te encuentren. Quédate donde estás si **nadie sabe que estás ahí**.
- **⚠️ Lo que no hay que hacer** — no sigas el agua (las diaclasas llevan a pasos peligrosos), no intentes un paso desconocido porque «sube», no te fíes del tracker (se desvía, sobre todo bajo estrés).

Estos principios generales no sustituyen ni la formación ni el equipo.

#### 🎯 Estimar la zona

1. **📍 Última posición conocida** — donde estabas seguro de estar: busca un punto del mapa por su nombre, o **📍 Clic en el mapa**, o **🧭 Posición del tracker** si el seguimiento está activo.
2. **⏱️ Tiempo transcurrido** — de 1 a 90 minutos. Más allá, la zona se vuelve demasiado amplia: mejor dar la alerta.
3. **🏃 Velocidad de marcha supuesta** — el radio de la zona es velocidad × tiempo. Son las mismas velocidades que las del itinerario, y tu elección se guarda en este dispositivo.

| Opción | Velocidad | Radio para 10 min |
|---|---|---|
| 🤕 **Herido** — progresión dificultada | 2 km/h | ~333 m |
| 🐌 **Lenta** — estrechamientos, exploración | 3 km/h | ~500 m |
| 🚶 **Normal** *(por defecto)* | 5 km/h | ~833 m |
| 🏃 **Rápida** — recorrido conocido | 7 km/h | ~1167 m |

4. **🔮 Indicios visuales** (opcional pero muy útil) — lo que ves, separado por comas: *bidón de agua, boceto de ariete, pozo roto*. La app los busca en el nombre, la descripción y las etiquetas de todos los puntos del mapa.
5. Pulsa **🎯 Calcular la zona**.

**En el mapa**:

| Elemento | Significado |
|---|---|
| **Círculo naranja pulsante** | La zona de búsqueda |
| **📍 verde pulsante** | Tu última posición conocida |
| **🔮 violeta pulsante** | Un indicio encontrado **dentro de la zona** — lo más importante |
| **· gris** | Un indicio encontrado **fuera de la zona**, descartado |
| **Círculo violeta interior** | Tu posición más probable, en el centro de los indicios de la zona (si hay al menos uno) |

Si la zona supera el mapa, un banner naranja lo indica («podrías estar en cualquier sitio»): reduce el tiempo o añade indicios. Cambiar la velocidad recalcula la zona al instante.

**Ejemplo** — saliste del último pozo conocido hace 20 min y ves un boceto «Ariete» y un bidón: elige el pozo, 20 min, `ariete, bidón`. Si un punto «boceto Ariete» cae dentro de la zona, un círculo violeta lo señala.

**Después**:

- **📋 Copiar el informe** — un mensaje listo (mapa, posición, tiempo, indicios, posición probable, hora) para enviar por SMS o radio.
- **✅ Eliminar la zona y guardar mi posición supuesta** — retira la zona y coloca un punto ⚠️ en la posición probable, que puedes exportar como cualquier otro punto.
- **🗑️ Borrar la zona y cerrar** — lo retira todo, sin crear ningún punto.
- **👁️ Cerrar** (o ✕, o pulsar fuera) — cierra la ventana pero deja la zona en el mapa para explorar; al reabrir ⛑️ recuperas tus ajustes.

---

## 🗺️ Usar el mapa

### 🧭 Presentación de la interfaz

**Arriba**, una barra fija:

- la **rosa de los vientos** a la izquierda vuelve a la pantalla de inicio;
- el **nombre del mapa** abre **🗂️ Cambiar de mapa** (ver más abajo);
- los **contadores** 📍 puntos · 🛣️ trazados · ⬛ zonas · 🏛️ estructuras · 📸 fotos abren **📊 Detalles de la sesión**;
- a la derecha: **📖** Modo Historia, **🌍** fondo de mapa bajo el plano, OpenStreetMap o IGN (mapa georreferenciado, ver «🌍 Vista mapa»), **🚨** Salida de emergencia, **🔋** batería.

**Abajo**, una barra de estado reúne lo que está en curso: 📐 medición, 📏 distancia total de los trazados, 🗺️ itinerario (distancia, tiempo, ritmo — tócalo para abrir el itinerario) y el indicador **🧭 tracker** (ON · pasos · distancia durante el seguimiento; tócalo para abrir el menú del Tracker). Pasa a una segunda línea si no cabe todo; el botón ▾▴ la reduce.

**A los lados**, las dos barras laterales contienen las herramientas. La interfaz está organizada en **15 grupos** repartidos en las **dos barras laterales** — izquierda: ⭐ Favoritos, 📚 Ayuda, ⚙️ Ajustes, ⬇️ Cargar, ⬆️ Guardar, 📊 Editor de datos, ⏪ Historial; derecha: 🔍 Búsqueda, 🧭 Rastreador, 📐 Medición, ✏️ Edición, ⬛ Suelo y relieve, 🛣️ Trazados, ⬛ Zonas, 🏛️ Estructuras. Arriba de la barra derecha, **≡ Filtros** y después el **botón del cubo** de la 🧊 Vista 3D:

| Grupo | Icono | Para qué sirve |
|---|---|---|
| **Favoritos** | ⭐ | Tus puntos marcados como favoritos, a un clic |
| **Ayuda / Documentación / Leyenda** | 📚 | Ayuda, documentación, leyenda de iconos |
| **Ajustes** | ⚙️ | Ajustes del mapa: escala, Norte, georreferenciación, tracker, visualización… *(clic directo)* |
| **Búsqueda** | 🔍 | Encontrar un punto, un trazado, una zona o una estructura *(clic directo)* |
| **Cargar / Importar** | ⬇️ | Importar una sesión o un GPX (abre directamente el selector de archivos) |
| **Exportar** | ⬆️ | Un lanzador: imagen (PNG / JPEG, PDF, GeoTIFF), sesión, actualización del mapa, exportación externa (KMZ / GPX / GeoJSON) |
| **Editor de datos** | 📊 | Abre la ventana de herramientas de datos: abrir y modificar (mapa actual, ZIP, JSON), comprobar y limpiar, dibujar a partir de la imagen, transformar |
| **Historial** | ⏪ | Deshacer (`Ctrl+Z`) / Rehacer (`Ctrl+Y`) |
| **Rastreador** | 🧭 | **Menú a pantalla completa** de fichas: seguimiento, recolocación, Mi posición, brújula, itinerario, guiado, emergencias |
| **Medición** | 📐 | Medir una distancia o una superficie, **calcular la distancia total de los trazados** y el **⛏️ volumen explotado** de un sector, borrar |
| **Edición de puntos** | ✏️ | Añadir tus propios puntos *(clic directo: interruptor ON/OFF)* |
| **Suelo y relieve** | ⬛ | Elevar o rebajar el suelo de una galería (relleno, masa sin explotar, hueco, agujero que desemboca en el nivel de abajo), zona de unión |
| **Trazados** | 🛣️ | Trazar galerías principales, secundarias, caminos, uniones |
| **Zonas** | ⬛ | Trazar zonas colmatadas, de derrumbe, agua o inaccesibles |
| **Estructuras** | 🏛️ | Pilares, muros y frentes de explotación |

**Cómo funciona:**

- **Un solo grupo abierto a la vez**; tocar fuera lo cierra.
- **Mientras un modo está activo** (medición, añadir puntos, trazado, zona, recolocación), el grupo sigue abierto y su icono muestra el modo en curso. Solo puede haber un modo activo a la vez.
- **Abrir una ventana por encima** (Ajustes, Filtros, Documentación…) desactiva el modo en curso. El tracker, en cambio, sigue funcionando, y la ficha de un punto que acabas de colocar no interrumpe la edición.
- Los paneles Trazados, Zonas y Estructuras se abren en el centro de la pantalla.
- El botón **≡** en lo alto de cada barra la pliega sin detener los modos activos; en horizontal en el móvil, la barra se desplaza si sobresale.

#### 📊 Detalles de la sesión

Un clic en los contadores de arriba abre el **panel de control** del mapa:

- en cabecera, **✅ Guardado hace N s** (en rojo si el guardado falla);
- los totales (y el reparto por nivel en un mapa multinivel), y luego todos tus puntos, trazados, zonas, estructuras y fotos;
- las otras medidas: 📐 medición, 🗺️ itinerario y sus etapas, 🧭 seguimiento;
- **📔 Salida en curso**: 🏁 Cerrar, 🧭 Afinar la traza, abrir el cuaderno. Si no hay ninguna salida en curso, el botón **📔 Iniciar una salida** abre una en este mapa — incluso cuando «Llevar un cuaderno de mis salidas» está desmarcado en ⚙️ Configuración (entonces es la única forma de registrar una). Una sola salida a la vez;
- **⭐ Favoritos**: exportar los de este mapa o todos, importar;
- **📦 Backups recientes** de este mapa: ↻ Restaurar, 📆 Snapshot ahora, 🗑️ Vaciar todo — cada eliminación pide confirmación. Las copias de **otra versión de este mapa** (reimportada o renombrada) también aparecen, marcadas con 📂, y se restauran en el mapa abierto;
- **💾 Memoria de sesiones**: tus sesiones viven en el espacio que el navegador concede a la app en tu dispositivo — una parte de su espacio libre, compartida con tus mapas, tus fotos y tus copias de seguridad (ya sin el límite de 5 MB desde el 10/10/2026; tus sesiones existentes se trasladaron ahí automáticamente). El indicador muestra su llenado y los mapas cuya sesión más pesa; al 80 %, la app te avisa al abrir un mapa. Para liberar espacio: exporta tu sesión (**⬆️ Exportar → 💾 Exportación completa**) y luego borra la sesión o las fotos de un mapa antiguo, o quita un mapa que ya no uses. Si el navegador rechaza este almacenamiento (algunas navegaciones privadas), tus sesiones se quedan en el almacenamiento antiguo limitado a ~5 MB, y el indicador lo muestra;
- **🗑️ Borrar la sesión**: el mismo borrado que la ventana «Sesión anterior restaurada» (ver 🧹 Borrar y corregir), en cualquier momento. En un mapa ☁️ de solo lectura, el botón dice «Nada que borrar: este mapa viene del servidor»;
- el botón **📊 Estadísticas globales** (informe copiable, CSV, PDF, e **Informe de salida**: eliges el periodo, lo que contiene y una nota, y luego PDF, JSON o texto para pegar).

### 🗺️ Leer el mapa

- **Pellizca** para hacer zoom, **arrastra** para moverte (o usa los botones **+** / **−** arriba a la izquierda).
- **Girar dos dedos** hace pivotar el mapa (Mayús + rueda en un ordenador); el botón **norte**, abajo a la izquierda (encima de la brújula si está abierta), lo endereza. Una herramienta de dibujo, la medición o la recolocación lo enderezan; 🔃 Mapa orientado toma el control durante el seguimiento. Para impedirlo: ⚙️ Configuración de la pantalla de inicio › Mapa › **Bloquear la rotación del mapa**.
- **Tocar un icono** abre la ficha del punto; **tocarlo dos veces** hace zoom sobre él (como el botón «Ir» de la ficha).
- Los iconos se reducen al alejar el zoom para mantenerse a la escala del mapa, en el plano y también en los mapas OSM (Vista mapa y mapa de la pantalla de inicio). Para conservar un tamaño fijo: ⚙️ Configuración de la pantalla de inicio → Mapa → «📐 Adaptar el tamaño de los iconos al zoom».

#### 🌐 Coordenadas GPS en las fichas

Si tu mapa está **georreferenciado**, la ficha de cada punto (los tuyos y los del mapa) muestra sus coordenadas, por ejemplo `🌐 48.85660° N, 2.35220° E`, con una precisión de 1 m aproximadamente. El botón **📋** las copia en formato `lat, lng`, listas para pegar en una aplicación de mapas o en un SMS — práctico para transmitir la ubicación de un pozo que acabas de añadir. La ventana **Añadir un punto** ya las muestra, con el mismo botón, antes incluso de guardar. Los trazados, zonas y estructuras no tienen una coordenada única, así que no tienen línea GPS. Mapa no georreferenciado: sin línea.

Un punto que tiene un **punto preciso** (🎯, ver más abajo) da la posición de ese punto preciso, no la de su icono: la línea indica entonces **Punto preciso** (una gatera: el centro de su trazado). La misma línea y el mismo botón en la ficha de un punto de la **Vista mapa** y del mapa de la pantalla de inicio.

#### 📍 Puntos de referencia medidos

¿Estás encima de un pozo con el teléfono? Abre su ficha y toca **Registrar mi posición** (en cualquier punto, sin pasar a modificación). **GPS del dispositivo**: la precisión se muestra en directo; el punto se guarda solo en cuanto el GPS está estable (tres lecturas seguidas a ±10 m o mejor, en el mismo sitio). Bajo cubierta o entre edificios, **Guardar de todos modos** toma la mejor lectura recibida. **Escribirla a mano**: pega coordenadas en decimal (`lat, lon`) o en grados, minutos, segundos (con N, S, E, O), y su precisión en metros si la conoces. El punto y el mapa **no se mueven**: la posición sigue viniendo de la calibración del plano. El registro se guarda aparte, en la lista de **puntos de referencia medidos** del plano. **Un punto solo tiene un punto de referencia**: medir otro (o vincularle uno) pregunta si sustituye al anterior, con la fecha y la precisión de ambos; si dices que no, nada cambia. Si la posición medida está a más de 500 m del plano georreferenciado, la app te avisa antes de guardar («No guardar» es la opción por defecto, «Guardar igualmente» sigue siendo posible); un plano sin georreferenciar no tiene este control. Si el plano está georreferenciado, la ficha del punto avisa luego cuando la calibración se aleja de tu medida más que su precisión + 10 m, por ejemplo «Punto medido a 23 m de la posición del plano»; por debajo, no se muestra nada. La lista se gestiona en ⚙️ Ajustes › Georreferenciación › **Puntos de referencia medidos**: verla, quitar un punto, **Exportar (JSON)**, **Importar un archivo** (fusionado con la lista: gana la versión más reciente de cada punto y, si hay varios para un mismo punto, se queda el más reciente) y **Vaciar** (con confirmación). «Borrar la sesión» no la vacía. Eliminar un punto **conserva su punto de referencia** (el mensaje de eliminación lo dice): la lista lo pone al principio, en «puntos de referencia sin punto» («Punto eliminado», o «Punto no encontrado» si no está en este plano), con **Vincular a un punto** (la ventana se aparta, toca el punto correcto en el mapa) o Quitar; deshacer la eliminación lo vuelve a vincular. Un punto solo oculto (filtro, nivel) no aparece ahí. El Generador la incluye en el plano (sección Georreferenciación, modo avanzado: número, Importar, Vaciar), y **🔄 Actualizar el mapa** añade automáticamente los puntos medidos en este dispositivo (por sí solos bastan para lanzar la actualización). En solo lectura, la lista solo se consulta y se exporta. En una instalación conectada a un servidor, la lista de un plano compartido también se comparte: un punto medido, importado o quitado llega a los miembros que ven el plano. Un plano sin ellos se abre como antes.

#### 🔄 Cambiar de mapa

El **nombre del mapa**, arriba, abre **🗂️ Cambiar de mapa**: el mapa en curso, los mapas recientes y **📚 Ver todos mis mapas** para volver a la pantalla de inicio. Al cambiar, tu sesión se **guarda automáticamente**. Para cerrar sin hacer nada: ✕, clic fuera o **Esc**.

### ≡ Filtros

El botón **≡** arriba a la derecha del mapa abre **≡ Filtros de visualización**. Cada casilla actúa en el mapa al instante:

| Sección | Qué filtra |
|---|---|
| 🖼️ **Capas de imagen** | La imagen del mapa y sus capas adicionales; bajo la casilla **Mostrar el plano base** y bajo cada capa, un control **Opacidad** (10 a 100 %) para ver el otro nivel a través (por ejemplo, atenuar el plano para ajustar el nivel −1 encima), guardado para este mapa en este dispositivo y aplicado por la exportación de imagen (sin efecto en la detección ni en la vista 3D) |
| 📊 **Capas de datos** | Las capas incluidas con el mapa, y **Anotaciones del plano** (todo lo dibujado en el plano: tus añadidos y, en una instalación compartida, los de tu equipo; desmarcarla los oculta sin borrar nada) |
| 🏗️ **Niveles M-LVL** | Mapas multinivel: nivel activo (para dibujar) y niveles visibles — sincronizado con la ventana Niveles |
| 🏷️ **Tags de los puntos** | Los tags realmente presentes en el mapa, con su recuento |
| 🛣️ ⬛ 🏛️ **Tipos** | Tipos de trazados, de zonas y de estructuras, incluidos los tuyos |

- Cada sección se pliega y tiene sus botones **👁️ Todo** / **🚫 Ninguno**.
- **🔄 Mostrar todo** vuelve a mostrarlo todo: tags, tipos, capas y niveles.
- Los mismos filtros valen en la **🧊 Vista 3D**: su botón ≡ abre este panel.
- Abajo, **Filtros activos: …** recuerda lo que está filtrado; el botón ≡ también indica cuándo hay elementos ocultos.
- Los filtros se **recuerdan por mapa**: los recuperas al volver a ese mapa, y un mensaje te lo indica.
- Lo que estás dibujando sigue visible, aunque desmarques su tipo.

*Ejemplo: para ver solo dos clases de pozos, 🏷️ Tags de los puntos → 🚫 Ninguno, y vuelve a marcar los dos tags que quieras.*

> 🔄 **Corregir una capa de datos** — una capa incluida con el mapa se puede ocultar pero no editar. El botón **🔄 Modificar** de su fila la copia en tu sesión, donde se aplican todas tus herramientas (por ejemplo 🔄 Convertir este objeto); la original se oculta («en modificación — mostrar de todos modos» permite comparar). Antes de actuar, la app te indica cuánto espacio ocupará la copia y cuánto ocupan ya tus sesiones. **↩️ Restaurar** descarta tus cambios; **💾 Exportar** genera el archivo corregido de **esa capa sola**, para devolverlo al mapa mediante 🏗️ Generador → «Modificar un mapa», botón «Elegir» en la fila de la capa: sustituye el contenido anterior. Lo que has dibujado tú no forma parte de él (la app te dice cuántos objetos quedan fuera del archivo), salvo si lo vinculas: **➕ Integrar añadidos**, en la fila de la capa, lista tus dibujos del mapa por familia (nada marcado de antemano, «Marcar todo», filtro «Creado por» en una instalación conectada); los objetos elegidos salen entonces en el archivo de la capa, y ⏪ lo deshace. Un objeto integrado pertenece a la capa: restaurarla también lo retira, y la ventana de restauración dice cuántos. Borrar la sesión restaura las capas abiertas para modificar; reimportar tu sesión en este mapa las vuelve a poner en modificación. En una instalación conectada, «Borrar la sesión» te deja elegir: **borrar solo en este dispositivo** (las capas abiertas para modificar por el equipo vuelven desde el servidor, todavía en modificación) o **devolver también las capas al equipo** (vuelven a su original para todos, y los retoques que los demás no hayan exportado en esas copias se pierden). En una instalación conectada, una capa abierta para modificar por otra cuenta aparece también así en tu lado, y restaurarla la restaura en todos los dispositivos (una copia modificada después se queda, marcada como duplicado).
>
> 🔄 **Actualizar el mapa** — para pasar tu trabajo al mapa mismo: **⬆️ Exportar → 🔄 Actualizar el mapa**, o el botón al principio de las capas en **≡ Filtros**. **1.** Las capas en modificación están marcadas: cada una reemplaza su archivo. **2.** Tus objetos dibujados a mano se agrupan por etiqueta (los puntos, según su primera etiqueta) o por tipo (trazados, zonas, estructuras); para cada grupo, elige una capa del mapa, una **capa nueva** (le das un nombre) o «Dejar en la sesión». **3.** El Generador se abre en modo Modificar, ya rellenado con el ZIP actual del mapa, esas capas y tus fotos: revisa y genera (si el ZIP del mapa no está en el dispositivo, te pide que lo sueltes). Con el **teselado V2**, la app te avisa y **cierra el mapa durante la generación** para liberar memoria (tu sesión queda guardada): **🔄 Reemplazar** o **☁️ Publicar** lo vuelven a abrir en su nueva versión; si no, lo recuperas en la pantalla de inicio (**Reanudar**). Si no cambias la imagen del mapa, sus teselas se **reutilizan tal cual**: la generación tarda unos segundos, incluso en un mapa muy grande, y la imagen no pierde nada de una versión a otra. Si la reemplazas y el dispositivo no puede abrirla completa (memoria insuficiente), la generación se **rechaza con un mensaje**: genera entonces este mapa en un ordenador. **4.** Mapa importado: **⬇️ Descargar** o **🔄 Reemplazar el mapa en la app** (mismo mapa: tu sesión, tu calibración y tus fotos siguen vinculadas). Mapa de una instalación conectada: **☁️ Publicar la nueva versión** si tu derecho lo permite; si no, descargas el ZIP para quien gestiona el mapa. Mapa del sitio: descarga, para transmitir a su administrador. Tras un reemplazo o una publicación, la app propone **devolver las capas** (a todo el equipo en una instalación conectada) y **quitar de tu sesión los objetos pasados al mapa**; si no, aparecen duplicados. Un objeto modificado después de generar se queda en tu sesión, y la app lo indica. La misma regla vale si reabres a mano en el Generador (modo Modificar) el ZIP de un mapa de una instalación conectada, por ejemplo el de su ficha ℹ️: la app lo reconoce y propone **☁️ Publicar la nueva versión** de ese mapa (o te explica quién publica); **Publicar como mapa nuevo** crea una copia aparte, solo si lo eliges. ZIP retocado o nombre compartido por varios mapas: la app pregunta **¿Qué mapa actualizar?** entre los mapas que gestionas (o «Ninguno: publicar como mapa nuevo»); si varios mapas llevan ese nombre, ninguno queda preseleccionado: elige el correcto (carpeta, versión y fecha de apertura los distinguen).

### 🗺️ Leyenda

**📚 Ayuda / Documentación / Leyenda → Leyenda** muestra todos los iconos que la app reconoce (incluso los que tu mapa no usa), así como los trazados y las zonas, ordenados por categoría.

#### 🎨 Personalizar la leyenda

En la Leyenda, **✏️ Modificar**. Para cada tipo de trazado, zona o estructura:

- **Renombrar**: tu nombre («Principal» → «Gran galería») se muestra en todas partes — leyenda, fichas, estadísticas, filtros.
- **🎨 Color**: un cuadrado por línea; dos para las zonas, pilares y muros (relleno y borde). El color se aplica al instante en todas partes: mapa, exportaciones de imagen, PDF y KMZ, estadísticas, Vista mapa. **↺** restablece los colores originales. Si no eliges borde, una zona toma una versión más oscura de su relleno; una zona *Inaccesible* recoloreada pierde su trama.
- **👁️ Ocultar** retira la entrada solo del recuadro de la leyenda. Para ocultar objetos en el mapa, usa **≡ Filtros**.
- **➕ Añadir una entrada** crea tu propio tipo (trazado, zona, estructura, icono) con su color, dibujable al momento. Atajo: la línea **Nuevo tipo…** de los menús Trazados, Zonas y Estructuras, que selecciona el tipo creado.
- **🗑️ Eliminar** uno de tus tipos: si aún hay objetos que lo usan, la app te dice cuántos antes de confirmar.
- **Cambiar el icono** de un icono tuyo: el botón de imagen de su línea abre la galería o los archivos del dispositivo. La imagen, reducida a 64 px, sustituye al icono al momento en el mapa y viaja con tu sesión, tus exportaciones y «Actualizar el mapa». Una imagen ilegible se rechaza con un mensaje. Los iconos de los tipos integrados no se cambian.
- **Hacer editable**: un mapa más antiguo puede llevar etiquetas de nombre corto («pozo_norte»), listadas al final de los iconos. Este botón la convierte en un icono tuyo, con la misma etiqueta, llamado «Pozo norte»: puedes renombrarlo y cambiar su imagen; los puntos conservan su etiqueta.

Todo se guarda **por mapa** y viaja con tus exportaciones (sesión, capa de datos, ZIP Avanzado). Si hay objetos que usan un tipo ausente de la leyenda, un aviso en cabecera de la Leyenda los cuenta: se muestran con un color de reserva hasta que vuelvas a crear o reimportar la entrada.

---

## 🔍 Búsqueda unificada

El botón **🔍** de la barra lateral, o **Ctrl+K** (`Cmd+K` en Mac), abre **🔍 Búsqueda unificada**. Ctrl+K de nuevo la cierra.

### ⚙️ Cómo funciona

1. Escribe tu búsqueda: los resultados aparecen a medida que escribes, **agrupados por categoría** — 📍 Puntos · 🛣️ Trazados · ⬛ Zonas · 🏛️ Estructuras.
2. Elige con **↑** / **↓** y luego **Intro**, o toca un resultado.
3. El mapa se centra en él: un círculo alrededor de un punto, un resaltado de unos segundos para un trazado, una zona o una estructura, y se abre su ficha.

**Qué se busca**: en un punto, su nombre, su identificador, sus tags, su descripción y su estado; en un trazado, una zona o una estructura, su nombre, su tipo y su nivel. La búsqueda cubre tus añadidos **y** las capas incluidas con el mapa. Ignora los acentos y las mayúsculas («aeration» encuentra «Aération»).

**Filtros bajo el campo** (se reinician cada vez que la abres):

- **Categoría** — Puntos, Trazados, Zonas, Estructuras, con su recuento;
- **Capas** y **Tags** — solo para los puntos.

Varias opciones en una misma línea se suman (una **u** otra); de una línea a otra, se combinan (una **y** otra). **✕ Borrar los filtros** los retira.

### 🌐 Pegar coordenadas GPS

En un mapa **georreferenciado**, pega coordenadas en el formato `48.856600, 2.352200` (copiadas de una aplicación de mapas):

- hay un punto muy cerca → **🎯 Ir al punto**;
- si no → **➕ Crear un punto aquí**, que abre la ficha de un nuevo punto en ese lugar.

Si la posición cae fuera del mapa, o si el mapa no está georreferenciado, un mensaje lo indica (con un atajo a ⚙️ Ajustes → 🌐 Georreferenciación).

### 🔎 Búsqueda multiplano

Para buscar un punto en **todos tus mapas** sin abrirlos:

- **desde la pantalla de inicio**: la barra de búsqueda 🔎 en lo alto de la pantalla. Los resultados (mapas y puntos) aparecen a partir de 2 caracteres; **Intro** o 🔎 abre la búsqueda completa;
- **desde el mapa**: en la búsqueda, el botón **Buscar en todos los mapas**, que conserva lo que has escrito.

La app lee los puntos de cada mapa in situ, mostrando su progreso. Cada resultado lleva el **nombre de su mapa**. Un clic abre el mapa correcto, en el nivel correcto, centrado en el punto (tras confirmar si ya hay un mapa abierto); el botón **↩️ Volver** te lleva de vuelta a donde estabas.

---

## 📍 Rastreador de posición

El tracker estima tu posición **sin GPS**, con los sensores de movimiento del teléfono (pasos y dirección). Todos sus botones están en el grupo **🧭 Tracker**.

### 🧭 Menú del Tracker

El botón **🧭 Tracker** (o el indicador 🧭 de la barra de abajo) abre una **ventana a pantalla completa de fichas grandes**, en tres secciones. Cada ficha cierra la ventana al actuar.

| Sección | Fichas |
|---|---|
| **Seguimiento** | ▶️ / ⏹️ Iniciar / detener · 📍 Modo recolocación · 🎯 Mi posición (vuelve a centrar el mapa en ti) · 🔓 Suspender el bloqueo en trazado: la posición puede salir de las galerías durante 30 segundos, 1 minuto, 10 minutos o hasta reactivación (candado abierto en la barra inferior) |
| **Herramientas** | 🧭 Brújula · 🗺️ Calcular una ruta · 🪧 Guiado del itinerario · 🔃 Mapa orientado · ▶️ Sobrevolar el itinerario (atenuada sin itinerario calculado) · ⚙️ Ajustes (los ajustes del tracker, más abajo) |
| **Emergencia** (fondo rojo) | ⛑️ Estoy perdido · 🔆 Vista XL · 🚑 Modo Rescate — ver 🆘 En caso de emergencia bajo tierra |

Navegación inteligente (bloqueo en trazado), mapa orientado, itinerario a través de varios mapas, replay y mapa de calor son opciones desactivadas por defecto → 🔭 Para ir más lejos.

### ▶️ Iniciar el seguimiento

1. Toca **▶️**. La primerísima vez en el dispositivo, la app propone los **primeros pasos con el tracker** (abajo): **Seguir la guía** o **Iniciar directamente**. Después, la primera vez tras cada recarga de la app, una ventana recuerda que el tracker es **experimental** (deriva) y propone **📱 Mantener la pantalla encendida**, marcada de entrada: una pantalla que se apaga son pasos perdidos. Confirma con **Entendido — Iniciar**.
2. En el teléfono, acepta el acceso a los sensores de movimiento.
3. Tu icono (un cono azul) aparece en el punto de partida y apunta en tu dirección de marcha (hacia el Norte cuando el seguimiento está detenido); un trazado registra tu camino.
4. **⏹️** detiene el seguimiento.

> ⚠️ La deriva se acumula: **recolócate aproximadamente cada 50 m** sobre una referencia del mapa. Las armaduras metálicas falsean la brújula del teléfono — lleva una brújula de verdad.

El comando de voz «démarre le tracker» (solo en francés) sigue el mismo camino: la guía la primera vez, y luego la ventana de aviso mientras no la hayas confirmado desde la recarga de la app.

### 🎓 Primeros pasos con el tracker

Cuatro pasos cortos, en un panel colocado abajo a la izquierda del mapa (el mapa sigue utilizable):

1. **Antes de salir**: el recordatorio de que el tracker es experimental, **Mantener la pantalla encendida**, y luego **Permitir los sensores** (el teléfono puede pedirte el consentimiento).
2. **La brújula**: el rumbo mostrado debe ser hacia donde miras; si no, calíbrala (**Estoy mirando al Norte**, o la rosa girada a mano, como en la brújula ampliada).
3. **Estoy aquí**: toca el mapa en el lugar donde estás. **Elegir un punto** te deja abrir la ficha de un punto cercano y tocar **Estoy aquí**.
4. **Tus pasos**: longitud del paso, sensibilidad y ritmo, los mismos ajustes que los Ajustes del tracker (para todos tus planos). **Calibrar la sensibilidad (20 pasos)** se propone, nunca se impone.

Cada paso tiene **Saltar** y **Anterior**; el último botón, **Iniciar el seguimiento**, inicia el seguimiento (sin volver a mostrar el aviso si hiciste el paso 1). La cruz cierra el panel sin iniciar. Tu elección (seguir la guía o iniciar directamente) se recuerda en el dispositivo: la propuesta no vuelve. Para repetirla: **Ajustes del tracker → Repetir la guía**, o **❓ Ayuda → Primeros pasos con el tracker**.

### 📍 Recolocar tu posición

En cuanto reconozcas una referencia:

1. Toca **📍** (el botón se ilumina);
2. toca el lugar del mapa donde te encuentras.

El icono se coloca allí, el trazado vuelve a empezar desde ese punto y el modo se cierra solo. Otra forma: el botón **📍 Estoy aquí** en la ficha de un punto. En un plano multinivel, te coloca en el **nivel del punto**, aunque estés mirando otro nivel (para una escalera o un pozo entre niveles: el nivel mostrado si lo comunica). Si el punto está al lado de la galería, el icono del seguimiento se coloca en la galería de su nivel, la misma que en la vista 3D (todos los tipos de trazado, a menos de 10 m), no en la roca: en aquella cuya pared está más cerca, nunca al otro lado de la roca; si ya está dentro de una galería, se queda donde lo pusiste. El punto no se mueve. Si su nivel no tiene ningún trazado, se coloca en el lugar transitable del plano más cercano (a menos de 10 m). Un lugar que tocas en el mapa (modo recolocación, « ¿Dónde estás? ») se toma tal cual: el icono va exactamente allí, eres tú quien sabe dónde está.

**Plano multinivel**: si una galería, una zona o una estructura de **otro nivel** pasa a menos de **10 m** del lugar tocado (o un paso entre niveles como una escalera o un pozo), la app pregunta **¿En qué nivel estás?**: una opción por nivel encontrado, con su profundidad si está indicada, el nivel mostrado marcado por defecto. El seguimiento pasa al nivel elegido y el mapa lo muestra. **Cancelar** no recoloca nada: vuelve a tocar el mapa. Nada de otro nivel cerca → sin pregunta, se mantiene el nivel mostrado. La misma pregunta aparece cuando la app pregunta **¿Dónde estás?** (salida de emergencia, «Ir allí», guiado). Una vez conocida tu posición, «Ir allí», la salida de emergencia y «Recalcular desde aquí» parten del **nivel del seguimiento**, no del que estás mirando; «🧭 Trazar la ruta» hacia una salida de otro nivel te lleva hasta allí.

### 🧭 Brújula

La ficha **🧭** muestra una rosa de los vientos arriba a la izquierda del mapa, incluso con el tracker parado. Su **N** apunta siempre al Norte, sea cual sea la orientación del teléfono. Tócala para agrandarla (rumbo en grande y ángulo exacto); ✕ la cierra.

**Para comprobar los sensores**, sujeta el teléfono en plano, con la parte superior en tu dirección de marcha:

| Caminas hacia… | La N de la rosa está… |
|---|---|
| el Norte | arriba |
| el Este | a la izquierda |
| el Sur | abajo |
| el Oeste | a la derecha |

Si no coincide, el campo magnético está perturbado (chatarra, armaduras): recolócate en cuanto puedas y desconfía del trazado.

**¿Norte incorrecto en tu dispositivo, incluso lejos de cualquier metal?** En la brújula ampliada, **Calibración de la brújula** corrige el error, solo para este dispositivo. Necesitas conocer el Norte con otra brújula (otro teléfono, una brújula de aguja):

- **Estoy mirando al Norte**: ponte de cara al Norte que indica la otra brújula, con la parte superior del dispositivo delante de ti, y toca el botón. La rosa muestra entonces el Norte.
- O gira la rosa a mano: **−90°**, **−5°** y **−1°** a la izquierda, **+1°**, **+5°** y **+90°** a la derecha, hasta que su N sea correcta (**±1°** para terminar al grado).
- **Cada orientación de pantalla tiene su calibración** (vertical, horizontal y sus versiones invertidas): gira el dispositivo y repite para las demás. Una línea indica la orientación actual y otra las ya calibradas.
- La calibración vale para todo lo que lee el rumbo: la brújula, el icono del tracker, el Plano orientado, la vista 3D y el guiado. **Restablecer** (tras confirmación) borra todas las orientaciones. La misma calibración está en los ajustes del tracker, sección **Brújula**.
- Dispositivo sin brújula, o sensores denegados: la calibración lo indica y no guarda nada. **Activar los sensores** pide el acceso si aún no se ha pedido; un rechazo se levanta en los ajustes del navegador.

### 🧊 Vista 3D

El plano **en relieve alrededor de tu posición**, como si estuvieras allí, iluminado por una linterna frontal.
Tu nivel y los que están justo encima y debajo, a 40 m alrededor de ti por defecto (ajuste 🔭 Alcance).

#### ▶️ Abrir y cerrar

- **Abrir**: el **botón del cubo** de la barra derecha, justo debajo de **≡ Filtros**.
- Un indicador espera mientras se abre (más tiempo la primera vez). Después sigue disponible sin conexión.
- **Botón en gris**: ningún plano abierto, o plano sin escala (⚙️ Ajustes → Mapa). Tocarlo explica por qué.
- Un navegador que no puede mostrar 3D lo indica al abrirla.
- **Arriba**, una sola fila: **✕**, **≡** junto a él, **🚨**, **❓** (la ayuda de la vista 3D) y **⚙️**. Los mensajes de la app aparecen debajo de esta fila.
- **El tracker no se mueve** mientras te desplazas en 3D, ni el nivel mostrado en el mapa.
- **Cerrar**: ✕ (arriba a la derecha) o Esc. Esc cierra primero un ajuste, una ficha o una ventana abiertos.
- Al cerrar, si el seguimiento está activo y te has desplazado o has cambiado de nivel, **📍 ¿Estoy aquí?** propone recolocarlo donde te detuviste, nivel incluido. **Sí** también conserva el itinerario tal como lo dejó la vista 3D. **No** no cambia el tracker y vuelve a poner el itinerario que tenías antes de abrir la vista 3D, idéntico (si no había ninguno, se retira el trazado en 3D). Sin la pregunta (seguimiento detenido), se conserva el itinerario de la vista 3D. Esta recolocación es un salto: no convierte tu sesión en una salida de campo en 📔 Mi cuaderno.
- **Al salir**, el mapa se coloca donde estabas en 3D: centrado en tu posición, en el nivel de la 3D, sea cual sea tu respuesta.

#### 🕹️ Desplazarse

**En el teléfono**

- **🕹️ Joystick**: pon el pulgar en la mitad izquierda de la pantalla y aparece debajo.
- Desliza hacia arriba para avanzar, hacia abajo para retroceder, de lado para un paso lateral.
- Más lejos, vas más rápido. Mantenido en el borde más de medio segundo, **corres**.
- Arrastrar en la mitad derecha gira y levanta la vista.
- ¿Prefieres el pad? ⚙️ Ajustes › Pantalla › **🕹️ Pad clásico en la vista 3D** (para este dispositivo).

**En el ordenador**

- Mantén el pad ▲ ▼ ↶ ↷ ◀ ▶, flechas o WASD, o arrastra sobre la escena.
- **Más rápido**: mantén Mayús, o deja ▲ pulsado más de medio segundo.

**Lo que te para**

- Con la anchura de un cuerpo, chocas contra pilares, muros y frentes (personalizados incluidos) en modo Estructuras, contra las paredes en modo Galería, contra ambos en modo Mixto (en una cámara, solo las estructuras).
- En las tres representaciones, un **Colmatado** o un **derrumbe** también te para, salvo a lo largo de un trazado que lo cruza: ahí la galería está excavada dentro y se pasa. Una zona **⛔ inaccesible** te para siempre, incluso sobre un trazado.
- Si sales desde dentro de una de ellas, vuelves al borde y puedes seguir.
- Un **suelo elevado** no te para de por sí: subes encima por su pendiente. La vista se agacha si quedan menos de 1,8 m bajo el techo, te arrastras por debajo de 1 m, y el paso se detiene donde quedan menos de 0,5 m (siempre puedes dar media vuelta).
- Es solo en 3D: el mapa, la ruta, el guiado y el tracker no los tienen en cuenta (la ruta ya evita las zonas ⛔).

#### 🧭 Seguimiento o 🕹️ Libre

- **🧭 Seguimiento** (elegido al abrir si el tracker está activo): la vista sigue tu posición y **gira con tu teléfono**, como 🔃 Mapa orientado.
- Mover el joystick o tocar un botón de desplazamiento pasa a **🕹️ Libre**. Arrastrar sobre la escena solo inclina la mirada arriba / abajo.
- ⚙️ › Vista › **Desplazarse** alterna entre ambos. Una pastilla 🧭 / 🕹️ arriba a la izquierda lo muestra siempre.
- Tracker detenido: 🧭 aparece en gris y explica por qué.
- Quieto, la vista no se vuelve a dibujar (batería), aunque la brújula tiemble un poco.

#### ⚙️ Ajustes

**⚙️** abre los ajustes de la vista, en cuatro partes: **Vista**, **Gráficos**, **Referencias** y **Niveles** (esta última solo si tu plano tiene varios niveles o agua).

- **En el teléfono**: un panel en la parte baja de la pantalla (a la derecha si sujetas el teléfono en horizontal), con una pestaña por parte. La galería sigue visible encima: ves enseguida el efecto de cada ajuste.
- **En tableta y ordenador**: una ficha bajo ⚙️, las cuatro partes una debajo de otra.
- **ⓘ** escribe lo que hace cada ajuste, debajo de él; tócalo otra vez para ocultar estas explicaciones.
- Se cierran con ⚙️, la cruz, Esc o un toque en la vista.

**Vista**

- **Desplazarse**: 🕹️ Libre o 🧭 Seguimiento, ver arriba.
- **Mirar**: **En la galería**, a la altura de los ojos, o **Desde arriba, editar** — es la vista **✏️ Edición** (o la tecla V): te ves desde arriba, y se maneja como un mapa.
- ✏️ **Zoom** (de 6 a 150 m de distancia): pellizca con dos dedos, rueda del ratón, teclas = / - o botones **+ / −** abajo a la derecha (casilla **Botones de zoom** de la pantalla de inicio, desactivada por defecto). Al alejar, el suelo (y el plano en el suelo 🗺️ si está activado) se extiende con la vista; pilares, muros y puntos siguen dibujados hasta 100 m alrededor del centro de la vista, para no cargar el teléfono.
- ✏️ **Inclinación** (de casi vertical a rasante): desliza dos dedos juntos hacia arriba o abajo, **Mayús + rueda**, RePág / AvPág o, con la misma casilla, los botoncitos ▲ ▼ junto a + / −. El ⌖ se queda siempre.
- ✏️ La Edición, su zoom y su inclinación se conservan para este plano en este dispositivo: los encuentras al volver a abrir la 3D, incluso tras recargar la app (en tu lugar, sin herramienta elegida). Un juego que prohíbe la Edición abre a la altura de los ojos sin borrar esta elección.
- ✏️ **Cámara libre**: desliza un dedo (o el ratón) para mover la vista, como un mapa; tu lugar, tu tracker y tu silueta no se mueven. Dos dedos que giran giran la vista (en PC: clic derecho o Ctrl + arrastrar, ↶ ↷). **⌖** (abajo a la derecha) te devuelve a tu lugar; también caminar (joystick, teclado, flechas) o volver a la altura de los ojos. En Edición, el joystick solo ocupa la esquina inferior izquierda.
- ✏️ **Sobrevuelo**: en Edición, nada bloquea tu lugar (pilares, muros, cavas cerradas). Al volver a la altura de los ojos, si estás dentro de un obstáculo, sales de él.
- ✏️ **Nivel** (plano de varios niveles): ▲ / ▼ a la izquierda cambian el nivel que muestra la 3D, sin pasar por una escalera; el mapa y el tracker conservan el suyo.
- ✏️ Los paneles de los puntos siguen legibles incluso alejados; desde muy lejos, solo conservan su icono (como en el mapa), uno solo donde se superponen (peligro y favoritos primero), y el nombre vuelve al acercarte. Tocar un icono abre la ficha, a tamaño normal.
- **Representación**: Mixto, Estructuras o Galería (ver más abajo). Guardada para este plano; por defecto, la elegida por el autor del plano en el Generador, si no Mixto.
- **⛏️ Altura** de las galerías: el botón muestra la altura actual y abre **−** / **+**, de 1,5 a 20 m (de 0,1 en 0,1 m hasta 5 m, luego 0,5 m). En un plano con varios niveles, cada nivel tiene su altura: el botón abre la ventana **Niveles: profundidad y altura** (la misma que en ⚙️ Ajustes), encima de la vista; al cerrarla, la escena toma los nuevos valores.
- ⛏️ Es la altura **del nivel mostrado**, la de ⚙️ Ajustes › Mapa › 📉 Niveles, que ⛏️ Volumen explotado también propone. En un plano de un solo nivel, cambiarla aquí o en ⛏️ Volumen explotado cambia las demás; en un plano con varios niveles, solo se cambia en ⚙️ Ajustes. La escena se rehace en el sitio, sin moverte; al pasar a otro nivel (🪜, seguimiento), la vista toma la altura de ese nivel.
- **Capturar**: guarda lo que ves como imagen PNG (sin los botones), para compartirla o insertarla en un informe; nombre `myktamap-vue3d-AAAAMMDD-HHMMSS.png`. En iPhone y iPad se abre la hoja para compartir (Guardar en Archivos, Mail, Mensajes…); en los demás, el archivo se descarga.
- **Add-ons** (abajo, junto a **Capturar**, visible si hay al menos uno activado): lanza un juego basado en la vista 3D, como **Cavale**, un juego libre a pie o en coche por tus galerías (transeúntes, policía, coches). Antes de la partida, la casilla «Sangre» muestra u oculta la sangre. Al volante, en una pantalla táctil, mantén el dedo en el botón **Acelerar** (a la derecha) y dirige con el joystick (hacia abajo: frenar). Necesita un plano con estructuras y al menos 10 POI accesibles. Un interruptor por add-on en ⚙️ Configuración › Add-ons.

**Gráficos**

- **Texturas** (menú desplegable, se guarda en este dispositivo): cinco grados, cada uno contiene el anterior. El cambio es inmediato y te quedas en tu lugar; bajo el menú, una línea dice qué hace el grado elegido.
  - **Colores de la leyenda**: sin texturas.
  - **Baja** (por defecto en el teléfono y la tableta): piedra, roca, bloque de hormigón, tierra y escombros a su tamaño real (ver más abajo).
  - **Media** (por defecto en el ordenador): texturas más finas y un grano de detalle cuando miras de cerca. Más pesada para un teléfono (apertura más larga, más memoria).
  - **Alta**: además, sombras suaves al pie y en lo alto de las paredes, roca de los pilares y de los frentes ligeramente irregular y dibujada como una caliza explotada a mano (bancos que siguen de un pilar a otro, marcas de herramienta, algunas grietas y sílex), muros construidos piedra a piedra (juntas hundidas, piedras retranqueadas, aristas desportilladas), **metal oxidado y madera gastada** (escaleras de mano, rejas, barandillas, pasamanos, puertas de cantera), **cascotes al pie de las paredes** (piedrecitas, nunca en medio del paso), derrumbes en grandes bloques amontonados, rellenos de tierra apisonada con piedras medio enterradas, suelo gastado y alisado a lo largo de los trazados, techo ligeramente abombado con algunas grietas raras, sin motivo que se repite, **coladas de calcita** y regueros húmedos, raros, sobre la roca, lámpara más real (centro más claro, borde suave, luz reflejada). **El agua** conserva su color, su orilla se funde con el suelo, el fondo de un charco se ve y el de un agua profunda se pierde; la **piedra mojada**, un poco más oscura, bordea el agua. Actúa en las tres representaciones (en Galería no hay pilares ni frentes: solo lo llevan las galerías). Es solo dibujo: las medidas, el itinerario y lo que detiene tus pasos siguen siendo los del plano. Es pesado: si la vista va a tirones, baja un grado.
  - **Ultra** (nunca elegido de oficio): Alta, con la lámpara en la mano, un poco a la derecha y más abajo que tus ojos: pilares, muros y piedras proyectan su **sombra** en el suelo y en las paredes. Justo debajo, **Posición de la lámpara**: **En la mano** (por defecto) o **Frontal**, en la frente, con sombras más discretas porque quedan casi ocultas tras los objetos; la elección se guarda en este dispositivo. En el agua en calma, la roca se **refleja** suavemente, sobre todo cuando miras a ras del agua. Es el grado más pesado, para los aparatos potentes.
- **🔭 Alcance**: un cursor de 15 a 100 m (40 m por defecto) ajusta hasta dónde ves. La niebla negra, la lámpara y el decorado siguen. Más lejos es más pesado para el teléfono. Se guarda en este dispositivo.
- **💡 Lámpara**: un cursor de 20 a 230 % (100 % por defecto) ajusta la fuerza de la linterna frontal; cuanto más fuerte, más lejos alumbra. Se guarda en este dispositivo.
- **🔦 Haz**: un cursor de 40 a 160° (71° por defecto) ajusta la anchura del haz; cuanto más ancho, más se funde su borde en la oscuridad. Se guarda en este dispositivo.
- **☀️ Pleno día**: un sol rasante, siempre del mismo lado (el noroeste del plano, o su esquina superior izquierda si el norte no está calibrado): las caras vueltas hacia él quedan claras, las demás más oscuras, y se lee el relieve de pilares y juntas; una ligera niebla clara aclara lo lejano. Tu linterna sigue encendida con su ajuste (bájala al 25 % para que sea discreta). Funciona también en ✏️ Edición (sin marcar: la luz plana para dibujar). Se guarda en este dispositivo.
- **🛡️ Limitar el alcance (anticaídas de memoria)**: marcada por defecto (alcance hasta 100 m, alejamiento de ✏️ Edición hasta 150 m). Desmárcala (una pregunta te avisa: en un plano grande, el teléfono puede bloquearse por falta de memoria) para ver **todo el plano**: el cursor 🔭 Alcance pasa enseguida a su nuevo paso «Todo el plano», ✏️ Edición se aleja hasta mostrar el plano entero y la niebla desaparece. En el teléfono, la casilla vuelve a marcarse cada vez que se abre la vista; en el ordenador, sigue desmarcada.

**Referencias**

- **Brújula**: la ficha la muestra o la oculta, para este dispositivo. Abajo a la izquierda, su **N** indica el norte real, según la calibración del norte del plano, y gira con tu vista. Plano sin norte calibrado: muestra la parte superior del plano y lo indica.
- **🗺️ Minimapa** (activado por defecto): un pequeño plano redondo arriba a la derecha, **norte arriba**, centrado en ti, con una flecha que sigue tu mirada. Muestra tu nivel con los mismos filtros que el mapa (zonas que bloquean, pilares y muros, trazados, todos los puntos mostrados, peligros, salidas, pasos hacia otro nivel), tu itinerario y la próxima indicación (con, en puntos magenta, el otro itinerario comparado o que sigue dibujado, donde difiere), y en contorno pálido los niveles justo encima y debajo. **Tócalo** para ampliarlo (vuelve a tocar para cerrarlo); **pellízcalo** (o usa la rueda) para ver más cerca o más lejos. Oculto en ✏️ Edición. Durante una partida de juego, el panel del juego pasa a la izquierda, bajo sus indicadores, para dejarle sitio. Se guarda en este dispositivo.
- **🪧 Guiado**: el mismo interruptor que la ficha 🪧 Guiado del menú del Tracker, en el mapa como en 3D (desactivar uno desactiva el otro). Desactivado — aquí, en el menú del Tracker o con la ✕ de la banda —, la vista 3D no muestra ni la banda de indicaciones ni los chevrones del suelo; la ruta, sus etapas y 🏁 siguen dibujadas. Una salida de emergencia y el sobrevuelo de la ruta se muestran siempre.
- **Líneas en el suelo** (activado por defecto): los trazados dibujados en el suelo, el ribete de las galerías y los círculos de las intersecciones. Desactivado, el suelo queda desnudo en los tres renderizados; tu itinerario sigue dibujado, y el mapa, sus filtros y el minimapa no cambian. Se guarda en este dispositivo.
- **🗂️ Fichas**: marcado, tocar un pilar, muro, zona o trazado abre su ficha; desmarcado, no se abre nada (la vista se mueve como siempre, la pulsación larga sigue ajustando). Un punto siempre abre la suya. Desmarcado por defecto en el teléfono, marcado en el PC; recordado en este dispositivo.
- **📍 Puntos hasta**: un cursor de 5 a 100 m (15 m por defecto) ajusta hasta dónde se muestran los carteles de los puntos al caminar; se desvanecen al acercarse al límite. Al final del todo, «Alcance» los muestra tan lejos como ves. Los **peligros**, las **salidas**, tus compañeros, las marcas y la llegada del itinerario se ven siempre en todo el alcance; durante una emergencia o en Modo Rescate, todos los puntos también. Sin efecto en ✏️ Edición. Se guarda en este dispositivo.

**Niveles**

- **🏗️ Niveles** (plano de varios niveles): **Vecinos**, por defecto, muestra también los niveles justo encima y justo debajo del tuyo, a su profundidad real (📉 Niveles); **Todos** muestra todos los niveles (más pesado para el teléfono); **El mío**, solo tu nivel. Los ves por un pozo, al final de una galería en pendiente o en ✏️ Edición, sin sus carteles. Sus propios pozos y galerías en pendiente también se ven, cortados a medio camino hacia un nivel que no muestras. Siempre caminas por tu nivel y solo cambias de nivel por un paso, una galería en pendiente o ▲ ▼. Dos niveles que se entrelazan (separación negativa, 📉 Niveles) comparten su volumen: donde uno de los dos tiene una galería, está abierto, sin muro entre ambos; un pilar, un muro o un frente del otro nivel que sube hasta tu altura te bloquea, aunque no se muestre. Una galería del nivel de arriba siempre tiene suelo, incluso por encima de la tuya: solo se pasa de una a otra por un suelo rebajado « Hasta abajo », una zona de unión o un paso (▲ ▼). Ese suelo tiene un grosor (en modo Mixto, también fuera de tus galerías): 50 cm, o el grosor de forjado ajustado para ese nivel (📉 Niveles), dejando al menos 70 cm por encima de tu suelo (menos espacio: sin suelo de arriba sobre tus galerías); según el espacio que queda, pasas por debajo de pie, agachado o a rastras, como bajo un suelo elevado. En modo Estructuras, ese suelo cubre la zona de las capas de imagen del nivel de arriba (todo el mapa si no tiene): tu nivel queda cerrado a esa altura hasta que pongas una abertura. En el teléfono, vuelve a Vecinos cada vez que se abre la vista; en el ordenador, tu elección se queda. **🌫️ Niveles en transparencia** (activado por defecto, ajuste de este dispositivo): en ✏️ Edición, los niveles de abajo se ven más oscuros que el tuyo y los de arriba transparentes (ves por dónde pasan sus galerías, no tapan el tuyo ni molestan a tus toques); tu suelo se vuelve transparente (Texturas en «Colores de la leyenda»: negro donde no hay nada debajo) o velado (🧱 encendidas, un nivel de abajo mostrado) para ver debajo; sigue opaco en el nivel más profundo, en El mío con texturas, o con el 🗺️ plano en el suelo. Sigues dibujando y tocando tu propio suelo. Apagado, los de abajo conservan sus colores, los de arriba no se muestran (taparían el tuyo) y tu suelo sigue opaco. A la altura de los ojos, el nivel justo encima y el justo debajo se ven a través de tu techo y tu suelo, donde una de sus galerías pasa en vertical: una franja velada muestra por dónde pasa, y ves de verdad la galería al pasar justo debajo o justo encima. Tu suelo sigue sólido (siempre caminas y tocas el tuyo); nada hacia un nivel que se entrelaza con el tuyo. «Solo activo» (≡ Filtros) oculta todos los demás niveles, en todos los casos.
- **Techo sobre el agua** (plano con agua, guardado para este plano): **Siempre**, el techo baja con el fondo del agua; **Solo Inundada**, solo baja sobre una zona inundada; **Nunca**, se queda a su altura en todas partes.

- Durante una partida, el juego fija el alcance y la lámpara (40 m y 100 %, mucho más al volante en Cavale); los puntos vuelven a 15 m, el haz a 71° y Pleno día se apaga (ajustes en gris), y luego vuelven tus ajustes. Tocar **🚨 Salida de emergencia** cierra el juego.

#### 🏛️ Las tres representaciones

**🏛️🛣️ Mixto** (por defecto)

- Pilares, muros y frentes levantados allí donde los hay.
- Los trazados como galerías **solo donde no hay ninguna estructura alrededor** (las galerías de enlace).
- Una estructura cercana a **un solo lado** (un pilar, un frente que bordea la galería) solo abre ese lado: la pared de enfrente se queda, y un tramo corto de pared se une a la estructura en cada extremo, sin rendija.
- Entre estructuras a **ambos lados** (una cámara), el trazado pierde sus paredes: la galería **se abre** al entrar en la cámara, sin pared de fondo ni trozo de pared entre dos pilares.
- Una estructura atravesada en el trazado también la abre.
- Chocas contra las estructuras, y contra las paredes de las galerías donde están dibujadas. En una cámara, ya no hay paredes.
- Zonas y puntos siguen la regla de la galería en las galerías, la de las estructuras en las cámaras.

**🏛️ Estructuras**

- Pilares, muros y frentes de explotación levantados a la altura de galería del nivel (⚙️ Ajustes › Mapa › 📉 Niveles, o ⛏️ Volumen explotado en un plano de un solo nivel; si no 2 m).
- Zonas colmatadas hasta el techo, derrumbes en volumen (60 % de esa altura), excavados a lo largo de los trazados que los cruzan; zonas ⛔ inaccesibles, suelos elevados y rebajados a su altura.
- **Agua a su profundidad**: la superficie queda al nivel del suelo y el fondo se excava debajo según la profundidad elegida en la ficha de la zona — Charco 0,15 m, Rodillas-muslos 0,6 m, Profunda 1,5 m (sin profundidad: un charco). Se baja a pie por una orilla en pendiente suave (más empinada en un agua corta) y se camina por el fondo; un agua muy corta es menos profunda que su nivel. Sobre el agua, el techo se queda a su altura. En agua profunda la cabeza pasa poco a poco bajo la superficie: vista bajo el agua, azulada, y la lámpara alcanza menos. Un agua **Inundada** tiene el techo rebajado hasta bajo la superficie (un sifón, incluso corta), de piedra mojada; se puede cruzar en 3D, pero el itinerario nunca la toma. El ajuste **Techo sobre el agua** de los ajustes de la vista 3D, guardado para este plano en este dispositivo, cambia este comportamiento: **Siempre** (el techo baja con el fondo de toda agua, se conserva la altura de la galería), **Solo Inundada** (por defecto, lo que se acaba de describir) o **Nunca** (ningún techo baja: un agua Inundada se llena hasta el techo, se pasa bajo el agua y desde la orilla se ve como un muro de agua). El Generador puede dar el valor por defecto de un plano. La superficie ondula y refleja tu lámpara mientras haya agua en pantalla. Bajo un nivel cercano, el fondo se detiene antes de perforarlo. En un **suelo rebajado**, el agua queda en el fondo del hueco: su superficie al nivel del suelo del hueco y su fondo excavado debajo; una pendiente del suelo rebajado sale del agua y forma su orilla. Un agua que desborda del hueco se corta en su borde: la parte de dentro queda en el fondo del hueco, la de fuera en el suelo de la galería, con el borde del hueco entre las dos. Un agua **Inundada** que desborda del hueco es la excepción: sigue siendo un solo sifón, con la superficie al nivel del suelo de la galería también dentro del hueco, el techo baja una sola vez y el borde del hueco queda bajo el agua. En un suelo en pendiente o un suelo elevado, el agua sigue siendo una lámina posada en el suelo. **Pendientes del agua**: en la burbuja de la zona de agua, la línea plegada **Pendientes (n)** y **Colocar una pendiente** funcionan como en un suelo rebajado: toca el borde por el que se entra y luego el punto donde la pendiente llega al fondo (**Sin fin**: la longitud de orilla habitual). Sin pendiente puesta, la orilla suave rodea toda el agua, como antes. En cuanto se pone una pendiente, solo las pendientes bajan con suavidad; todos los demás bordes son **a pico**: en 3D, ahí se cae al agua y se sale aupado, como por un borde recto de un suelo rebajado (o a pie por una pendiente). Unos galones que apuntan al fondo las muestran en el mapa; la leyenda los explica. El itinerario solo tiene en cuenta la profundidad del agua.
- Trazados e itinerario en el suelo.
- Puntos en carteles, siempre visibles (un punto levantado dentro de un pilar se muestra contra su cara), más pequeños y pálidos a lo lejos, y difuminados muy cerca de ti para no tapar la vista. El punto más cercano muestra encima de su cartel la primera foto de su ficha («1/3» si tiene varias); tócala para abrir la ficha y todas sus fotos.

**🛣️ Galería**

- Los trazados se convierten en galerías, sin las estructuras: principal 2,5 m de ancho, secundario 2 m, camino 1,7 m, trazado personalizado 2 m.
- Cruces abiertos, codos, fondos de saco cerrados, una franja en el suelo del color del trazado.
- Paredes de sillería (Texturas en «Colores de la leyenda»: del color de su trazado).
- Las zonas se detienen en las paredes: donde el tubo cruza un colmatado o un derrumbe, sus paredes son de relleno o de escombros y se pasa; una zona ⛔ inaccesible tiende una cortina roja rayada de lado a lado.
- Solo se muestran los puntos a menos de 10 m de un trazado (salas incluidas), contra la pared.

**🧱 Texturas**

- Paredes de las galerías: sillería (hiladas de bloques, juntas irregulares, relieve con la lámpara). La sillería conserva su tamaño sea cual sea la altura de la galería.
- Pilares y frentes de cantera: roca bruta (la masa caliza dejada en su sitio: relieve, matices, finos estratos, grietas y marcas de herramienta, sin juntas); la 2.ª masa es la misma roca, en un tono apenas más cálido; para distinguirla bien de la 1.ª, pon Texturas en «Colores de la leyenda». Una estructura personalizada lleva la roca. El pilar hecho a mano es de la misma roca pero en hiladas: de 6 a 10 filas de bloques apilados, algo desplazados, juntas oscuras, cada pilar distinto y el mismo en cada apertura.
- Muros: bloque de hormigón, a su tamaño real (un bloque mide 50 cm, sea cual sea el muro). Un muro trazado en línea es de sillería, del mismo tono que las paredes de las galerías.
- Arcos de sostenimiento: piedra de sillería del mismo tono que las paredes de las galerías, en todas partes — dovelas de piedra labrada, pilares en la piedra de las paredes y, sobre el arco, una mampostería de mampuestos más rústica.
- **Colmatado**: tierra y arena caliza compactadas, mezcladas con piedras y bloques de caliza angulosos medio enterrados.
- **Derrumbe** (hundimiento): un amontonamiento de grandes bloques rotos y agrietados, con poca tierra.
- **Suelo elevado**: se camina sobre un suelo apisonado un poco más oscuro que el de la galería (parte superior y pendientes); sus bordes rectos muestran el corte del relleno, en tierra y piedras. Un suelo rebajado toma la piedra del suelo.
- Colmatado y derrumbe están a su tamaño real y no cambian de forma. Una zona personalizada conserva su color.
- Texturas en «Colores de la leyenda»: cada estructura y cada zona recupera el color de la leyenda, el tuyo incluido; las paredes de las galerías toman el color de su trazado (en un cruce, el del trazado más ancho); suelo y techo quedan negros (el 🗺️ plano en el suelo sigue visible encima).
- La madera, la piedra y el relleno de los accesos (más abajo) también siguen este ajuste.

#### ↕️ Pasos y accesos

Cada paso o acceso tiene su volumen, donde está.

**Pasos entre niveles**: 🪜 cambia de nivel. Un pozo no te para, salvo su brocal (pozo con peldaños, pozo sin peldaños); una escalera también se sube y se baja a pie.

- ![](../../icon/jes.png) **Escalera entre niveles**: una escalera de caracol (peldaños de 20 cm alrededor de un núcleo macizo, una barandilla de metal a lo largo de los peldaños) en una caja redonda de 2 m, en un nicho al lado de la galería. Nada de la caja sobresale por encima del nivel de llegada. Si llega a la roca, se excava un nicho redondo a su alrededor: abierto hacia una galería a 1 m o menos, sin salida más allá. Donde llega sin nicho (una sala, el fondo de una galería), un brocal redondo rodea la boca, abierto del lado por el que se sale de la escalera, con una barandilla del lado de la sala.
- ![](../../icon/jpe.png) **Pozo con peldaños entre niveles**: un pozo cuadrado de piedra, con su escala. En el nivel desde el que baja, un brocal bajo (40 cm) lo rodea y te para, salvo del lado de la escala, que queda abierto para bajar; donde da a una sala, lo bordea una barandilla de metal, nunca contra una pared. Lo mismo para el pozo con peldaños abierto.
- ![](../../icon/jps.png) **Pozo sin peldaños entre niveles**: un pozo de cuerda, contra la pared. En el nivel desde el que baja, un brocal bajo (40 cm) lo cierra por completo, con una barandilla del lado de la sala; 🪜 « Bajar » sigue propuesto desde el borde del brocal.
- ↕️ **Trazado de unión**: una galería en pendiente que recorres a pie. El suelo va del suelo de un nivel al del otro, de un extremo al otro del trazado (con las profundidades de los niveles si las has introducido; si no, una altura de galería y 2 m de roca por nivel). Una cinta de su color recorre el centro del suelo.

Dónde y cómo se dibuja un paso:

- Se abre **en el suelo** hacia un nivel de abajo, **en el techo** hacia un nivel de arriba, ambos para un paso entre tres niveles, con un marco dorado en el suelo. Va de un nivel a otro a su **profundidad real** (📉 Niveles): la escalera sube o baja hasta el suelo del otro nivel, el pozo atraviesa la roca entre los dos. Sin profundidades indicadas, 2 m de roca separan dos niveles.
- Su cartel tiene un borde del color de las uniones y la marca **↕**. Sigue legible hasta 1 m.
- Se dibuja **en la galería** de cada nivel, del lado de su punto, aunque el punto esté al lado para que el mapa se lea bien (galería a menos de 10 m).
- Una conexión validada de ese nivel da el lugar exacto. Cerca de un cruce gana la galería más cercana; una conexión validada lo decide.
- Una **escalera** se aloja en un nicho al lado de la galería (del lado de su punto), nunca en medio; una conexión validada fija dónde a lo largo de la galería.
- Se entra en la escalera desde la galería, por su rellano. Al final de un callejón sin salida, prolonga la galería.

**Hacia la superficie**: nada te para.

- ![](../../icon/peo.png) **Pozo con peldaños abierto**: un pozo con peldaños abierto en el techo, con la luz del día arriba del todo. 🪜 si da servicio a varios niveles.
- ![](../../icon/eso.png) **Escalera de servicio abierta**: una escalera de caracol abierta en el techo, con la luz del día arriba del todo. 🪜 si da servicio a varios niveles.
- ![](../../icon/pa.png) **Pozo de ventilación**: un pequeño tubo con rejilla, solo en el techo. No se toma.
- La luz del día se ve en el nivel más alto al que da servicio el pozo o la escalera. Más abajo, se abre como un paso entre niveles.

**Accesos sin paso**: ninguno lleva a otro nivel.

- ![](../../icon/esf.png) **Escalera de servicio cerrada**: el volumen de la escalera abierta, cerrado arriba por una losa oscura.
- ![](../../icon/pef.png) **Pozo con peldaños cerrado**: el volumen del pozo abierto, cerrado arriba por una losa oscura.
- ![](../../icon/pb.png) **Pozo tapado**: una losa de mampostería a ras del techo.
- ![](../../icon/pc.png) **Pozo inyectado**: la boca llena de relleno, un cono de escombros en el suelo, empujado contra la pared del lado del punto. **Chocas con el cono, pasas a su lado**: siempre deja sitio para un cuerpo.
- ![](../../icon/psf.png) **Pozo de extracción inyectado**: la misma boca llena de relleno y el mismo cono; pasas al lado del cono.
- ![](../../icon/ps.png) **Pozo de extracción**: un pozo redondo de mampostería, con la luz del día arriba.
- ![](../../icon/pe.png) **Pozo en el suelo / Estanque**: un brocal y agua, contra la pared. Se pasa al lado.
- ![](../../icon/cao.png) **Acceso a cantera abierto**: una puerta de dos hojas atravesada en la galería, hojas abatidas contra las paredes. En una galería más ancha que la puerta, la sillería rellena los lados hasta los muros y pilares: solo se pasa por la puerta.
- ![](../../icon/caf.png) **Acceso a cantera cerrado**: la misma puerta, hojas cerradas. **Chocas con ella**, y con la piedra que la rodea.
- Madera, piedra y relleno siguen el ajuste **Texturas** (colores lisos en «Colores de la leyenda»).

**Otros puntos con forma**:

- ![](../../icon/chatiere.png) **Gatera**: la galería se estrecha en un paso bajo en la roca, a ras de suelo (unos 0,6 m de alto y 0,9 m de ancho), con roca encima y a los lados. Nada te detiene: la vista baja para pasar a rastras y luego vuelve a subir (en 🧭 Seguimiento como en 🕹️ Libre). Mide 1,8 m, salvo si su punto preciso tiene varios puntos: sigue entonces su trazado, codos incluidos, y pasas a rastras todo el recorrido.
- ![](../../icon/plaque.png) **Placa/indicación**: una inscripción grabada en un bloque de piedra, plana sobre la pared más cercana, con el nombre del punto en mayúsculas; si la descripción del punto empieza por una fecha o una sigla («1857», «12/03/1890», «IGC 1902», «R. 45»), su primera línea se graba debajo, más pequeña. Cada placa tiene su propio desgaste, siempre el mismo para un mismo punto. La placa se ensancha para un nombre largo y luego pasa a dos líneas, sin cortarlo nunca. El punto no tiene panel encima: toca la placa para abrir su ficha. El nombre se mantiene sin las texturas.
- ![](../../icon/epure.png) **Dibujo/grafiti**: un trazo claro dibujado en la pared más cercana, a la altura de los ojos.
- ![](../../icon/portail.png) **Portal (enlace entre mapas)**: un marco de puerta contra la pared, **encendido** cuando el punto tiene un enlace a otro mapa, apagado si no. La ficha de **todo punto enlazado** a otro mapa (portal o no) propone **🌀 Pasar al plano…**: la confirmación aparece sobre la vista; si confirmas, la vista se cierra y se abre el otro mapa. El ➜ de los enlaces de la ficha hace lo mismo.
- ![](../../icon/vehicule.png) **Vehículo**: un coche pequeño con portón trasero (un urbano de unos 3,2 m: capó, parabrisas y ventanillas, faros, ruedas con llantas; polvoriento cuando las texturas están activadas) en la galería, a lo largo de ella. **Chocas con él**, como con un pilar.
- ![](../../icon/ossuaire.png) **Osario**: un paño de huesos ordenados contra la pared más cercana, a la altura de una persona, con dos filas de cráneos. **No se atraviesa**: se pasa a lo largo. En una sala o en el modo Estructuras, se coloca en el pilar, el muro o el frente más cercano, como la placa.
- ![](../../icon/outil.png) **Herramienta de cantero**: una vieja trituradora oxidada sobre cuatro ruedas de radios (tolva, trituradora, motor eléctrico), en la galería, a lo largo de ella. **Tropiezas con ella**, como con el vehículo.
- ![](../../icon/fontis.png) **Fontis**: un agujero negro en campana que perfora el techo y, debajo, un cono de escombros empujado contra la pared del lado del punto. **Tropiezas con el cono y pasas al lado**: siempre deja sitio para un cuerpo.
- Osario, herramienta de cantero y fontis conservan el panel del punto.
- Placa, croquis y portal se colocan en la pared de una galería. En una sala o en el modo Estructuras, se colocan en el pilar, el muro o el frente más cercano, si está a 3 m o menos del punto; si no, el punto solo conserva su panel. En el modo Galerías, nada cambia.
- Un punto que tiene un **punto preciso** (🎯 en su ventana) coloca allí su forma: la placa en la pared más cercana al punto preciso, el vehículo o la puerta de acceso en ese lugar. El panel de un punto sin forma también se coloca allí. Los pasos entre niveles conservan sus enlaces.

#### 🪜 Cambiar de nivel

- A menos de **2 m** de un paso entre niveles (escalera, pozo), botones con nombre (« ▼ -1 · Pozo del cruce (escala) ») te llevan al nivel vecino.
- Una **escalera** también se toma **a pie**: sube a su rellano y gira alrededor del núcleo, peldaño a peldaño. Por el camino pasas al otro nivel sin pantalla negra (aparece **« Nivel +1 »**); arriba o abajo, sales por el rellano. El núcleo, las paredes de la caja, el brocal y un peldaño demasiado alto te paran. El mapa y el tracker conservan su nivel.
- Una **zona de unión** (una sala cuyo suelo sube de un nivel al otro) se camina como el trazado de unión que la cruza: el suelo sigue la pendiente en toda la sala, sus pilares y muros también, y los de los dos niveles te bloquean. Solo sales por un lado donde su suelo está a la altura del tuyo.
- Un **trazado de unión** no tiene botón: entras y caminas, la vista sigue la pendiente. A mitad de camino pasas al otro nivel sin pantalla negra (aparece **« Nivel -1 »**); al final estás en su galería. En sentido contrario, igual. La ruta la sigue (« bajar la rampa al nivel -1 »).
- Si da servicio a más de dos, se abre una pequeña lista.
- La ficha del punto hace lo mismo: **▼ Bajar** / **▲ Subir** hacia cada uno de sus niveles, estés donde estés.
- Bajas (o subes) por el paso, la pantalla se pone negra un instante y llegas por el techo (o el suelo) del otro nivel. **« Nivel -1 »** se muestra 2 segundos.
- Llegas a la conexión validada de ese nivel si la hay.
- Si cae al lado de la galería o dentro de un obstáculo, vuelves a la galería (6 m como máximo): mirando hacia la continuación de tu ruta si pasa por allí, si no a lo largo de la galería, hacia su lado más largo.
- Nunca te quedas bloqueado: si ningún paso es posible, un paso que te acerque a la galería siempre pasa.
- En seguimiento, el nivel es el del tracker. Cuando cambia, la vista también se pone negra un instante y muestra el nuevo nivel.

#### 📍 Puntos, Ir allí y guiado

- **Tocar el cartel de un punto** abre **su ficha**, la misma que en el mapa (📍 Estoy aquí, 🧭 Ir allí, ➕ Ruta, favorito, fotos), sobre la vista. ✕ o Esc la cierra.
- En la vista de **Edición**, la ventana de **tus** puntos ofrece también **✏️ Editar** (la ventana del mapa, por encima de la vista), **📍 Mover** (un aviso «toca el nuevo emplazamiento»: tu siguiente toque en el suelo coloca allí el icono) y **🎯 Aumentar la precisión** (toque en el suelo; gatera: un toque por punto y luego ✓ Terminar). ✕ o Escape lo abandona, ⏪ lo deshace. Eliminar un punto se hace en el mapa. En una capa de datos o en solo lectura, estos botones no aparecen.
- **Tocar una estructura, una zona o un trazado** (pilar, muro, frente, zona, galería) abre **su ficha**, la misma que en el mapa: nota, 🔄 Convertir, nivel, 🗑️ Eliminar. En una capa de datos es de solo lectura.
- El cartel de un punto va primero. Tocar en el vacío no hace nada.
- **🗺️ Ver en el mapa**, al pie de la ficha: la vista 3D se cierra, el mapa se centra en el objeto, abre su ficha y lo resalta unos segundos.
- **🔍 Buscar**, arriba a la izquierda de ⚙️ (en las dos vistas), o **Ctrl+K** (⌘K en Mac): la misma ventana que en el mapa (puntos, trazados, zonas, estructuras, mismos filtros), encima de la vista. Elegir un resultado no te mueve: la vista se queda en su sitio y en su nivel, **se gira hacia el objeto** (el punto preciso de un punto que lo tiene), aunque esté lejos o detrás de una pared, y abre su ficha. Un objeto de otro nivel: la vista se gira hacia su posición en el plano y un aviso indica su nivel. Desde la ficha, **🧭 Ir allí** sale de donde estás y **📍 Estoy aquí** te lleva allí. El mapa, debajo, no se mueve. Cerrar la ventana sin elegir no cambia nada. Durante una partida del juego, la búsqueda no se ofrece.
- **⭐ Favoritos**, a la izquierda de 🔍 (en las dos vistas): despliega la lista de favoritos del plano. Tocar uno funciona como un resultado de 🔍: la vista se gira hacia él y abre su ficha. **⏪ Deshacer / Rehacer**, al lado, solo en ✏️ Edición: despliega **Deshacer** y **Rehacer** (en gris cuando no hay nada que hacer), el mismo historial que ⏪ en el mapa; el menú sigue abierto para deshacer varias veces. Un toque fuera o Esc cierra el menú.
- En la representación 🛣️ Galería, los pilares y muros no se dibujan: tocar una pared abre la ficha del trazado.
- **🧭 Ir allí**: en seguimiento, la ruta sale del tracker. En libre, sale de **donde estás en 3D**, nivel incluido, sin mover el tracker.
- Tracker detenido: **¿Desde dónde sales?** propone primero **Aquí** (el tracker se recoloca donde estás en 3D y la ruta sale de ahí; como al cerrar, este salto no cuenta como salida de campo).
- **Mi última posición** o **Recolocarme**: la 3D te lleva donde queda el tracker (posición y nivel).
- **📍 Estoy aquí** en la ficha de un punto (tocada o encontrada con 🔍) recoloca el tracker en el mapa y te lleva al punto en 3D: la vista se coloca justo delante de él, de cara a él, en su nivel. En seguimiento, sigue en seguimiento y alcanza el tracker recolocado.
- **Ruta**: dibujada en el suelo como una **franja azul bordeada de oscuro**, con **chevrones** que indican el sentido, con un **mástil** en cada etapa y un cartel **🏁** a la llegada, nivel por nivel.
- Donde cruza un **Colmatado** o un **derrumbe**, se queda en el suelo, en la galería excavada a lo largo del trazado.
- La vista la vuelve a dibujar en cuanto cambia (trazada desde 🚨 durante la vista 3D incluida).
- **Guiado**: la **banda** del mapa se coloca bajo la fila de botones, con la misma indicación (« En ~20 m, gira a la derecha ») y la misma **✕**, que desactiva el guiado en todas partes, mapa incluido (la ficha 🪧 del menú del Tracker lo vuelve a activar). **Chevrones dorados** en el suelo muestran el camino hasta la próxima maniobra. **Tocar la indicación** abre la **Hoja de ruta** delante de la vista 3D, que sigue abierta.
- En **seguimiento**, es la indicación de tu tracker. En **libre**, es una **vista previa** calculada desde donde estás en 3D (el guiado real sigue al tracker); si te apartas del trayecto en libre, el itinerario se recalcula solo desde tu lugar en 3D, sin mover el tracker (al cerrar la vista, **📍 ¿Estoy aquí?** decide si se queda: ver más arriba), y en seguimiento la banda ofrece, como en el mapa, **Recalcular desde aquí**, **Estoy aquí** o **Ignorar**. Sin anuncios de voz.
- **⚪ Círculos en las intersecciones**: si la opción está marcada para este plano (⚙️ Ajustes › Pantalla), los círculos del mapa también se colocan en el suelo en 3D, de su color, en el nivel mostrado.

#### ▶️ Sobrevolar el itinerario

Para preparar una salida: la vista recorre el itinerario por ti, como si lo caminaras.

- Abre el menú **🧭 Tracker** sin salir de la vista 3D: a la altura de los ojos, su icono está arriba, entre 🔍 y ⚙️; en ✏️ Edición, está en la columna de herramientas de la derecha. Toca la casilla **Sobrevolar el itinerario** (ausente durante una salida de emergencia y durante un juego). Está **atenuada** mientras no haya un itinerario calculado, con el motivo escrito debajo. Durante el sobrevuelo, sus controles están abajo a la derecha.
- La vista avanza por la cinta, a la altura de una persona, mirando hacia delante. Baja o sube una galería inclinada; ante un pozo o una escalera, la pantalla pasa a negro y sigue en el otro nivel.
- **Velocidad**: ×1, ×2, ×4 o ×8. **Pausa** y **reanudar** con el botón a la izquierda de las velocidades.
- **Reduce la velocidad** en los giros que anuncia el guiado, en los cambios de nivel, en las etapas y cerca de un punto de **peligro** próximo al trayecto; el aviso da entonces la indicación (y «Peligro en el trayecto» primero). La indicación se muestra durante el sobrevuelo aunque el guiado esté desactivado.
- **Detener**: toca la escena, mueve el joystick, pulsa una tecla de desplazamiento, Esc o el botón cuadrado. Te quedas **donde estás**, en modo libre, para mirar alrededor; la casilla **Sobrevolar el itinerario** continúa desde ese sitio (en la llegada, vuelve a empezar desde la salida).
- **En ✏️ Edición, el sobrevuelo se ve desde arriba**, sin salir de Edición: una **flecha dorada** recorre el trayecto y la vista la sigue, con tu zoom y tu inclinación (puedes cambiarlos durante el sobrevuelo: pellizco, rueda, ▲ ▼). El nivel mostrado sigue a la flecha y se queda en el de la llegada; tu lugar no se mueve. **Tocar o mover la vista pone el sobrevuelo en pausa**: mira alrededor y toca **Reanudar**; la vista vuelve a la flecha. Caminar (joystick, pad, flechas), Esc o el botón cuadrado lo detienen. Mismas velocidades, mismas ralentizaciones, mismos avisos.
- La tesela **▶️ Sobrevolar el itinerario** del menú 🧭 Tracker, abierto desde la 3D, inicia el sobrevuelo de la vista **sin cerrarla**.
- El sobrevuelo también se detiene si el itinerario cambia, si cambias de vista (de ✏️ Edición a la altura de los ojos, o al revés), y en cuanto se abre una emergencia (🚨, Modo Rescate, alerta de emergencia), venga de donde venga. Otra ventana abierta encima (≡ Filtros, ayuda) lo pone en pausa.
- El tracker no se mueve, y el lugar sobrevolado **no** se muestra a tu equipo: no estás allí. Al detenerte, tu sitio en modo libre vuelve a mostrarse «en vista 3D», como siempre.

#### 🚨 Peligros, favoritos y salida de emergencia

- ![](../../icon/danger.png) **Peligro**: un borde rojo y un **halo rojo en el suelo**, visible incluso muy cerca, cuando su cartel se desvanece.
- **⭐ Favorito**: un punto de tus favoritos lleva una **⭐** en la esquina de su cartel.
- **🚨 Salida de emergencia**: el mismo botón que arriba del mapa; su ventana se abre sobre la vista.
- Si no se conoce tu posición, la vista se cierra para que la indiques en el mapa.

#### 👥 Equipo (solo instalación conectada)

- Los miembros que comparten su posición aparecen como una silueta de su color, con su nombre, si están en el nivel mostrado.
- Cada uno lleva una **linterna frontal**: un halo en la cabeza que ves pasar al fondo de una galería en la oscuridad, visible hasta el alcance ajustado (⚙️) pero nunca a través de la roca; cerca de ti, su linterna ilumina un poco la pared (e ilumina delante de él si él mismo está en la vista 3D). En ☀️ **Pleno día**, el halo se queda discreto.
- Los marcadores y los itinerarios compartidos también (itinerario en trazos amarillos en el suelo). Son los que el mapa ya muestra.
- Tocar un miembro o un marcador muestra su nombre.
- Si **ya compartes tu posición** (📡), el lugar por donde te mueves en modo **libre** se muestra a quienes la ven, marcado **«en vista 3D»** (y «3D» en tu silueta para ellos).
- En seguimiento o al cerrar la 3D, vuelven a ver la posición de tu tracker, que no se recoloca.
- Sin compartir, no sale nada. Sin instalación, nada de esto.

#### ≡ Filtros

- El mismo panel que en el mapa, abierto sobre la vista, con los mismos ajustes.
- Lo que ocultas en 3D se oculta en el mapa, y al revés: tags de los puntos, tipos de trazados, de zonas y de estructuras, capas de datos, niveles visibles.
- Un punto en el ≡ indica un filtro activo.
- Ocultar solo quita el dibujo: sigues chocando con los pilares y las paredes, y 🪜 se sigue ofreciendo.
- El itinerario sigue visible, como en el mapa. Las capas de imagen no tienen efecto en 3D.

#### ✏️ Dibujar en vista de edición

- En la vista **✏️ Edición**, las herramientas del mapa están siempre ahí, en una columna a la derecha bajo los botones de arriba, en el mismo orden: **📐 Medición**, **✏️ Añadir un punto**, **🛣️ Trazados**, **⬛ Zonas**, **🏛️ Estructuras**. Encima: **🗺️ Plano en el suelo** y **🧭 Tracker**, el menú Tracker del mapa (una casilla que actúa sobre el mapa, como 📍 Modo recolocación, cierra antes la vista 3D). A la altura de los ojos, ese mismo menú se abre con el icono Tracker de arriba. **🎯 Mi posición** no cierra la vista 3D: la vista vuelve adonde está tu tracker, en su nivel, sin cambiar de vista ni de modo (en ✏️ Edición, se conservan tu zoom y tu inclinación) — práctico después de pasearte a mano. **▾** arriba pliega la columna (**◂** la vuelve a abrir); la app lo recuerda. A la altura de los ojos, no se dibuja.
- Cada botón abre **el mismo menú que en el mapa**: pilares, muros, frentes de corte, tus tipos personalizados, ➕ nuevo tipo, ✅ Cerrar / Validar.
- No se dibuja nada mientras no elijas una herramienta. **Elegir una herramienta basta**: un toque pone un punto donde tocas. Deslizar, pellizcar y la rueda siguen moviendo la vista, sin poner puntos.
- **Cerrar un pilar, un muro o una zona**: toca el **círculo dorado** del primer punto, o ✅ en el menú. Para un muro fino, acerca la vista antes: el círculo crece con ella.
- Un trazado o un frente se termina **volviendo a tocar su último punto**, o con ✅. La herramienta sigue elegida para encadenar, como en el mapa.
- **✏️ Añadir un punto**: toca el suelo donde va; la ventana del mapa se abre sobre la vista (nombre, tipo, fotos), con el dedo o con el teclado. El punto toma **el nivel de la 3D** y aparece en la escena; ⏪ lo deshace.
- El objeto es **el del mapa**: misma ficha, mismos colores, ⏪ Deshacer. Toma **el nivel de la 3D**; el mapa conserva el suyo.
- Mientras dibujas, una **línea en el suelo** muestra el objeto; aparece en relieve al terminar.
- **📐 Medición**: la distancia (y la superficie) se muestra en una **franja abajo de la vista**, actualizada en cada punto, como en el mapa; la longitud de cada segmento y el ángulo en cada punto también se muestran en la 3D, legibles.
- **📏 Distancia total** y **⛏️ Volumen explotado** también están en 📐: su ventana se abre sobre la vista y cuenta **el nivel de la 3D**. Los tramos contados por 📏 se resaltan en magenta en el suelo, como en el mapa (con **Todos los niveles** marcado, 📏 cuenta todo el plano, pero el suelo de la 3D solo muestra su nivel: la ventana lo indica); **❌ Borrar el resaltado** lo borra de ambas. ⛏️ dibuja su sector en la vista, en el nivel de la 3D.
- **🗺️ Plano en el suelo**: la imagen del plano bajo la escena, donde miras, para dibujar sobre el levantamiento, en cada nivel: la imagen propia del nivel si el plano la tiene; si no, el plano base.
- En la representación 🛣️ Galería, elegir una herramienta de estructura pasa a **Mixto** (un mensaje lo dice), para ver lo que dibujas.
- **Volver a tocar la herramienta, Escape, salir de la vista de edición o cerrar la 3D** apagan la herramienta. Un objeto empezado se termina como en el mapa: se conserva si tiene bastantes puntos, si no se abandona.
- En solo lectura, las herramientas de dibujo quedan en gris, como en el mapa; 📐 Medición sigue permitida.
- **✋ Ajustar una forma**, como en el mapa: mantén pulsado un punto de un pilar, una zona, un trazado o la medición y arrastra; en el centro de un lado, se añade un punto; sin moverte, **＋** (cada toque en el suelo inserta luego un punto, hasta ✓, Esc o el punto siguiente), **✂️** (punto interior de un trazado o de una estructura en línea: lo corta en dos) y **🗑️**. Unos **círculos dorados** marcan los puntos de la forma tocada. Arrastrar enseguida mueve la vista, sin ajustar nada; una herramienta de dibujo elegida va primero (salvo 📐 para la medición).

> ⚠️ La 3D muestra el **plano**, no la galería real. Formas y alturas vienen del levantamiento (las galerías de los modos Galería y Mixto: anchuras fijas por tipo de trazado), tu posición del tracker, que deriva. No te fíes más que del mapa.

*Dicen que a seis pies bajo tierra, la cantera ya no es del todo la misma.*

### ⚙️ Ajustes del tracker

La ficha **⚙️ Ajustes** del menú Tracker abre la ventana **Ajustes del tracker**. También se llega por **⚙️ Ajustes → Tracker → Ajustes del tracker**, y desde la vista 3D sin salir de ella: la ventana se abre delante.

Arriba, **Repetir la guía** vuelve a lanzar los primeros pasos con el tracker (ventana cerrada, panel en el mapa).

Sus secciones se despliegan al tocar su título, y cada título muestra el valor actual (por ejemplo «Pasos: Sensible · Normal · 0,70 m»). Sin botón Aplicar: todo se guarda en cuanto lo cambias. ✕, Esc o un toque fuera cierran la ventana. En el teléfono, cada campo pasa bajo su etiqueta, a todo el ancho.

Abajo, **Valores por defecto** (tras confirmación) solo devuelve lo que la ventana muestra: tamaño del paso, sensibilidad y ritmo a los valores de la app, propuesta de longitud de paso reactivada y trayectos medidos borrados, los tres ajustes en pruebas desmarcados (todo ello para todos tus mapas), y la navegación inteligente de este mapa desactivada con sus tolerancias de origen. La posición de salida, la escala, el Norte y la calibración de la brújula no cambian.

- **Pasos** — estos ajustes valen para **todos tus mapas** en este dispositivo y viajan con tu perfil:
  - **Tamaño de un paso (m)**: unos 0,7 m.
  - **Sensibilidad**: cinco niveles, de **Ultrasensible** a **Nada sensible** (**Sensible** por defecto). Cuanto más alta, más cuenta como paso un movimiento pequeño.
  - **Ritmo de marcha**: **Lenta**, **Normal** (por defecto) o **Rápida**. Elige Lenta si el contador va demasiado rápido cuando caminas despacio, Rápida si caminas deprisa.
  - Un ajuste antiguo que no coincide con ningún nivel aparece como **Personalizado**: se queda tal cual hasta que elijas un nivel.
- **Calibrar** *(todos tus mapas)* — las dos calibraciones cierran la ventana (y la vista 3D): su panel se coloca sobre el mapa.
  - **Calibrar la sensibilidad (20 pasos)**: toca Empezar, da 20 pasos contándolos, toca He terminado. La app te dice qué nivel cuenta bien; tú decides si lo aplicas.
  - **Calibrar la longitud del paso (dos puntos)**: con el seguimiento activo, toca «Estoy aquí» en un punto, camina hasta otro punto a más de 50 m, toca «Estoy aquí». La app propone tu longitud de paso según la distancia en el mapa.
  - **Proponer ajustar mi longitud de paso** (marcado al principio): a lo largo de tus salidas, la app compara la distancia entre dos «Estoy aquí» con los pasos contados entre ambos y te propone una longitud de paso. Nada cambia sin tu acuerdo. Estas medidas se quedan en el dispositivo; **Poner a cero** las borra. Si un solo mapa se aparta de los demás, la app te pide comprobar la escala de ese mapa.
- **Navegación** *(este mapa)* — **🧭 Ajustar la posición a los trazados** (la navegación inteligente, ver «🔭 Para ir más lejos») y sus dos tolerancias, que son ajustes expertos.
- **Brújula** *(este dispositivo)* — la calibración de la brújula descrita en «🧭 Brújula», con el rumbo mostrado en directo y su propio **Restablecer**. No viaja con tu perfil: el error es el de la brújula de este dispositivo.
- **En pruebas** *(todos tus mapas, desmarcados al principio)* — **Nuevo conteo de pasos** (menos pasos contados en parado, una misma sensibilidad para todos los ritmos; el tracker arranca en el tercer paso de una marcha y recupera los dos primeros), **Avanzar a lo largo de la galería** (con la navegación inteligente, la distancia ya no depende de cómo sujetes el teléfono), **Adaptar la longitud del paso a mi cadencia**. **Aviso**: la primera vez que marcas uno, una ventana recuerda que están en desarrollo, sin ninguna opinión del terreno: mantén una mirada crítica sobre lo que indica el tracker, y activa si quieres el 🛠️ Modo Desarrollador y sus registros detallados para comunicar un problema.

La **🧭 Posición inicial del tracker** (propia de este mapa) sigue en **⚙️ Ajustes → Tracker**: introduce X / Y, o usa **🔍 Elegir mediante un punto** (búsqueda por nombre, identificador o tag) o **📍 Hacer clic en el mapa**.

Todo depende de la **escala** del mapa (⚙️ Ajustes → Mapa, botón 🎯 para calcularla a partir de una medición real): compruébala primero.

---

## 🗺️ Calcular un itinerario

La ficha **🗺️ Calcular una ruta** del menú del Tracker calcula el **camino más corto** entre varios puntos, siguiendo los trazados del mapa (los tuyos y los incluidos con el mapa).

1. Añade tus **📍 Puntos de paso**, en orden:
   - **📍 Modo clic mapa**: la ventana se reduce, toca el mapa para colocar cada punto y luego **✓ Terminar**;
   - **🔍 búsqueda** de un punto existente (nombre, identificador, tag);
   - **🧭 Mi posición**: tu posición actual del tracker.
   La ✕ de una línea retira el punto.
2. **🎯 Calcular la ruta**: el trayecto aparece en cian, con su distancia y su tiempo estimado.
3. **💾 Guardar como ruta** lo conserva en tu sesión; **❌ Borrar** lo retira.

Mientras haya un itinerario activo, la barra de abajo muestra **🗺️ distancia · tiempo · ritmo**; tócala para volver a abrir la ventana.

**🏃 Velocidad de marcha estimada** (recordada en este dispositivo):

| Ritmo | Velocidad | Cuándo |
|---|---|---|
| 🤕 **Herido** | 2 km/h | Avance dificultado, terreno accidentado |
| 🐌 **Lenta** | 3 km/h | Prudencia, gateras, exploración (por defecto) |
| 🚶 **Normal** | 5 km/h | Ritmo estándar |
| 🏃 **Rápida** | 7 km/h | Ritmo sostenido, recorrido conocido |

**🛑 Pausa entre las paradas** (casilla) añade un tiempo de pausa en cada etapa intermedia al tiempo estimado.

**¿Itinerario ya trazado?** La ventana se abre en navegación: **⏮️ Inicio**, **⏭️ Fin**, **🔁 Recorrido completo**, 🎯 en cada etapa para verla, **🔄 Recalcular la ruta** para retocar las etapas, **❌ Borrar la ruta**.

**Dos trazados que no se tocan** no se unen, aunque estén muy cerca: el itinerario nunca atraviesa el muro entre dos galerías paralelas. Solo el extremo de un trazado se engancha solo a un trazado vecino (a pocos píxeles). Un cruce dibujado sin que los trazados se toquen se corrige con **🔗 Empalmes por revisar**, en el 📊 Editor de datos.

**Salida o etapa fuera de las galerías**: el tramo hasta la galería más cercana se dibuja **en punteado** y se cuenta en la distancia (ida y vuelta para una etapa). Más allá de **50 m**, la app te avisa: no es una galería conocida, comprueba la posición. En un mapa **sin ningún trazado** no se puede calcular un itinerario.

### 🔄 Itinerario vivo

El itinerario sigue tus recolocaciones:

- **Te recolocas sobre el trayecto** (botón **📍 Estoy aquí** de un punto a menos de 8 m del trayecto, o llegada por un portal): la parte ya recorrida se retira, las etapas superadas se validan y la distancia restante se actualiza. No se recalcula nada: es instantáneo.
- **Te recolocas en otro sitio**: la app te propone **Recalcular** desde tu nueva posición (las etapas restantes conservan tu orden y tus evitaciones), **Conservar el itinerario** tal cual, o **🗑️ Borrar el itinerario**.
- **📍 Estoy aquí sobre una etapa** la **valida** (✓ verde en el mapa, línea tachada en la ventana), en el orden que quieras. Una recolocación con clic en el mapa nunca valida una etapa.
- **Todas las etapas validadas**: «🎉 Itinerario terminado», el trayecto desaparece (tu trazado de seguimiento se queda).

Las etapas validadas se conservan con tu sesión, aunque el teléfono se bloquee o la app se recargue.

*En la práctica: planifica yo → curiosidad X → curiosidad Y → salida, camina y toca 📍 Estoy aquí en cada punto alcanzado.*

### 🪧 Guiado

En cuanto hay un **itinerario trazado** y tu posición es conocida — tracker en marcha, o simplemente un **📍 Estoy aquí** sobre un punto — un **aviso** en lo alto del mapa te dice qué hacer:

- **«En 40 m, girar a la izquierda»**, **«Seguir durante 120 m»** y luego **«Ahora: girar a la izquierda»**; debajo, la siguiente indicación («Luego girar a la derecha»).
- Solo habla **en los cruces**, siempre con una distancia (nunca «la 3.ª a la izquierda»). Dos galerías cercanas: «tomar el ramal de la izquierda / de la derecha». Unión de nivel: «subir / bajar al nivel N».
- Varios cruces muy próximos cuentan como **una sola encrucijada**, con una sola indicación. A partir de 4 galerías, un **pequeño esquema** muestra la que hay que tomar (en dorado); si hay un punto con nombre allí, su nombre abre la indicación.
- **Fuera del trazado al salir**: «Llegar al trazado: ~12 m», con una flecha hacia la galería más cercana.
- Las distancias son **aproximadas** («~40 m», redondeadas a 10 m): la posición procede del podómetro y deriva.

**¿Te desvías o das media vuelta?** El aviso se vuelve naranja («¿Fuera del itinerario?» / «¿Media vuelta?») y propone **Estoy aquí** (toca el lugar donde estás), **Recalcular desde aquí** o **Ignorar**. No se recalcula nada sin ti.

Bajo la indicación, un recuadro muestra **🏁 el destino** (con su nivel si no es el tuyo), **la distancia y el tiempo restantes** («~», al ritmo elegido en la ventana Itinerario), en una línea, en 2D como en 3D, y en grande en la Vista XL. Un destino demasiado largo se corta con «…»: la distancia y el tiempo siempre se leen.

**Tocar la indicación** abre la **🪧 Hoja de ruta**: todas las indicaciones y sus distancias (toca una línea para ver el lugar). También se abre desde la ventana del itinerario, sin tracker, para preparar una salida.

**La ✕ del aviso desactiva el guiado**, en el mapa como en la vista 3D; la ficha **🪧 Guiado del itinerario** del menú del Tracker lo vuelve a activar, sin recalcular.

**¿Otro camino evita un obstáculo?** Al acercarte a un cruce (unos cincuenta metros antes), la app comprueba una vez si otra galería de ese cruce lleva también al destino evitando una **gatera**, **agua**, un **paso bajo**, una zona **Colmatado** o un **derrumbe** que tu ruta atraviesa más adelante (un agua profunda siempre; un charco, un agua por las rodillas o de profundidad desconocida solo si su casilla está marcada en **Evitar: agua**). Si es así, se añade una línea bajo la indicación («A la izquierda: evita una gatera, +2 min») y esa otra ruta aparece **punteada**, en el mapa como en la vista 3D. **Toca la línea** (o el punteado en el mapa) para tomarla: el guiado la sigue enseguida. Si no, sigue: la propuesta desaparece una vez pasado el cruce. No se propone nada en salida de emergencia, en Modo Socorro ni si queda una etapa antes de la llegada.

> 🚨 En **salida de emergencia**, el aviso no tiene ✕ y se muestra aunque el guiado esté desactivado; si te desvías, propone **Salida más cercana desde aquí**. La visualización XL repite la indicación en grande.

### ▶️ Sobrevolar el itinerario en el mapa

Para preparar una salida sin dejar el mapa: un **marcador dorado** recorre el itinerario por ti, y el mapa lo sigue.

- La tesela **▶️ Sobrevolar el itinerario** está en el menú **🧭 Tracker** (sección Herramientas), **atenuada** mientras no haya un itinerario calculado (el motivo aparece debajo). No está durante una salida de emergencia, el Modo Rescate o una alerta de emergencia.
- El marcador sale de **tu posición** si el tracker está en el trayecto (seguimiento activo o 📍 Estoy aquí puesto); si no, del **inicio del itinerario**; el tracker no se mueve. En un plano sin escala, la tesela aparece atenuada y dice por qué (⚙️ Ajustes › escala). El mapa **se acerca** y queda centrado en él; pellizca o usa la rueda para cambiar el zoom, el sobrevuelo continúa.
- Los **mandos** están en el aviso del guiado, arriba del mapa: pausa o reanudar, **×1, ×2, ×4, ×8**, y el botón cuadrado para detener. El aviso da la indicación del lugar sobrevolado, incluso sin tracker y aunque 🪧 Guiado esté desactivado.
- El marcador **frena** en los giros anunciados por el guiado, en los cambios de nivel, en las etapas y cerca de un punto de **peligro** próximo al trayecto («Peligro en el trayecto» pasa entonces primero). Mismas velocidades y mismos anuncios que en la vista 3D.
- **Tocar o mover el mapa pone el sobrevuelo en pausa**: mira alrededor y toca **Reanudar**; el mapa vuelve al marcador y el sobrevuelo sigue.
- En un plano de varios niveles, el **nivel mostrado sigue al marcador**; al final, el mapa se queda en el nivel de la llegada.
- El mapa solo gira si **🔃 Mapa orientado** está activado: el trayecto queda hacia arriba. Si no, el norte sigue arriba.
- El sobrevuelo se detiene en la llegada, si el itinerario cambia o si tomas una herramienta de dibujo, y en cuanto se abre una emergencia. Una ventana abierta sobre el mapa lo pone en pausa.
- El **tracker no se mueve** y no se muestra nada a tu equipo: no estás donde está el marcador.

Para verlo como si estuvieras allí: 🧊 Vista 3D › ▶️ Sobrevolar el itinerario.

### 🚫 Preferencias de evitación

La sección plegable **🚫 Preferencias de evitación (opcional)** de la ventana del itinerario fija lo que el itinerario debe **rodear si es posible**:

- **📍 Puntos a evitar**: por búsqueda, por identificador exacto, o **📍 Hacer clic en el mapa**;
- **🏷️ Tags a evitar**: toca un tag para evitar todos los puntos que lo llevan;
- **⬛ Zonas a evitar**: marca un tipo de zona (tus tipos…); el agua se ajusta por profundidad en **Pasos difíciles**;
- **📏 Margen**: la distancia que se mantiene alrededor de los puntos evitados.

Si no existe ningún otro camino, el itinerario pasa igualmente y lo indica: **⚠️ Imposible evitar: …**. Tus preferencias se recuerdan por mapa; **🗑️ Restablecer todas las evitaciones** las borra.

Las **zonas inaccesibles ⛔**, en cambio, **nunca se atraviesan**, salvo si desmarcas **Respetar las zonas inaccesibles, los muros (línea) y los niveles inundados** (útil en un levantamiento incompleto). Los **muros (línea)** 🟦 y los **niveles inundados** siguen la misma regla. Estoy perdido y el Modo Rescate las respetan siempre; la salida de emergencia respeta siempre un nivel inundado.

Las zonas **Colmatado** y **Derrumbe** nunca bloquean: el itinerario **las evita si existe otro camino**, aunque sea mucho más largo. Sin otro camino, pasa de todos modos y el resultado lo indica (**Pasa por una zona Colmatado a lo largo de 12 m: ningún otro camino la evita**). Sin casilla que marcar: siempre es así, salida de emergencia e itinerario hacia otro plano incluidos. Una galería trazada a propósito a través de un Colmatado sigue siendo transitable; «Revisar el mapa» la señala para que la confirmes.

**Pasos difíciles**: casillas desmarcadas al principio y memorizadas con tus preferencias — **Evitar: pasos bajos < 1,5 m** (un suelo elevado que deja menos de 1,5 m bajo el techo), **Evitar: gateras < 1 m** (una gatera cuya altura libre es inferior a 1 m, o no está indicada) y **Evitar: agua**, con una casilla por profundidad: **Charco**, **Rodillas-muslos**, **Profunda** y **Profundidad desconocida** (un agua cuya profundidad no está indicada); puedes por ejemplo evitar el agua profunda y por las rodillas pero pasar por los charcos. El agua ya no aparece entre las **zonas a evitar**: se ajusta aquí. Marcada, el itinerario rodea ese paso **si existe otro camino**; si no, pasa de todos modos y lo indica («Pasa por una gatera (altura desconocida). Ningún otro camino lo evita.»). Incluso sin casilla, una gatera ralentiza el tiempo estimado en su longitud (1,8 m): agachado entre 1 y 1,8 m de alto, a rastras por debajo o sin altura; un agua **rodillas-muslos** o **profunda** también lo ralentiza, y la ventana Itinerario y la hoja de ruta lo indican («Agua profunda (más de 1 m) en ~8 m»). Sin su casilla, un agua **nunca** hace desviar: el camino más corto pasa por ella, solo el tiempo cuenta la ralentización. Si atraviesa un agua **Profunda**, una pequeña ventana lo indica tras **Ir allí** o **Guardar**: **Evitar** marca **Profunda** y muestra una segunda ruta que la rodea (para comparar), **Continuar** conserva el trayecto. La **altura libre** de una gatera se introduce en la ventana del punto (campo «Altura libre (m)», visible para una gatera), la **profundidad** de un agua en su ficha: **Desconocida**, **Charco** (menos de 0,3 m), **Rodillas-muslos** (0,3 a 1 m), **Profunda** (más de 1 m) o **Inundada** (sifón: la galería está llena hasta el techo); en el mapa, el agua es de un azul más oscuro en cada nivel. Un agua **Inundada** no es un paso: el itinerario siempre la rodea, como una zona Inaccesible, salida de emergencia y guiado incluidos. Ambas siguen el plano en las exportaciones **KMZ** y **GeoJSON**.

**Evitaciones y otras rutas desde el aviso de guiado**: bajo la **✕** del aviso de guiado, un segundo botón (dos flechas que se separan) abre, en el mapa como en la vista 3D y durante todo el trayecto, una pequeña ventana con las casillas **Pasos difíciles** y las **zonas a evitar** de la ventana Itinerario (los mismos ajustes: lo que marcas aquí queda marcado allí también). **Comparar** calcula una **segunda ruta** que los respeta y la muestra **punteada en magenta** donde se separa de la actual (en azul; donde ambas pasan por las mismas galerías, solo se dibuja el azul, en el mapa como en la vista 3D), con el mapa encuadrando ambas, y la diferencia: «+120 m, +3 min — evita 2 gateras y el agua profunda» (arriba en la pantalla, bajo el aviso de guiado; los mensajes pasan siempre bajo el aviso, nunca encima). En marcha, parte de donde estás en el trayecto. **Tomar esta** (o tocar el punteado) la conserva, el guiado la sigue y las casillas se guardan; **Mantener la actual** no cambia la ruta que sigues. En ambos casos, la otra ruta **sigue dibujada** en magenta (tras Tomar, es la antigua): solo sigues una, pero al llegar a un cruce ves que existe otro paso. El botón bajo la ✕ queda entonces **encendido**; tocarlo reabre la ventana, que propone **Ocultar la otra ruta** o **Comparar de nuevo**. Un nuevo **Ir allí**, borrar la ruta o una salida de emergencia también la borran. Si las casillas no cambian el trayecto, o si ningún otro camino las respeta, la app lo dice y conserva la ruta actual. **Cancelar** cierra la ventana sin cambiar nada; **Más opciones** abre la ventana Itinerario (puntos, etiquetas, margen). Guiado desactivado o posición desconocida: justo después de **Ir allí**, una pastilla **Evitaciones** arriba en la pantalla abre la misma ventana; desaparece en cuanto vuelve el aviso. Su **✕** la cierra para esta ruta y borra la otra ruta que seguía dibujada (el guiado y la ruta no cambian); vuelve en el próximo **Ir allí**. Ni botón ni pastilla para una salida de emergencia.

---

## 🌀 Enlaces entre mapas

Un enlace une **un punto de un mapa con un punto de otro mapa** — un «portal» entre dos redes que se tocan, o entre un mapa general y un mapa de detalle.

**Crear un enlace**: en la ficha de un punto, **🌀 Enlazar con otro mapa** → elige el mapa de destino → busca el punto de llegada (nombre, identificador o tag; no hace falta abrir el otro mapa). El enlace aparece en la ficha de **los dos** puntos. Un punto puede tener varios.

**En el mapa**, un punto enlazado conserva su icono. Para distinguirlo, ponle el tag **Portal** (icono de vórtice).

**Usar un enlace**: en la ficha, línea 🌀 → **➜** → confirmación. La app guarda tu sesión, abre el otro mapa, pasa al nivel correcto y te deja sobre el punto de llegada. Tu **tracker se recoloca allí** (has cruzado físicamente), y un itinerario activo en ese mapa vuelve a partir del portal. Un botón **↩️ Volver: <mapa>** te lleva de vuelta a la vista de la que venías, durante 15 segundos; los regresos se apilan. En ese botón, **–** lo reduce a una pastilla (elección recordada) y **✕** lo cierra olvidando los regresos.

**🌀 Mis enlaces** (en la pantalla de inicio) enumera todos tus enlaces: ➜ para ir a un extremo, 🗑️ para eliminar, ⛔ si falta un mapa en el dispositivo. Dos vistas:

- **Lista** — con, cuando los dos mapas están georreferenciados, el **Desfase de calibración**: la distancia entre los dos extremos, que señalan el mismo lugar real. No es una distancia que recorrer: cuanto menor sea, mejor es tu georreferenciación. Un desfase absurdo casi siempre viene de la georreferenciación de uno de los dos mapas. La Vista mapa clasifica estos desfases del peor al mejor.
- **Grafo** — tu biblioteca en forma de red: una burbuja por mapa, un trazo por frontera (más grueso cuantos más enlaces). Toca una burbuja para abrir el mapa, un trazo para ver sus enlaces; mueve las burbujas con el dedo.

### 🧭 Itinerario hacia otro mapa

Desde la ventana del itinerario (**Destino en otro mapa**) o un resultado de la búsqueda multiplano (botón 🧭): la app elige el portal más corto, muestra el trayecto por etapas y lo traza en tu mapa. Tus puntos de paso se recorren primero, en orden; se respetan las evitaciones de cada mapa. Si es imposible, un mensaje explica por qué.

Por defecto, el trayecto solo cruza una frontera (tu mapa y el mapa de llegada). Para pasar por mapas intermedios (A → B → C), marca **🌀 Itinerario a través de varios mapas (mapas conectados)** en la búsqueda multiplano, con un mapa abierto; esta elección se recuerda.

**¡En marcha!** no te teletransporta: caminas (validación de etapas y recálculo como de costumbre) y luego cruzas en el portal con el botón flotante **🌀 Portal siguiente** o con el ➜ del punto-portal. La continuación se traza al otro lado. Si abres el mapa siguiente de otra forma, o si sustituyes el itinerario, la continuación se abandona. La 🪧 Hoja de ruta resume los mapas siguientes («Luego 🌀 portal → mapa: 350 m, 4 cruces»).

**Bueno saberlo**: renombrar o mover un punto enlazado actualiza sus enlaces; eliminar un punto elimina sus enlaces; los enlaces viajan con la exportación de sesión; los incluidos con un mapa se pueden usar pero no modificar.

---

## 🌍 Vista mapa

La Vista mapa coloca tus mapas **georreferenciados** sobre el mapa de OpenStreetMap, con sus puntos, trazados, zonas y estructuras, en tus colores de leyenda. Está **activa por defecto**: el fondo de mapa procede de OpenStreetMap, que por tanto ve las zonas que miras; ningún dato de tus mapas sale del dispositivo. Para desactivarla: ⚙️ Configuración → Privacidad → desmarca **Fondos de mapa**.

- **En la pantalla de inicio**, el widget **🌍 Vista mapa**; su botón **⛶** abre el modo OSM a pantalla completa.
- **Ficha de un punto del mapa de inicio**: tocar un punto muestra su descripción completa, su etiqueta y su nivel, su posición GPS y sus fotos (las tomadas o añadidas en este dispositivo; las fotos incluidas en el archivo de un plano solo aparecen una vez abierto ese plano por primera vez). **Abrir el plano en este punto** abre el plano centrado en él, en su nivel, con su ficha abierta. En el teléfono, se abre en una ventana como la ficha del plano (casilla **Abrir las fichas en una ventana**).
- **Mi posición en el mapa de la pantalla de inicio**: tu posición GPS, una vez, sin seguimiento, estés donde estés; lejos del mapa seleccionado, la burbuja indica la distancia. Cerrado en modo incógnito.
- **En un mapa**, el botón **🌍** de la barra de arriba no abre la Vista mapa: pone un fondo de mapa **bajo** el plano («Fondo de mapa bajo el plano», más abajo). El Modo Rescate sigue abriendo la ventana Vista mapa.
- Un mapa solo aparece una vez que se ha **abierto al menos una vez**: es al abrirlo cuando la app lee su georreferenciación.
- **Sin conexión**: la Vista mapa necesita la red. Las normas de OpenStreetMap prohíben guardar sus mapas para leerlos sin conexión; tus propios mapas siguen disponibles.
- **Fondo**: en la barra de la ventana Vista mapa, o arriba de la ventana **Planos y filtros del mapa** (botón **≡** del mapa de la pantalla de inicio), la lista **Fondo** elige **OpenStreetMap** (por defecto), **IGN – fotos aéreas**, **IGN – mapa** o **IGN – relieve LiDAR**. La elección se guarda en el dispositivo y vale en todas partes: fondo bajo el plano, mapa de la pantalla de inicio (que cambia al instante) y mapa del briefing de Rescate. Los fondos IGN cubren Francia: en otros lugares, OpenStreetMap aparece en su lugar. Contactan con el IGN (`data.geopf.fr`), solo cuando los eliges, y se desactivan con la Vista mapa. La ventana se titula «Vista mapa — plano sobre el fondo elegido»; el crédito del fondo y su licencia («OpenStreetMap (ODbL)», «IGN – Géoplateforme (Licence Ouverte 2.0)» o «IGN – MNT LiDAR HD (Licence Ouverte 2.0)», los dos cuando OpenStreetMap sustituye al IGN) aparece en pequeño abajo a la derecha del mapa.
- **IGN – relieve LiDAR**: la forma del suelo en gris sombreado, medida desde el cielo cada 50 cm, sin los árboles. Ayuda a localizar en superficie un hundimiento, un antiguo frente o una entrada derrumbada. ⚠️ El LiDAR no ve bajo tierra: ni galería ni hueco, solo la forma del suelo, y una depresión no siempre es un hundimiento. Bajo un edificio, el suelo se reconstruye por cálculo (facetas anchas). Donde el IGN aún no tiene este relieve, aparece OpenStreetMap. Con el zoom más fuerte, la imagen se amplía y queda algo borrosa.
- Al acercar el zoom sobre un mapa se muestran imágenes más detalladas, leídas del archivo del mapa que ya está en tu dispositivo. Las capas incluidas ocultas se muestran y se filtran como las demás.

**Fondo de mapa bajo el plano**: en un mapa georreferenciado, el botón **🌍** de la barra de arriba abre un pequeño panel con cinco mandos.

- **Fondo bajo el plano** lo activa o lo desactiva. Activado, el botón 🌍 queda resaltado y el crédito del fondo (OpenStreetMap o IGN) aparece abajo a la derecha, encima de la barra inferior. Cerrar el panel no lo desactiva.
- **Fondo**: OpenStreetMap, IGN – fotos aéreas, IGN – mapa o IGN – relieve LiDAR, como en la ventana Vista mapa (es la misma elección). Fuera de Francia, OpenStreetMap sustituye al IGN y se añade su crédito.
- **Transparencia del plano**: al 0 %, el plano tapa OpenStreetMap; al 100 %, solo queda OpenStreetMap. OpenStreetMap sigue opaco. Cada mapa recuerda la suya (50 % la primera vez). Se suma al control **Opacidad** del plano base (≡ Filtros): 50 % de cada lado deja el plano al 25 %.
- **Mi posición**: tu posición GPS, una vez, sin seguimiento. Se rechaza si estás lejos del mapa, y en modo incógnito. No se guarda ni se envía nada.

El fondo gira con el mapa orientado y se desactiva cada vez que se abre un mapa (la transparencia se recuerda). Sin georreferenciación, el botón aparece en gris (pasa el cursor por encima para leer el motivo). Si **Fondos de mapa** está desmarcada en ⚙️ Configuración, o en modo incógnito, el fondo se rechaza. Sin conexión, una frase del panel lo recuerda y el fondo queda vacío. Muy de cerca, OpenStreetMap se vuelve borroso: no existe con más detalle. Las exportaciones de imagen, PDF y KMZ no contienen el fondo.

**Búsqueda**: la barra de la línea de título busca un mapa o un punto entre tus mapas georreferenciados; el mapa vuela hasta él. Lee tus mapas, sin consultar nada en Internet.

**📏 Medir**: en modo OSM, la herramienta de medición da una distancia y una superficie; no dependen de ninguna calibración del mapa.

**🧭 Girar el mapa**: en la ventana Vista mapa (Modo Rescate) y en el mapa de la pantalla de inicio, gira dos dedos sobre el mapa (Mayús + rueda en un ordenador); el botón **norte**, abajo a la izquierda del mapa, lo endereza. La ventana siempre se vuelve a abrir con el norte arriba, y el mapa de la pantalla de inicio también cuando vuelves a ella; elegir otro mapa en su lista conserva el ángulo. En la pantalla de inicio, un solo dedo sigue moviendo el mapa: para desplazar la página, pon el dedo al lado. Para impedirlo: ⚙️ Configuración de la pantalla de inicio › Mapa › **Bloquear la rotación del mapa**.

**🎯 Coordenadas de superficie**: un clic en el mapa da la latitud y la longitud del punto situado justo encima, con un botón Copiar — es lo que se transmite a un equipo que llega por la superficie. Su exactitud depende de la calibración del mapa.

**🗺️ Leyenda**: en la ventana Vista mapa, el botón **🗺️ Leyenda**; en la pantalla de inicio, el botón **🗺️** del encabezado. Es la leyenda del mapa, con tus nombres, tus colores y tus tipos propios, en **solo lectura**: se modifica desde el mapa (🗺️ Leyenda → ✏️ Modificar). En la pantalla de inicio, es la leyenda del mapa que acabas de dejar; si no, la del mapa mostrado que abriste más recientemente. Si se muestran varios mapas, un mensaje te recuerda que los demás tienen la suya.

**🗂️ Varios mapas a la vez**: el botón **≡** del encabezado abre una ventana con los ajustes de visualización, el filtro por tag y la pila de mapas mostrados:

- ➕ añadir un mapa — el menú los agrupa por **carpeta** de «Mis mapas», y «📁 Añadir toda la carpeta» los muestra de una vez —, ▲▼ ponerlo encima o debajo, un control de **opacidad** por mapa, ✕ retirarlo; ◉ marca el mapa principal;
- en cada línea, 5 minibotones ocultan la imagen, los puntos, los trazados, las zonas o las estructuras de ese mapa;
- **por etiqueta**: las etiquetas compartidas por al menos dos de tus mapas georreferenciados aparecen como fichas; un clic muestra todos sus mapas, un segundo clic los retira. Más allá de 3 mapas, la app pide confirmación y los carga uno a uno (más lento en el móvil).

### Herramienta Subsuelo

La herramienta **Subsuelo** muestra lo que las bases públicas del BRGM conocen alrededor de un lugar, en Francia: sondeos y pozos, canteras y minas cerradas, movimientos del terreno, cavidades. Funciona sin ningún mapa tuyo.

- **Abrirla**: en la pantalla de inicio, el icono **Subsuelo** del encabezado del mapa (o debajo del mensaje cuando ningún mapa está calibrado), o **Herramientas → Subsuelo**. En un mapa georreferenciado: botón **🌍** → **Subsuelo (datos BRGM)**.
- **Buscar**: lleva el mapa al lugar deseado, elige 1, 3 o 5 km y luego **Buscar aquí**. Tras una búsqueda, **Nueva búsqueda** permite apuntar a otra zona. La flecha junto a la cruz pliega la barra para agrandar el mapa. La lupa busca una ciudad o un punto GPS. En un mapa tuyo: **Buscar alrededor del plano**. Nada sale antes de ese gesto, y lo que sale se dice en dos líneas bajo los botones, con su peso si es grande; **Detalle** da el texto completo (sitios contactados, redondeos).
- **Leer**: un número agrupa varios puntos; tócalo para separarlos. Cada capa se marca y se desmarca. **El más cercano** y **El más profundo** llevan allí con un gesto; **Lista** muestra todos los puntos, ordenados por distancia o por profundidad: toca una línea para ir al punto y abrir su ficha.
- **Copiar**: en la ficha de un punto, con su posición, la fuente, la licencia y la fecha.
- **Guardar** (en la lista): un archivo para hoja de cálculo (CSV) o para mapa (GeoJSON), con las capas marcadas. ⚠️ Contiene la zona que has buscado. Desde un mapa tuyo, contiene todo el sector, sin nada del mapa.
- **Profundidad frente a los niveles**: en un mapa cuyas profundidades de nivel has introducido, la ficha de un sondeo dice entre qué niveles se detiene. Es un orden de magnitud: no se tiene en cuenta el relieve.
- **Ajustar la profundidad con un sondeo**: en un mapa georreferenciado cuya profundidad está introducida, la ficha de un sondeo dice en qué galería cae, o a cuántos metros está. **Ajustar la profundidad**: indica si has leído el **techo** o el **suelo** del vacío, y a qué profundidad. Cuando el BRGM ha descrito un vacío en ese sondeo, la app lo propone como valor inicial, que debes comprobar; **Pedir sus capas al BRGM** lo busca si aún no has abierto un corte aquí. La app muestra cada nivel antes y después; **Validar** los desplaza todos los mismos metros, alturas y separaciones no cambian. ⚠️ La profundidad alcanzada por el sondeo no es la del vacío: sin vacío descrito, se lee en el corte del sondeo, que se pide al BRGM con su referencia (su sitio de fichas está cerrado desde octubre de 2026). Si dos sondeos no coinciden, la app muestra la diferencia y eliges cuál se usa. **Deshacer el ajuste**, en la ficha del sondeo, restaura las profundidades anteriores. El lugar del sondeo pasa a ser también el punto de referencia del corte del terreno.
- **Corte del terreno**: en la banda, **Corte del terreno** (o **Corte**, junto a la lista). Toca el mapa para poner A y luego B; los dos extremos se mueven después con el dedo. **Ver el corte** muestra el suelo de perfil según el IGN, los sondeos a menos de 50, 100 o 250 m a su profundidad, con las **capas** que atravesaron cuando el BRGM las ha descrito, y el valor real de la ampliación de las alturas. La línea mide 50 m como mínimo y 10 km como máximo. Desliza el dedo por el dibujo para leer un valor; **Imagen** conserva una copia. El relieve viene del **LiDAR HD** del IGN (un punto cada 50 cm) cuando cubre toda la línea; si no, toda la línea viene de su relieve más antiguo y menos fino, **RGE ALTI**. El que se ha usado está escrito en la pestaña **Info** y en la imagen, igual que junto a una altitud pedida al IGN. Ninguno de los dos muestra galerías ni huecos. Durante la petición, una barra avanza a medida que llegan el relieve y después los sondeos, y cuenta los sondeos recibidos.
- **El mapa y el corte juntos**: el corte se abre al lado del mapa, debajo en una pantalla vertical. Toca un sondeo en el corte: queda rodeado en el mapa. Tócalo en el mapa: queda elegido en el corte, y un segundo toque abre su ficha. Un punto sigue tu dedo a lo largo de la línea. Los sondeos del corte se colocan en el mapa, incluso sin búsqueda. En el teléfono, el botón **Ampliar el corte** lo muestra solo; **Ver en el mapa** muestra el mapa entero con el sondeo rodeado, y **Volver al corte** lo encuentra tal como lo dejaste. Si mueves la línea, el corte se cierra: toca **Ver el corte** para el nuevo.
- **Las cuatro pestañas del corte**: el dibujo se queda en su sitio, lo que cambia está debajo (al lado en un teléfono apaisado, con el corte ampliado). **Lectura** dice lo que hay bajo tu dedo, con **Ver en 3D**, **Imagen** y **Rehacer**. **Capas** es la leyenda: toca una capa del dibujo y su nombre se subraya. **Ajustes**: capas del mapa, distancia de los sondeos, capas supuestas, búsqueda alrededor de la línea. **Info**: fecha, fuente, límites y lista de sondeos. Un sitio que no responde se indica entre el dibujo y las pestañas, sea cual sea la pestaña abierta.
- **Canteras, cavidades y movimientos del terreno en el corte**: vienen de una búsqueda; sin ella, el corte lo dice y propone **Buscar alrededor de la línea** (pestaña **Ajustes**). Su icono se coloca en el suelo, nunca en profundidad: el BRGM no la da. Desmarca una capa: desaparece del mapa y del corte.
- **Ver el corte en 3D**: en un plano georreferenciado con las profundidades introducidas, **Ver en 3D** en el corte abre un bloque de terreno, que puedes cortar a lo largo de la línea A-B, con tus galerías, estructuras (pilares, frentes, muros) y zonas (relleno, agua, derrumbe…) debajo y los sondeos en columnas (del lado abierto, solo los cercanos al corte, a la distancia que elegiste). Un dedo lo gira, dos dedos lo mueven y lo amplían; la flecha de abajo a la derecha vuelve a la vista inicial. Toca una galería, un pilar o una zona: se muestran su nombre o su nivel y el espesor aproximado de terreno encima. Los tipos y capas ocultos en el mapa tampoco se dibujan aquí. El bloque se abre **entero**, con el terreno semitransparente y las alturas exageradas 2 veces (está escrito arriba a la derecha). Tres pestañas debajo, sin cambiar el tamaño del bloque. **Corte A → B**: el corte de perfil y el cursor que lo mueve; con el bloque entero, muestra la línea A-B; una vez movido, la casilla **Abrir en el corte** quita o devuelve el terreno de delante. **Aspecto**: **transparencia** del terreno, **alturas** (×1: proporciones reales) y **Foto aérea** en lugar del relieve sombreado. **Info**: gestos, límites y fuentes. La flecha a la derecha de las pestañas las pliega. La app pide al IGN el relieve de un rectángulo ampliado y redondeado, nunca el lugar de tus galerías: unos 4 MB, escritos junto al botón antes del envío; una barra sigue lo que llega. Si el BRGM no ha respondido, el bloque se abre sin sondeos y lo dice. ⚠️ Los niveles se colocan en plano, a la profundidad introducida: los espesores son aproximados, nunca juzgues con ellos la solidez del terreno. Si falta una profundidad, la escala o el punto de medida, una frase lo dice en lugar del botón.
- **Las capas del subsuelo**: un color y un número por formación (nombres franceses: Calcaire grossier, Argile plastique…), de la más joven a la más antigua en la leyenda. Toca una capa de un sondeo para leer sus profundidades y lo que encontró el sondeo (en francés); las dos flechas pasan a la capa vecina. Un vacío o una cantera señalados por el sondeo aparecen cuadriculados. Entre dos sondeos, las capas pálidas de límites discontinuos son **supuestas**: la casilla **Capas supuestas entre los sondeos** las oculta. La app sabe ordenar las formaciones de la región de París; en otros lugares, las capas quedan rayadas, con su texto. En ciudad, un corte puede recibir hasta unos treinta MB.
- **Tus galerías en el corte**: en un mapa georreferenciado, introduce la profundidad de tus niveles (⚙️ Ajustes → **Mapa → Niveles: profundidad y altura**, o **Profundidad y altura de las galerías** en un mapa de un solo nivel) y luego toca una sola vez el lugar del mapa donde se mide (el pozo, la entrada). El corte coloca tus galerías debajo y dice cuánto terreno hay encima. Ese punto se queda en tu dispositivo y se cambia cuando quieras.
- **Lo que el corte no dice**: una falla, un hundimiento o una cantera entre dos sondeos no aparece. Prueba en París: una capa supuesta está a 2 m de la real la mayoría de las veces, a veces a más de 8 m. Tus galerías son planas, según la profundidad introducida. Nunca sirve para juzgar la solidez del terreno.
- **Bajo tierra**: el botón de guardar de la banda conserva la zona en el dispositivo; se vuelve a leer sin conexión.

⚠️ Estos datos son indicativos e incompletos: ningún punto no significa ningún peligro. No dan ningún derecho de acceso ni sirven para decidir un descenso. Para desactivar la herramienta: ⚙️ Configuración → Privacidad → **Herramienta Subsuelo**.

---

## 📖 Modo Historia

El botón **📖** de la barra de arriba (a la derecha, junto a 🚨) abre tu **cuaderno de exploración**, propio de cada mapa, en dos pestañas.

### 📝 Nota libre

Una nota por mapa, **guardada mientras escribes**. Se muestra con formato; **✏️ Editar** abre el texto, con una barra de herramientas (negrita, cursiva, títulos, lista, enlace, código, cita), y **👁️ Vista previa** vuelve a la presentación. La nota admite Markdown (`**negrita**`, `# Título`, `- elemento`).

### 📚 Documentos PDF

Hasta **10 documentos PDF por mapa**: informe, mapa en papel escaneado, artículo, levantamiento topográfico…

- **📥 Importar un PDF** añade uno; **🗑️ Quitar** elimina el que se muestra. La lista aparece en cuanto hay varios.
- Los documentos incluidos con el mapa (📕) van al principio de la lista. Se copian en tu dispositivo la primera vez que lo abres; si los quitas, vuelven la próxima vez que se abra el mapa.
- Aviso a partir de **25 MB** acumulados, rechazo a partir de **100 MB**.
- El documento se muestra **en la ventana**, página tras página, incluso **sin conexión**: desplázate, **pellizca para hacer zoom** (en ordenador: Ctrl + rueda, o los botones **−** y **+** de abajo), el botón de ajuste vuelve al ancho de la ventana y el botón de **pantalla completa** lo amplía a toda la pantalla (tócalo otra vez para volver). El número de la página que lees aparece a la izquierda de los botones.
- **Abrir / Guardar** pasa el documento a tu dispositivo: vista previa, **Guardar en Archivos**, Libros… Si el dispositivo no puede compartir un archivo, lo sustituye un enlace **Descargar el PDF**. En ordenador y Android, **↗️ Abrir en una pestaña** también lo abre en el lector del navegador (búsqueda, impresión).
- En un dispositivo demasiado antiguo para mostrarlo (iPhone anterior a iOS 26.2, navegador sin actualizar), o si el documento no se abre (protegido con contraseña…), conservas **Abrir / Guardar**; en ordenador y Android, el lector del navegador ocupa su lugar en la ventana.
- Tus documentos también se consultan desde **📔 Mi cuaderno → 📖 Relatos**, sin cargar el mapa.

**Exportación**: la nota y los documentos se van con la exportación de sesión y se **añaden** al mapa al reimportarla (no se sobrescribe nada). La exportación **anonimizada** los deja fuera. Todo se queda en tu dispositivo.

---

## ✏️ Añadir puntos

El botón **✏️** de la barra lateral activa o desactiva el modo añadir. Activado, cada toque en el mapa coloca un punto:

1. Pulsa **✏️** (se resalta) y toca el lugar en el mapa
2. Rellena el **Nombre** (obligatorio), el **Tipo** y, si quieres, una **Descripción**
3. Confirma con **✅ Añadir**

**El tipo** da el icono del punto. Los tipos se agrupan por familias — 🕳️ Pozos, 🪜 Acceso (**verde = abierto, rojo = cerrado**), ⚠️ Señalización (con ![](../../icon/fontis.png) **Fontis**, un hundimiento del techo en campana), ⛏️ Patrimonio (![](../../icon/ossuaire.png) **Osario**, ![](../../icon/outil.png) **Herramienta de cantero**), 🚨 Rescate — y la 🗺️ Leyenda los muestra todos. **— Sin tag (por defecto) —** conserva el icono por defecto. **➕ Crear un nuevo tag…** añade un tipo a tu sesión: le das un nombre libre, con espacios y acentos (p. ej. «Fuente del cantero»). Se añade a tu 🗺️ Leyenda con el icono por defecto, puedes renombrarlo y cambiar su icono allí, y viaja con tu sesión y tus exportaciones. Un nombre ya creado reutiliza el mismo tipo.

**⚠️ Tipo Peligro: fecha de constatación.** Un punto de tipo **Peligro** lleva una **📅 Fecha de constatación**, el día en que se vio el peligro: rellenada con hoy, modificable, para vaciar si no la conoces (un punto Peligro más antiguo sigue sin fecha mientras no le pongas una). Su ventana muestra «Constatado el …» y recuerda que **el estado de un sitio no está certificado: un peligro registrado puede haber cambiado desde su fecha de constatación.** La fecha sale con la exportación de sesión, el KMZ, el GPX y el GeoJSON (releída por la importación KMZ y GPX), nunca con la exportación anonimizada.

### ✏️ Modificar o reposicionar un punto

En **tus** puntos, la ventana del punto ofrece:

- **✏️ Editar** — vuelve a abrir la ventana ya rellenada (nombre, tipo, descripción, fotos), y luego **💾 Guardar**. Si cambias el nombre de un punto, sus fotos lo siguen.
- **📌 Reposicionar** — aparece un aviso «Haz clic en la nueva posición de …»: tu siguiente toque mueve el punto allí. El punto conserva todo lo demás (nombre, tipo, fotos, nivel). **Cancelar** en el aviso o Escape lo abandona.
- **🎯 Aumentar la precisión** — para un punto apartado de su lugar real para que se lea bien (placas en todas las paredes de un cruce…). Aparece un aviso «toca el punto exacto»: tu siguiente toque marca el **punto preciso** (la pared de la placa…), el icono no se mueve. **Gatera**: toca el **inicio** y luego cada punto de su trazado hasta el **final** (2 puntos como mínimo, tantos como quieras para seguir un codo) y después **✓ Terminar** (o Intro). **Quitar el último punto** (o Retroceso) deshace el último toque, sin guardar nada. La ventana ofrece después **🎯 Rehacer el punto preciso** y **Quitar la precisión**; en una gatera, Rehacer retoma su trazado donde está (quitar el último punto o seguir). **✕ Cancelar** o Escape lo abandona. **🧭 Ir allí**, **➕ Ruta** y **📍 Estoy aquí** apuntan entonces a ese punto preciso (una gatera: el centro de su trazado, medido a lo largo), en el mapa como en 3D.

En el mapa, una línea dorada de puntos une el icono con un pequeño cuadrado en el punto preciso (gatera: un cuadrado en cada punto, unidos por su trazado). Se ve en cuanto acercas lo suficiente (unos 100 m en el ancho de un teléfono), y siempre que la ventana del punto está abierta. **🧭 Ir allí**, **➕ Ruta** y las referencias del guiado apuntan al punto preciso; en 3D, la forma se coloca allí. Las exportaciones KMZ, GPX y GeoJSON conservan la posición del icono; la exportación de imagen avanzada y el PDF dibujan la línea de puntos y el cuadrado como el mapa, incluso de lejos (casilla **Puntos precisos**, marcada al principio, y una línea en la leyenda); la exportación de sesión y la anonimizada llevan el punto preciso. Los pasos entre niveles (escaleras, pozos) no lo tienen: sus enlaces cumplen ese papel.

Todo se deshace con ⏪ (`Ctrl+Z`). Para quitar un punto: **🗑️ Eliminar este punto**, en su ventana (ver 🧹 Borrar y corregir).

### 📸 Fotos adjuntas a los puntos

Hasta **5 fotos por punto**, guardadas solo en tu dispositivo. En la ventana de añadir o de editar, sección **📸 Fotos**:

- **📷 Tomar foto** abre la cámara (móvil); **🖼️ Desde la galería** permite elegir varias de una vez.
- Cada foto se **comprime** (una foto de varios MB pasa a pesar unos cientos de KB) y se **limpia**: la posición GPS de la toma y el modelo del aparato se borran antes de entrar en la app. Solo su **fecha de la toma** se lee antes de la limpieza y se guarda **junto a** la foto (nunca en el archivo): la pantalla completa muestra «Tomada el …». Sin esa fecha (captura de pantalla, foto ya limpiada), muestra «Añadida el … (fecha de la toma desconocida)».
- Una foto que el navegador no sabe leer (archivo dañado, formato no compatible) se **rechaza** con un mensaje: nunca entra tal cual.
- **Quitar una foto**: la cruz ✕ roja de la miniatura la marca para borrar, la flecha verde ↺ lo anula. No se borra nada antes de **💾 Guardar**.
- **Cerrar sin guardar** borra las fotos que acababas de añadir y anula las marcas.

**Verlas**: la ventana del punto muestra las miniaturas — un toque abre la pantalla completa (pellizca o usa la rueda para hacer zoom, desliza para pasar a la siguiente, `← →` y `Esc` en PC). El contador **📸** de la barra superior abre el detalle de la sesión.

**Llevártelas**: marca la casilla 📸 de las fotos en **⬆️ Exportar → Exportación completa** o **Exportación avanzada**, o en la conversión del **📊 Editor de datos**; cada foto lleva la ficha de su punto (nombre, posición, nivel, tipo: lo necesario para ♻️ recrear un punto desaparecido), su fecha de la toma y su fecha de adición. Un archivo reimportado **añade** sus fotos a las del dispositivo — una foto ya presente no se duplica y no se borra ninguna. Con **🛡️ Anonimizar para compartir públicamente**, cada foto se renombra y se vincula al código anónimo de su punto, sin su ficha ni sus fechas; una foto que no puede limpiarse queda excluida.

**📌 Foto «por asignar»**: antes de la v2.3.0, una foto se guardaba con el **nombre** de su punto. Si varios puntos llevan el mismo nombre, la app no adivina a cuál pertenece: en la burbuja de cada uno de esos puntos, la foto aparece con un **marco naranja punteado** y un botón **📌 Foto N: es este punto**. Tócalo en la burbuja del punto correcto. Nunca se borra nada. Las fotos cuyo nombre lleva un solo punto se asignan solas, y las que tomes ahora siguen a su punto aunque lo renombres.

**📸 Mis fotos — y las fotos de un punto eliminado**: en **🧰 Herramientas** de la pantalla de inicio, **📸 Mis fotos** muestra todas las fotos del dispositivo, mapa por mapa, agrupadas por punto (un toque = pantalla completa). **Eliminar un punto no elimina sus fotos**: pasan al grupo **⚠️ Sin punto** y se conservan hasta que decidas — **🔗 Vincular** (a un punto de la lista, o **🗺️ Elegir en el mapa** si el mapa está abierto; se rechaza, indicando los huecos libres, si el punto pasaría de 5 fotos — entonces no se cambia nada), **♻️ Recrear el punto** (en su posición, nivel, tipo y nombre; el mapa se abre si hace falta), **💾 Guardar** (un ZIP en el dispositivo) o **🗑️ Eliminar** (tras confirmar). **⏪ Deshacer** la eliminación de un punto le devuelve sus fotos. Si los puntos de un mapa no se pueden leer desde el inicio (mapa ausente o inaccesible), sus fotos quedan **🔎 a comprobar al abrir el mapa** — nunca se declaran sin punto por error. Al abrir un mapa con fotos sin punto, un mensaje discreto **📸 N foto(s) sin punto** propone **Ver**las.

> ⚠️ Las fotos ocupan el almacenamiento del navegador (de unas decenas a unos cientos de MB según el dispositivo); aparece un aviso cerca del límite. En iPhone, el sistema puede vaciar ese almacenamiento si le falta espacio: exporta con regularidad. **💥 Reiniciar todo** también borra las fotos, y borrar una foto no se puede deshacer.

---

## 🛣️ Trazar vías

En el grupo **🛣️ Trazados**:

- **🟩 Ruta principal**, **🟪 Ruta secundaria**, **🟨 Camino**
- **🪜 Unión entre niveles** — solo en un mapa multinivel (ver 🏗️ Modo multinivel)

Pulsa un tipo y toca el mapa punto a punto. Para terminar el trazado, **vuelve a tocar su último punto** (o pulsa **✅ Validar el trazado en curso**): la herramienta sigue encendida y el toque siguiente empieza el trazado siguiente del mismo tipo. Volver a tocar el **primer** punto, en cambio, añade un punto: así se cierra un bucle de galería. ⏪ justo después de terminar reabre el trazado para prolongarlo. Vuelve a pulsar el tipo para apagar la herramienta. La 🪜 Unión es la excepción: cada toque es un punto, y ✅ la termina apagando la herramienta.

### Detectar galerías en la imagen del mapa

El botón **Detectar galerías** del grupo **🛣️ Trazados** (también en el **📊 Editor de datos** y en el **Generador**) traza por ti el eje de las galerías dibujadas en la imagen del mapa, para completar un mapa trazado a medias. Su ventana es propia: solo busca galerías, nunca pilares.

1. **Galería de color** (galerías sombreadas en gris entre muros negros, por ejemplo): toca **Galería** y luego el interior de una galería en el mapa (varias muestras posibles); **Elegir la zona** y luego dos esquinas de un marco, o **Todo el mapa**.
2. **Galería blanca entre dos muros** (del color del fondo): **Rellenar con un toque** y luego toca el interior de cada galería; se rellena hasta los muros y su eje se añade a la vista previa. Toca una galería rellenada para quitarla; **Ctrl+Z** (Cmd+Z en Mac) o **Quitar el último** quita la última rellenada, una a una, sin tocar el historial del mapa. Una galería que llega al fondo o al borde de la imagen se rechaza con un mensaje, igual que una zona mucho más ancha que una galería (el fondo alrededor del mapa): trázala a mano.
3. La vista previa muestra un trazado por galería, largo y sencillo; un punto marca los extremos unidos a tu red. Toca un trazado para quitarlo o volver a ponerlo. Elige el **Tipo de trazado** (Ruta principal al empezar) y luego **Añadir**: un solo **Deshacer** quita todos los trazados.

Las letras, los puntos de referencia y las líneas de rótulo dibujadas dentro de una galería se ignoran: la galería no se corta. Los pilares que ya has colocado se rodean. Lo que ya está trazado (en el mismo nivel) no se traza otra vez, y un trazado nuevo termina exactamente en un punto de tu trazado existente, o sobre él: el itinerario pasa de uno a otro. Tus trazados existentes nunca se modifican. Solo dos ajustes: **Simplificación** (menos puntos, 0,5 m al empezar) y **Rama mínima** (se quitan los callejones más cortos, 1,5 m al empezar), en metros si el mapa tiene escala, si no en píxeles; moverlos rehace la vista previa sin volver a leer la imagen. En el **Generador**, lo que añades va a una capa **Trazados detectados** del plano generado, aparte de las **Estructuras detectadas**, ya alineada con la imagen; volver a lanzarlo añade a ella.

---

## ⬛ Trazar zonas

En el grupo **⬛ Zonas**, superficies cerradas para anotar el mapa:

| Tipo | Aspecto | Efecto en el itinerario |
|---|---|---|
| ⬛ **Colmatado** | gris oscuro | **evitado** si existe otro camino; si no, atravesado, y el resultado lo indica |
| 🟥 **Derrumbe** | rojo | como el Colmatado |
| 🟦 **Agua** | azul, más oscuro según su profundidad | ralentiza según su profundidad; **profunda** evitada si la casilla está marcada; **inundada** (sifón) nunca atravesada |
| ⛔ **Inaccesible** | rayado rojo oscuro / negro | **bloquea** el paso |

Pulsa un tipo, coloca al menos 3 puntos (en punteado) y cierra la zona: **vuelve a tocar el primer punto** (un círculo lo rodea desde el 3.er punto) o pulsa **✅ Cerrar la zona en curso**. La herramienta sigue encendida: toca directamente la zona siguiente y vuelve a pulsar el tipo para apagarla. Sea cual sea el orden del trazado, el agua se muestra debajo, luego el suelo elevado o rebajado, las zonas colmatadas, los derrumbes, y lo inaccesible encima de las demás zonas; las estructuras (pilares, muros, frentes de cantera) quedan siempre por encima de las zonas. El **suelo elevado**, el **suelo rebajado** y la **zona de unión** se dibujan igual, desde el grupo **⬛ Suelo y relieve** (más abajo).

### ⬛ Suelo y relieve — suelo elevado, suelo rebajado

El grupo **⬛ Suelo y relieve** de la barra derecha, entre la edición de puntos y los trazados, dibuja el suelo de una galería donde no está a nivel: **⬆️ Suelo elevado** (escombros o masa sin explotar: solo llena una parte de la altura, y se camina encima), **⬇️ Suelo rebajado** (un hueco, o un agujero que desemboca en el nivel de abajo) y, en un mapa multinivel, **🪜 Zona de unión** (ver 🏗️ Modo multinivel). Suelo elevado y suelo rebajado son el mismo objeto: donde se nombra el tipo sin un objeto concreto (línea de la leyenda, casilla de un filtro o de una exportación), se llama **Suelo elevado / rebajado**; un mapa ya levantado no cambia. En el mapa: un velo ligero de arena, granos dispersos y un borde granulado, contorno discontinuo — lo que hay debajo (pilares, galerías) sigue siendo legible; el itinerario no queda bloqueado (ver más abajo). **Colmatado** (grupo Zonas) sigue siendo la zona rellena hasta el techo.

Su burbuja se ajusta por pasos, de arriba abajo; cada elección se aplica en cuanto se toca, la burbuja sigue abierta y ⏪ la deshace:

- **⬆️ Elevado / ⬇️ Rebajado**: los dos botones de arriba. Tocar el otro conserva la misma parte, al otro lado del suelo.
- **Altura** (suelo elevado) o **Profundidad** (suelo rebajado): ¼, ½ o ¾ de la altura de la galería, con los metros escritos bajo cada botón, según la altura del nivel (ajustes del plano). Ya no hay botón que validar.
- Sin valor, un suelo elevado cuenta como ½; un suelo dibujado con **Suelo rebajado** empieza en −½.
- **Otra**: un valor libre, como 0,9, o negativo para un suelo rebajado, como −0,4. El botón **±** junto al campo invierte el signo (en el teléfono, el teclado numérico no tiene signo menos), **✓** o la tecla Intro valida. Por debajo de −1, el valor se rechaza, y la burbuja lo dice. En el mapa, los granos de un suelo rebajado son claros, hundidos, sin guijarros.
- **Hasta abajo** (suelo rebajado, mapa de varios niveles): toca este botón, junto a ¼ ½ ¾, cuando el suelo rebajado atraviesa hasta el nivel de abajo (el nivel alcanzado está escrito debajo). El suelo baja entonces hasta el suelo de ese nivel (la burbuja dice cuál y cuánto), y su techo se abre sobre el contorno de la zona. Tocar después ¼, ½ o ¾ cierra el agujero y devuelve el hueco a esa parte, en un solo gesto. El hueco atraviesa en cuanto el nivel de abajo está levantado bajo la zona: bastan unos pilares, sin trazado ni enlace que dibujar. Si no hay nada levantado allí, la burbuja lo indica («pozo ciego») y el hueco se detiene en la roca, en la parte elegida. En un mapa sin nivel debajo, el botón no existe y el suelo rebajado sigue siendo un simple hueco. Nada cambia mientras no se toque; no existe para un suelo elevado y se deshace con ⏪. En el mapa, la zona toma un motivo de rombos y una flecha ↓ seguida del nivel alcanzado; cuando solo se muestra el nivel de abajo, el contorno de la abertura se dibuja allí en línea de puntos. En la **vista 3D**, se baja a pie por la pendiente colocada, se llega a la galería de abajo y se sube por el mismo camino; visto desde abajo, se ve la abertura en el techo. Sin pendiente, es un hueco en el suelo: se cae en él y se llega al suelo del nivel de abajo, libre de caminar. Para salir, acércate a un borde del hueco: la vista propone **volver a subir** y te deja en el suelo del nivel de arriba, justo en el borde. Una escalera o un pozo (con o sin peldaños) colocado dentro de la zona sirve también de paso en los dos sentidos, sin trazado que dibujar. Un paso entre niveles (escalera de mano, pozo, escalera, incluso subida a pie) cuya llegada de arriba cae dentro del hueco te deja en el borde más cercano, de pie en el suelo del nivel de arriba; si el hueco no tiene ningún borde libre (rodeado de muros o pilares), el paso se rechaza y un mensaje lo indica (una escalera subida a pie te deja entonces donde llega). Un pilar del nivel atrapado en el hueco, incluso a caballo sobre su borde, baja como roca hasta el suelo de abajo, y un pilar del nivel de abajo bajo el hueco sube hasta el techo. Un frente de cantera o un muro (línea) baja también, solo en su parte situada sobre el hueco. **Itinerario**: solo pasa por ahí si un **trazado de unión** enlaza los dos niveles en ese lugar, o si hay una escalera o un pozo colocado dentro de la zona (une entonces las galerías trazadas de los dos niveles). La línea plegada **Ruta por este agujero** de la burbuja lo dice con una palabra («unido» o «sin unión»); abierta, da el detalle, y **Proponer un enlace** muestra el trazado en el mapa antes de pedirte que lo crees; también puedes dibujarlo tú mismo. El ajuste sigue a la zona en las exportaciones **KMZ** y **GeoJSON** (propiedad `debouche`), y las exportaciones de imagen muestran la flecha y la línea de puntos.
- **Tipo**: en la burbuja, **Relleno** (por defecto) o **Masa sin explotar** (roca dejada en su sitio, nunca extraída). La elección se aplica al instante y se deshace con ⏪. Solo existe para un suelo elevado. En el mapa, una masa sin explotar conserva la misma arena, con un aparejo de bloques en lugar de granos; la leyenda la añade en cuanto el plano tiene una, y en las exportaciones de imagen es algo más densa. La Hoja de cálculo la cambia en su columna **Tipo** (solo parte positiva: vacía y bloqueada si no), aplicada con el resto de la tabla. Sigue a la zona en las exportaciones **KMZ** y **GeoJSON** (propiedad `nature`), y la importación SIG la relee.
- **Pendientes (n)**: una línea plegada de la burbuja, tócala para abrirla (el número de pendientes está escrito en ella). Sin pendiente, el suelo está a altura completa en todas partes y sus bordes son rectos. Para indicar por dónde se sube, pulsa **Colocar una pendiente**, toca el **borde bajo** de la zona (desde el que se sube) y luego el punto donde la pendiente llega arriba: más allá, es plano (**Sin fin**: la pendiente llega al borde opuesto). La burbuja permite después **mover el fin** o quitarlo. Los demás bordes son frentes rectos: en 3D se suben, aupado encima, y se cae al pie al bajar (salvo donde quedarían menos de 0,5 m bajo el techo). Puedes colocar varias (se sube entonces por cualquiera); cada una se quita con su cruz en la burbuja. En el mapa, unos galones muestran el sentido de la subida; la leyenda los explica. Con una parte negativa, la pendiente baja.
- En el mapa, cuanto más alta es la parte, más granos hay.
- Con 1 o más, la galería está llena: la burbuja propone pasar la zona a **Colmatado**.
- La **Hoja de cálculo** tiene una columna **comble**, con las mismas opciones.
- El valor sigue a la zona en las exportaciones **KMZ** y **GeoJSON**. En la **importación SIG**, «ms», «sol relevé», «sol abaissé» y «remblai partiel» dan un suelo elevado (rebajado si la parte es negativa); una columna de altura opcional da su parte (0,5 o 50 %). Un polígono cuyo tipo no se reconoce pasa a suelo elevado, y la pantalla de correspondencia dice cuántos.
- En la **vista 3D**, se camina encima: su parte superior es plana a su altura, y se sube a ella por una pendiente. De pie si quedan 1,8 m o más bajo el techo, agachado entre 1 y 1,8 m, arrastrándose entre 0,5 y 1 m; por debajo de 0,5 m ya no se pasa (siempre puedes dar media vuelta). La cinta del itinerario, los paneles y el minimapa siguen. Un suelo rebajado baja de la misma manera. Un borde recto (sin pendiente) se cruza en cualquier sitio: se sube, izado encima, y se baja cayendo, salvo donde quedarían menos de 0,5 m bajo el techo. En una pendiente empinada, la marcha se ralentiza (hasta la mitad de velocidad).
- **Itinerario**: la longitud recorrida sobre un suelo elevado cuenta según el espacio que queda bajo el techo, punto por punto (incluidas las pendientes): de pie (1,8 m o más) normalmente, agachado (1 a 1,8 m) como 1,5 veces la longitud, arrastrándose (0,5 a 1 m) como 3 veces; por debajo de 0,5 m, el paso queda cortado. El itinerario toma así otro camino cuando es más rápido. La **distancia mostrada sigue siendo la real**; el **tiempo estimado** de la ventana Itinerario y el **tiempo restante del guiado** cuentan la ralentización, y la ventana dice «Pasa por un suelo elevado: agachado / arrastrándose durante ~X m». La salida de emergencia propone la salida más **rápida** de alcanzar, no necesariamente la más cercana. Un suelo rebajado no cambia nada. La salida de emergencia sigue la misma regla; en una **evacuación en camilla** (modo Rescate), un suelo elevado que deja menos de 1,8 m se evita en cuanto existe otro camino (nunca bloquea, salvo por debajo de 0,5 m).

### ⛔ Zona «Inaccesible» — bloquea el itinerario

Una zona ⛔ prohíbe al itinerario atravesarla (derrumbe reciente, agua profunda…): el cálculo busca otro camino, o falla y lo dice. Solo bloquea **sus niveles** (una zona puede tocar varios, ver « 🏗️ Modo multinivel »), y sigue contando aunque ocultes la capa de zonas. En el menú ⬛ Zonas, la información emergente de **⛔ Inaccesible** lo recuerda.

La casilla **Respetar las zonas inaccesibles, los muros (línea) y los niveles inundados** de la ventana Itinerario (marcada de origen) permite relajarla. El **Modo Rescate** y «Estoy perdido» la respetan siempre. Para «evitar si es posible», usa mejor las **🚫 Preferencias de evitación** del itinerario.

---

## 🏛️ Estructuras (pilares, muros, frentes de cantera)

Para las canteras: los elementos portantes y el avance de la explotación, en el grupo **🏛️ Estructuras**. Solo una cuenta para el itinerario: el **muro (línea)**, que lo corta como una zona ⛔ inaccesible; las demás no tienen ningún efecto en el itinerario. El 🧭 rastreador, en cambio, no atraviesa ningún pilar, muro ni frente de cantera cuando avanza fuera de los trazados: un paso que cruzaría uno se ignora. Vale para las estructuras de su nivel, incluso ocultas. El **arco de sostenimiento**, en cambio, no bloquea nada: se pasa por debajo (itinerario, rastreador, vista 3D).

| Tipo | Forma | Color |
|---|---|---|
| 🟡 **Pilar 1ª masa** | superficie cerrada | amarillo |
| 🟠 **Pilar 2ª masa** | superficie cerrada | naranja |
| **Pilar hecho a mano** — pequeño pilar de mampostería levantado a mano, colocado con un solo toque | cuadrado de 1 m | amarillo con una cruz |
| 🔵 **Muro** (piedra seca, mampostería) | superficie cerrada | azul |
| 🟦 **Muro (línea)** — un muro levantado como trazo, a menudo en una importación SIG | línea | trazo azul |
| 🟨 **Frente de cantera 1ª masa** | línea | trazo amarillo |
| 🟧 **Frente de cantera 2ª masa** | línea | trazo naranja |
| **Arco de sostenimiento** — un arco aislado colocado de una pared a otra de la galería | línea | trazo azul fino rayado de rojo |

Pulsa un tipo, toca los puntos y vuelve a pulsar el tipo encendido (o **✅ Cerrar la estructura en curso**): un pilar o un muro (3 puntos mínimo) se cierra sobre su primer punto, un frente de cantera, un muro (línea) o un arco (2 puntos mínimo) queda como línea abierta. Un pilar o un muro se cierra también volviendo a tocar su **primer** punto; un frente, un muro (línea) o un arco se termina volviendo a tocar su **último** punto (⏪ justo después lo reabre). Tras ✅ o ese toque, la herramienta sigue encendida para encadenar el pilar o el frente siguiente; vuelve a pulsar el tipo para terminar.

Un **pilar hecho a mano** se coloca con **un solo toque**: un cuadrado de 1 m de lado (a la escala del mapa), centrado donde tocas, con los lados alineados con el mapa, en el nivel activo. La herramienta sigue encendida: cada toque coloca otro pilar, ⏪ quita el último. Sus vértices se ajustan luego como los de los demás pilares. Como ellos, no tiene ningún efecto en el itinerario, detiene al rastreador, se levanta en la vista 3D (como una columna de bloques de piedra apilados con texturas, cada pilar distinto y el mismo en cada apertura; como un bloque simple sin ellas) y cuenta como pilar en el Volumen explotado. En el mapa, la leyenda y las exportaciones de imagen y PDF es un cuadrado amarillo con una cruz fina; el KMZ y la Vista mapa lo muestran lleno. La detección nunca lo propone.

En un mapa multinivel, los elementos de **2ª masa** se colocan automáticamente **en el nivel −1** (el banco bajo la 1ª masa), sea cual sea el nivel mostrado; los demás toman el nivel activo. La lista **Nivel** de su ficha los mueve.

Un **arco de sostenimiento** se coloca **de través** en la galería, en dos toques de una pared a otra: un arco = un objeto, a repetir para cada arco. No molesta ni al itinerario, ni al rastreador, ni a la vista 3D, donde se convierte en un arco de piedra tallada sobre dos pilares, de una pared a otra, con la clave en el techo: se pasa por debajo. En ≡ Leyenda su muestra está rayada como en el mapa; las exportaciones de imagen y PDF conservan las rayas, el KMZ y la Vista mapa solo el trazo azul.

Un **muro (línea)** corta toda galería que cruza **en su nivel**: el itinerario pasa por otro lado, o falla y lo dice. La casilla **Respetar las zonas inaccesibles, los muros (línea) y los niveles inundados** de la ventana Itinerario lo relaja junto con las zonas ⛔; el Modo Rescate y «Estoy perdido» lo respetan siempre. Renombrado o recoloreado en ≡ Leyenda, conserva ese papel. Una galería que se detiene a pocos píxeles de otra queda unida a ella por el itinerario, salvo si un muro (línea) o una zona inaccesible pasa entre las dos: entonces queda separada por ese lado. Un muro llegado como **frente de cantera** o como línea de una importación se convierte en muro (línea) desde su ficha (🧹 Borrar y corregir).

### Detectar pilares y frentes en la imagen del mapa

El botón **Detectar pilares y frentes** del grupo **🏛️ Estructuras** (también en el **📊 Editor de datos**, junto a **Revisar el mapa**) dibuja por ti los pilares y los frentes de cantera que ya aparecen en la imagen del mapa. Una banda en la parte inferior de la pantalla te guía:

1. **Colores**: toca **Masa A** y luego un pilar de ese color en el mapa; haz lo mismo con **Masa B** (otro color de pilar) y **Frente** (un trazo de frente). Cada toque mide también el tamaño del pilar tocado y las variaciones de su color: toca un pilar claro, uno oscuro y uno pequeño, dos o tres toques bastan. En un plano a trazo (pilares blancos rodeados de negro), toca el interior del pilar, aunque sea junto a su trazo: se mide el pilar, no el trazo. Colores y ajustes se recuerdan para este mapa, en este dispositivo (no van ni a la sesión ni a la exportación del perfil).
2. **Zona**: toca dos esquinas opuestas del marco que analizar, o elige **Todo el mapa**. En un mapa grande, el análisis se hace a media resolución y puede tardar un minuto en el teléfono; **Cancelar** lo detiene.
3. **Vista previa**: lo encontrado se dibuja sobre el mapa, sin escribir nada. Tres controles deslizantes ajustan el resultado sin volver a lanzar el análisis: **Tolerancia de color** de los pilares (más alto: acepta colores más alejados de las muestras; los frentes conservan la de su muestra), **Tamaño mínimo** (más alto: descarta los objetos pequeños) y **Tamaño máximo** (más bajo: descarta las masas grandes, útil cuando los pilares son blancos o claros como el fondo y las galerías). Con el cuentagotas, una retícula roja muestra el punto leído; tocar el fondo lo indica, sin añadir muestra. Toca un objeto para quitarlo (o volver a ponerlo), elige el tipo de cada color (pilar o frente, 1.ª o 2.ª masa) y luego **Añadir**.

Un solo **Deshacer** del historial quita todo lo que se acaba de añadir. Lo que ya está dibujado en el mismo nivel no se añade una segunda vez: puedes volver a lanzarlo en una zona vecina sin duplicados. Los niveles siguen la regla del dibujo a mano (2.ª masa en el nivel −1); si el nivel o los filtros ocultan lo que se acaba de añadir, un mensaje lo dice. Una banda de galería (o un muro trazado como línea) del mismo color que los pilares se reconoce por su forma y no se coloca como pilar, aunque esté soldada a ellos. La línea que rodea un pilar detectado marca dónde termina el pilar: no es un frente. Si descartas ese pilar (controles de tamaño), su contorno vuelve a ser un frente; los frentes alejados de los pilares no cambian. Dos pilares que se tocan salen como uno solo, un frente que pasa bajo un pilar en dos trozos, y un pilar muy alargado puede tomarse por una banda: corrígelos después (abajo). Durante la detección, la vista girada se endereza. En un nivel distinto del 0, solo se leen las capas de imagen de ese nivel mostradas en los filtros ≡: un nivel sin imagen, o con todas sus capas ocultas, se rechaza con un mensaje (no se toma nada de la imagen de otro nivel). Con el cuentagotas o al trazar el marco, tocar un pilar ya dibujado toma la muestra sin abrir su ficha.

**Corregir un pilar mal detectado**, una vez cerrada la ventana y apagadas las herramientas de dibujo: un pilar aproximado se retoca sin volver a dibujarlo, con una **pulsación larga** (clic largo con el ratón) sobre una de sus esquinas, y arrastrar; una pulsación larga sobre un lado añade allí una esquina (ver **✋ Ajustar una forma**). Un pilar cortado en trozos por un trazo se vuelve a unir con **Sumar estructuras**; un pilar falso se quita con **🗑️ Eliminar** en su ventana; dos pilares soldados en uno: elimínalo y vuelve a dibujarlos, a mano o con **Rellenar con un toque**. Un pilar olvidado se dibuja a mano. La primera vez que añades pilares encontrados en el mapa, un mensaje lo recuerda, con un botón **Ayuda**; el botón de ayuda de la banda lleva a la misma ficha.

**Rellenar con un toque** (misma banda, en el paso de los colores): para un mapa a trazo, cuando los pilares están dibujados por su contorno. Elige el tipo, ordenado en dos grupos: **Rellenar una forma cerrada** (pilares, muro y tus tipos de estructura en superficie) o **Seguir un trazo** (frentes y estructuras en línea, más abajo); luego, para una forma cerrada, toca el interior de cada contorno: la zona se rellena en la vista previa, y sigues. ¿Un error? Toca la zona para quitarla (tocarla de nuevo la vuelve a rellenar), o usa **Ctrl+Z** (Cmd+Z en Mac) y el botón **Quitar el último**: quitan la última zona rellenada, una a una. Mientras la ventana está abierta, Ctrl+Z no deshace nada más. Luego **Añadir** lo coloca todo de una vez y un solo **Deshacer** del historial quita todas las zonas. El **Pilar hecho a mano**, que se coloca con un solo toque, no está en la lista. Un hueco de 1 o 2 píxeles en el trazo se cierra solo, y un pilar muy pequeño, aunque esté borroso, se rellena igualmente si tocas su centro claro; un contorno más abierto, o una zona demasiado grande para una estructura, se rechaza con un mensaje: trázalo a mano. El límite, en un mapa con escala: 80 m de lado en el teléfono, 200 m en el ordenador. Más allá, el mensaje propone **Reintentar hasta 160 m** (400 m en el ordenador): una masa grande pasa entonces; si se sigue rechazando, a menudo el trazo tiene un hueco. Una zona ya dibujada en el mismo nivel no se añade una segunda vez. El contorno pasa por el centro del trazo: el trazo forma parte del pilar; dos pilares separados por un mismo trazo se lo reparten.

**Rellenar con un toque sobre un frente**: elige un tipo del grupo **Seguir un trazo** (Frente 1ª masa, por ejemplo) y toca el trazo del propio frente. La aplicación lo sigue hasta sus dos extremos y lo añade a la vista previa; donde otro trazo lo cruza (un cruce), el seguimiento se detiene. Para continuar más allá del cruce, toca el trazo más lejos: el nuevo tramo se une exactamente al primero (un punto dorado marca la unión), sin modificarlo. Un trazo de cota fino que atraviesa el frente no lo detiene, y un frente que toca un pilar lleno se detiene en el borde del pilar. Un frente ya colocado no se coloca una segunda vez. Toca un frente de la vista previa para quitarlo, o usa **Ctrl+Z** y **Quitar el último**, como para las zonas. Puedes mezclar zonas y frentes antes de **Añadir**: las zonas toman el último tipo cerrado elegido y los frentes el último tipo en línea elegido.

**Afinar los contornos** (casilla de la misma banda, marcada al principio): en un mapa de mala calidad, el trazo irregular daba pilares en diente de sierra. Con la casilla marcada, cada contorno encontrado por **Rellenar con un toque** o por la detección se suaviza, y un pilar casi rectangular sale como un rectángulo de verdad, lados rectos y ángulos rectos, aunque esté girado; un pilar redondo o irregular conserva su forma, solo suavizada. El suavizado sigue la escala del mapa (unos 25 cm). Desmárcala para recuperar el contorno en bruto, al píxel; tu elección se recuerda en el dispositivo. Las estructuras ya colocadas no cambian.

**Quitar las franjas del color de los pilares** (casilla de la banda, en el paso de los colores y en la vista previa, marcada al principio): la detección borra lo que parece una franja, un trazo del color de los pilares mucho más largo que ancho (una galería coloreada como los pilares, un muro dibujado como trazo), para que los pilares que toca no queden soldados entre sí. Solo se borra una franja que une dos pilares, o que sale del marco: un pilar alargado queda entero, y el paso de una masa en forma de pesa se queda si es lo bastante grueso (al menos 0,4 veces el grosor de las masas que une); más estrecho, se quita y las dos masas quedan mordidas. **Desmárcala si tus galerías no son del color de los pilares**: la vista previa se recalcula al instante y no se quita nada. Tu elección se recuerda en el dispositivo. Rellenar con un toque y Detectar las galerías no se ven afectados.

**En el Generador**, en el paso **Capas de datos** (modo Avanzado), el botón **Detectar pilares y frentes** hace lo mismo sobre la imagen del plano **antes** de generarlo, al modificarlo o en **Actualizar el mapa**. Una ventana muestra la imagen: cuentagotas, marco o todo el plano, vista previa y controles como en el mapa; el análisis lee la imagen a resolución completa. Lo que añades va a una capa **Estructuras detectadas** del plano generado, ya alineada con la imagen aunque se recorten los márgenes blancos. Lo que ya está en una capa del plano no se añade dos veces. Con una imagen muy grande, un teléfono puede quedarse sin memoria, como al dividir en teselas; si no puede abrir la imagen completa, la app lo rechaza con un mensaje en lugar de colocar las estructuras en el sitio equivocado.

### Sumar estructuras

Un pilar de una sola pieza atravesado por un trazo del dibujo a veces sale en dos o tres trozos, separados por el grosor del trazo (detección o dibujo a mano). El botón **Sumar estructuras** del grupo **🏛️ Estructuras** (también en el **📊 Editor de datos**) los funde en uno solo:

1. Toca la **primera** estructura (contorno dorado): es la que conserva su nombre, su descripción y su identidad.
2. Toca cada **vecina** que quieras añadirle (punteado azul). Volver a tocar una estructura elegida la quita.
3. **Validar**: una sola estructura cubre los trozos y el trazo que los separaba. **Cancelar** (o Esc) sale sin cambiar nada.

Se rellena una separación de hasta **6 píxeles de la imagen** (ajustable de 1 a 20 en la banda, campo **Separación rellenada**); dos estructuras que se solapan también se aceptan. Más allá, la banda dice «No se tocan» con la separación, y no se modifica nada: una galería, mucho más ancha, nunca se rellena. Solo se suman las estructuras **de superficie** (pilares, muros, tus tipos de superficie) **del mismo tipo** y **del mismo nivel**; un frente, un arco u otro tipo se rechaza con el motivo. Un hueco en medio del resultado se pierde: solo queda el contorno exterior (un círculo en medio suele ser un texto escrito en el plano).

Si una vecina tiene un nombre o una descripción distintos de los de la primera, una ventana te dice lo que se perderá antes de escribir. Un solo **Deshacer** del historial devuelve las estructuras de origen. Una estructura de una **capa** se copia primero en la sesión: **🔄 Modificar** (≡ Filtros, fila de la capa). En un plano de solo lectura, la herramienta se rechaza.

---

## 🧹 Borrar y corregir

Los grupos **🛣️ Trazados**, **⬛ Zonas** y **🏛️ Estructuras** tienen cada uno un botón **🧹 Borrar** con las mismas opciones:

| Opción | Efecto |
|---|---|
| **↩️ Último punto** | Quita el último punto colocado — para corregir un toque fallido sin empezar de nuevo |
| **✂️ Último trazado / zona / estructura** | Elimina el objeto que estás dibujando, si no el último terminado |
| **🎯 Seleccionar … a eliminar** | Toca el objeto en el mapa (o cerca de su borde) para eliminarlo |
| **🗑️ Todos los trazados / Todas las zonas / estructuras** | Vacía toda la familia |

Las uniones 🪜 se borran como los demás trazados.

**Un objeto concreto**: su ventana tiene un botón **🗑️ Eliminar**; para un punto, es **🗑️ Eliminar este punto**. Sin ventana de confirmación: todo se deshace con ⏪ (`Ctrl+Z`).

**Todo el mapa**: cuando vuelves a abrir un mapa, la ventana «Sesión anterior restaurada» ofrece **🗑️ Borrar la sesión** (también en cualquier momento en **📊 Detalles de la sesión**) (puntos, trazados, zonas, estructuras, mediciones y trazo del seguimiento; queda una copia en 📦 Backups). Los puntos que llevan un **enlace a otro mapa** (portales) se conservan: para quitar uno, elimina el propio punto. En un **mapa compartido con tu organización**, la ventana te hace elegir (nada viene marcado de antemano): **↻ Anular lo que este dispositivo aún no ha enviado (N modificaciones)**, solo si hay modificaciones esperando el envío (sin red, por ejemplo: en línea, todo sale en unos segundos y vuelve del servidor), o, según tus derechos, **Eliminar mis añadidos para toda la organización** o **Eliminarlo todo para la organización** (número de objetos anunciado antes; estas dos no se deshacen para los demás). Un objeto de autor desconocido nunca se cuenta en «mis añadidos»: la ventana dice cuántos hay, solo «Eliminarlo todo» los cubre.

> ℹ️ Solo se borran **tus** objetos. Los del mapa o de una capa de datos son de solo lectura: abre primero su capa para modificarla desde ≡ **Filtros** y exporta después la capa corregida.

### ✋ Ajustar una forma

Un **trazado**, una **zona**, una **estructura** o una **medida 📐** ya dibujados se corrigen sin volver a dibujarlos, en el mapa, con las herramientas de dibujo apagadas (una medida 📐 también con la herramienta 📐 encendida):

- **Mover un punto**: mantén pulsado (medio segundo) un punto de la forma; aparece un círculo dorado: arrástralo, la forma lo sigue en punteado, y suelta.
- **Añadir un punto**: mantén pulsado cualquier punto de un lado, incluso lejos de su centro en una zona grande; nace un punto ahí, arrástralo enseguida.
- **Eliminar un punto**: mantén pulsado un punto sin moverlo: aparecen **＋** y **🗑️** encima (y **✂️** en un punto interior de un trazado o de una estructura en línea); toca **🗑️**. Una línea conserva al menos 2 puntos, una superficie 3: por debajo, un mensaje lo indica y solo se ofrece **＋**.
- **Insertar puntos seguidos**: la misma pulsación larga, y luego **＋**. Aparece una banda «＋ Inserción · N punto(s) · ✓ Terminar»: cada toque en el mapa añade un punto entre el último colocado y el punto siguiente de la forma, que se redibuja enseguida (en una forma cerrada, tras el último punto viene el primero; al final de una línea, esta se prolonga). Mientras tanto, ningún toque abre una ventana ni una herramienta. **✓ Terminar**, **Esc** o un toque en el punto siguiente detienen la inserción; **Ctrl+Z** (o ⏪) quita un punto cada vez, durante y después.
- **✂️ Cortar un trazado**: la misma pulsación larga en un punto de un trazado, y luego **✂️**. El trazado se convierte en dos: el primero termina en ese punto, el segundo empieza ahí (los dos comparten el punto, el itinerario sigue pasando). Conservan el tipo, el nivel y la nota. No en un extremo (cada trozo conserva al menos 2 puntos), ni en una unión entre niveles; para cortar en el centro de un lado, añade antes un punto ahí. Un solo ⏪ vuelve a unir el trazado. El mismo gesto en un frente de cantera, un muro en línea, un arco de sostenimiento o una estructura personalizada en línea: dos estructuras del mismo tipo (nunca un pilar ni un muro cerrado).

Un toque corto sigue abriendo la ventana del objeto. Un trazado soltado cerca de un punto de otro trazado se engancha a él si la **🧲 Imantación al dibujar** está activada. Cada gesto (y cada punto insertado) se deshace con ⏪ (en una medida, solo mientras la herramienta 📐 está encendida). Los objetos de una capa de datos solo se mueven con la capa en **🔄 Modificar**; un mapa compartido en solo lectura no se modifica. Con el ratón, el mismo gesto: botón pulsado medio segundo y arrastrar.

**Los círculos dorados**: cada punto de una medición 📐 (distancia y superficie) lleva un círculo dorado, para ver que se puede mover. Las demás formas solo los muestran mientras se ajustan. **En 3D**, vista ✏️ Edición: mismos gestos, mismas reglas, en el suelo bajo el dedo (ver ✏️ Dibujar en vista de edición).

---

## 🫧 La ventana de un objeto: nota, conversión, eliminación

Un toque en **un trazado, una zona o una estructura que hayas dibujado** abre su ventana:

| Elemento | Para qué sirve |
|---|---|
| **Área de texto** | Una nota libre — estado del paso, observación, recordatorio |
| **💾 Guardar la nota** | Guarda la nota y cierra la ventana |
| **🔄 Convertir** | Cambia el **tipo** del objeto y, si hace falta, su **familia** |
| **Nivel** | En un mapa multinivel: mueve el objeto a otro nivel (ver 🏗️ Modo multinivel) |
| **🗑️ Eliminar** | Quita el objeto (en rojo, en su propia línea) |

Un objeto que viene de una capa de datos abre una ventana de solo lectura.

### 📍 La ventana de un punto

Un toque en un **marcador** muestra su nombre, su tipo, su nota y estos botones:

| Botón | Para qué sirve |
|---|---|
| **📍 Estoy aquí** | Recalibra el seguimiento en este punto y **confirma tu posición**: 🚨 Salida de emergencia y 🧭 Ir allí parten luego de aquí |
| **🧭 Ir allí** | Calcula una ruta desde tu posición hasta este punto. Seguimiento detenido: **¿Desde dónde sales?** — **Mi última posición** (hace N min), **Recolocarme** en el mapa, o Cancelar. Después, el botón bajo la **✕** del aviso de guiado (o la pastilla **Evitaciones**) compara una ruta que evita lo que elijas |
| **➕ Ruta** | Añade el punto como etapa de una ruta |
| **☆ Favorito** | Añade o quita el punto de ⭐ Favoritos |
| **🔊** | Lee la nota en voz alta |
| **📋** | Coordenadas GPS para copiar, si el mapa está georreferenciado |
| **📸 Miniaturas** | Las fotos adjuntas |
| **🌀 Enlaces** | Los enlaces entre mapas que salen de este punto |

En **tus** puntos se añaden **✏️ Editar**, **📌 Reposicionar**, **🎯 Aumentar la precisión** y, en una línea roja, **🗑️ Eliminar este punto**.

### 🔄 Convertir: cambiar un objeto de tipo o de familia

Caso típico: en un levantamiento importado, un **frente de cantera** es en realidad una **galería**. El itinerario solo se calcula sobre los trazados: convertirlo en trazado lo hace entrar en el cálculo.

Solo se proponen destinos de la **misma forma**: una **línea** (trazado, frente de cantera) se convierte en otra línea, una **superficie cerrada** (zona, pilar, muro) en otra superficie. El objeto conserva su geometría, su nivel y su nota.

**Línea cerrada**: al importar un archivo SIG, un pilar o una zona llega a menudo como línea, a veces sin volver a su primer punto (un pilar cuadrado = 4 puntos, 3 lados). Cuando los dos extremos de una línea casi se juntan (distancia menor que 1,5 veces el lado más largo) y la forma es compacta (no el contorno ramificado de una red de galerías, que rellenaría las galerías), la ventana propone también zonas y pilares / muros. La forma se cierra sola: no se añade ningún punto, solo se quita un último punto que repite el primero. Una galería en U muy cerrada puede tomarse por una línea cerrada: compruébalo antes de validar, ⏪ deshace.

### 🎯 Convertir varios objetos de golpe

En la ventana de conversión, **🎯 Seleccionar varios objetos para convertir** muestra un aviso:

- **toca un objeto** para añadirlo (azul punteado), vuelve a tocarlo para quitarlo;
- **➕ Todos los «tipo» de los niveles visibles** añade todos los objetos del mismo tipo que el último añadido;
- **✅ Convertir (N)** abre la elección del tipo para todo el lote; **Cancelar** lo abandona.

El lote no mezcla líneas y superficies cerradas (el aviso lo rechaza y explica por qué), pero puede mezclar familias: frentes de cantera y caminos, todos líneas, se convierten juntos en galerías. Los objetos que ya son del tipo correcto se quedan como están, y el mensaje final los cuenta. Un solo `Ctrl+Z` deshace todo el lote.

**Solo los contornos cerrados**: esta casilla, en la ventana del lote, conserva solo las líneas cerradas de la selección («4 de 6») y propone entonces zonas y pilares. Al elegir el tipo, la app anuncia cuántos objetos van a cambiar y cuántos quedan igual; un solo `Ctrl+Z` lo deshace todo.

**Unir las líneas que se tocan**: un pilar importado llega a veces en 2 a 4 líneas cuyos extremos casi se tocan. Esta casilla, en la misma ventana, las convierte en UN solo objeto (zona o pilar) cuando juntas forman un bucle en el mismo nivel; no se añade ningún punto y una rama o una T nunca se une. La app anuncia cuántos objetos va a crear y cuántas líneas usa; un solo `Ctrl+Z` devuelve las líneas originales. Una línea de 2 segmentos (una V, una L) o una línea cuyos dos extremos tocan otras líneas (un trozo de pilar) nunca se cierra sola: solo sale con esta unión.

**Los contornos cerrados de una capa de datos**: pasa primero la capa a **🔄 Modificar** (≡ Filtros, fila de la capa); sus objetos tienen entonces una burbuja y se convierten como los tuyos, uno a uno o en lote con **Solo los contornos cerrados**.

### ✏️ Seleccionar por zona, 🗑️ eliminar en lote

El mismo aviso sirve también para **eliminar** de golpe, por ejemplo todo lo que una importación colocó mal en un sector. También se llega sin pasar por un objeto: en 🛣️ Trazados, ⬛ Zonas o 🏛️ Estructuras, **🧹 Borrar → ✏️ Borrar por zona** (o **🎯 Seleccionar** y luego **✏️ Por zona** en el aviso de abajo): el trazado de la zona empieza enseguida, y la confirmación solo lleva marcada de antemano la familia del grupo (las demás siguen propuestas, sin marcar).

- **✏️ Seleccionar por zona**: toca los vértices de la zona en el mapa (como una medida ♦️ Superficie; **↩️ Último vértice** corrige un toque fallido) y luego **✅ Usar la zona**. Tu medida ♦️ en curso no se pierde: vuelve tal cual.
- Solo se añaden los objetos **completamente** dentro de la zona (todos sus vértices, o el propio punto), y solo los de los **niveles visibles** (marcados en ≡ Filtros), como al tocar: mostrar un nivel basta para tomar sus objetos, ocultarlo los deja fuera. Un objeto a caballo sobre el borde no se toma, y nunca se corta nada.
- Los **puntos** también entran en la selección (círculo azul punteado). Vuelve a tocar un objeto para quitarlo; puedes trazar varias zonas.
- **🗑️ Eliminar (N)** abre una confirmación con una casilla por familia (📍 Puntos, 〰️ Trazados, 🟦 Zonas, 🧱 Estructuras) y su número: desmarca una familia para conservarla.
- La ventana anuncia también: las **fotos** de los puntos (no se borran, pasan a «sin punto» en 🧰 Herramientas > 📸 Mis fotos), los **objetos de una capa de datos** vistos en la zona (nunca eliminados: pasa antes la capa a **🔄 Modificar**) y los **puntos portal** (enlace a otro plano), siempre conservados.
- Nunca se toman: la ruta calculada, las uniones entre niveles ni las medidas.
- **Un solo ⏪** devuelve todo lo eliminado. En una instalación conectada, la eliminación llega al equipo como una eliminación una a una; la instalación también puede **rechazarla** antes de la confirmación (por ejemplo demasiados objetos de otros miembros sin el derecho de gestionar el mapa): un mensaje lo indica y no se elimina nada.
- **🏗️ Nivel (N)** (plano con varios niveles): la lista de niveles del plano, la misma que en la ventana de un objeto, y una casilla por familia; el botón dice cuántos objetos cambian (los que ya están en el nivel elegido no cuentan). Toda la selección cambia de nivel, puntos incluidos. Una zona en varios niveles conserva los demás: solo se sustituye su nivel de origen. Las **uniones entre niveles** no cambian (sus niveles se cambian en su ficha), ni los **objetos de una capa de datos**: la ventana cuenta unos y otros. **Un solo ⏪** lo deshace todo; en una instalación conectada, el cambio llega al equipo como uno a uno.

**✅ Convertir (N)** solo cuenta los objetos de la misma forma que el primero (líneas o superficies): una zona que también tomó puntos o superficies los deja fuera de la conversión.

---

## ⏪ Deshacer / Rehacer

Tus **50 últimas acciones** en el mapa se pueden deshacer y rehacer:

- **`Ctrl+Z`** (`Cmd+Z` en Mac) deshace; **`Ctrl+Y`** o **`Ctrl+Shift+Z`** rehace;
- o el grupo **⏪ Historial**, abajo en la barra lateral: **⏪ Deshacer** y **⏩ Rehacer** (en gris cuando no hay nada que hacer).

Un mensaje en la parte superior de la pantalla dice lo que se ha deshecho o rehecho («↩ Deshecho: Colocación del punto …»).

**Lo que se deshace**: añadir, modificar, mover y eliminar puntos; cada punto colocado en un trazado, una zona o una estructura, su cierre, su eliminación (incluido «Todos»); las conversiones.

⏪ sobre el **primer punto** de un trazado, una zona o una estructura en curso lo quita sin apagar la herramienta: no queda nada en el mapa, y el siguiente toque empieza un objeto nuevo del mismo tipo. Del mismo modo, ⏩ tras deshacer el final de un trazado, una zona o una estructura lo rehace sin apagar la herramienta.

**Lo que no se deshace**: eliminar una foto, importar una sesión, el seguimiento de posición, y la medición una vez apagada la herramienta 📐.

El historial se **olvida** al recargar la página o cambiar de mapa, y una nueva acción después de deshacer borra lo que quedaba por rehacer.

> ⌨️ En PC, **`?`** muestra todos los atajos, en secciones plegables: `E` Edición, `M` Medición, `Z` Zonas, `S` Estructuras, `T` Tracker, `P` Trazados, `L` Leyenda, `B` Brújula, `R` o `Ctrl+K` Búsqueda, `F` modo presentación, `Esc` para cerrar; en el mapa, `Mayús` + rueda lo gira, un clic largo sobre un vértice lo ajusta y `Esc` apaga la herramienta activa (trazado, zona, estructura, medición, añadir un punto) como su botón, una vez cerrados la ventana, la burbuja, el panel o el ajuste en curso. En la 🧊 Vista 3D, `?` muestra primero sus teclas (flechas, WASD o ZQSD, `V`, zoom, inclinación). En un menú de herramientas abierto, `Tab` recorre las opciones y `Intro` valida. No reaccionan mientras escribes en un campo. En el teléfono, la misma ficha (desde la Ayuda) empieza por los gestos táctiles.

---

## 📐 Medición de distancia y ♦️ de superficie

En el grupo **📐 Medición**:

- **📐 Distancia** — toca puntos; el total aparece abajo a la izquierda, con la longitud de cada segmento y los ángulos.
- **♦️ Superficie** — toca al menos 3 puntos; el área aparece en m², y en hectáreas a partir de 10 000 m².

Las dos mediciones conviven: pasar de una a otra no las borra, y tu siguiente toque va a la que está encendida. Su precisión depende de la escala del mapa (calibrada en ⚙️ Ajustes). Se conservan con tu sesión.

**❌ Borrar** ofrece **↩️ Último punto** (en la medición encendida), **🗑️ Toda la distancia 📐**, **🗑️ Toda la superficie ♦️** o **Borrar todo (📐 + ♦️)**.

Mientras la herramienta está encendida, **⏪** deshace cada gesto sobre la medición (punto colocado, punto quitado, borrado, punto movido) y **⏩** lo rehace; una vez apagada, ⏪ vuelve directamente a los puntos, trazados, zonas y estructuras.

### 📏 Distancia total de los trazados

En el grupo **📐 Medición**, **📏 Distancia total** suma la longitud de los trazados del mapa — los tuyos y los de las capas de datos, incluso ocultas — con una casilla por tipo y, para cada uno, el número de trazados y su longitud. El total se actualiza con cada casilla, y los tramos contados se resaltan en magenta. **✓ Cerrar (mantener el resaltado)** deja el resaltado en el mapa (vuelve a pulsar 📏 para reabrir, tus casillas se conservan); **❌ Borrar el resaltado** lo quita. En un plano de varios niveles, solo cuenta el **nivel mostrado** (la ventana lo nombra, y cambiar de nivel recalcula); la casilla **Todos los niveles**, guardada para el plano, cuenta y resalta todo el plano. En la 🧊 Vista 3D (Edición), el nivel mostrado es el de la 3D, resaltado en el suelo.

### ⛏️ Volumen explotado (extracción)

En el grupo **📐 Medición**, **⛏️ Volumen explotado** calcula lo que se extrajo de un sector. El volumen tiene **su propio sector**, uno por plano y por nivel, guardado en este dispositivo y recuperado al volver a abrirlo: la primera vez, la ventana propone **Dibujar el sector** (la ventana se oculta, toca los vértices siguiendo los frentes de explotación como con ♦️ Superficie y luego **Validar**) o, si tienes una medición ♦️, **Usar la medición Superficie** (una copia: cambiar la medición después no cambia el volumen). **Volver a dibujar el sector** lo sustituye. Mientras la ventana está abierta, el sector se dibuja con puntos azules en el mapa (nunca en las exportaciones). La ventana da:

- la **superficie del sector**;
- los **pilares descontados**: superficie y número. Cuentan los pilares, los muros y las estructuras personalizadas cerradas, las tuyas y las de las capas de datos (incluso ocultas), recortados en el borde del sector. Los frentes de explotación y los muros en línea no cuentan;
- la **superficie explotada** (sector menos pilares) y la **tasa de extracción** (explotada ÷ sector);
- el **volumen explotado**: superficie explotada × **altura media de galería**, que se escribe en la ventana (al principio la del nivel, si no 2 m; recalculada al instante). En un plano de un solo nivel, se guarda para el plano; en un plano con varios niveles, solo sirve para el cálculo: la altura de cada nivel se ajusta en ⚙️ Ajustes › Mapa › Niveles: profundidad y altura, y una frase lo recuerda bajo el campo;
- la superficie **colmatada** (zonas «Colmatado» dentro del vacío del sector) en m² y m³, y el **vacío actual** (explotado menos colmatado);
- si el sector los tiene, el **relleno** (suelo elevado), la **masa sin explotar** y el **suelo rebajado** (superficie y volumen), cada uno en su línea. Un suelo elevado o rebajado cuenta según su parte de la altura (¼, ½, ¾…), como si sus bordes fueran verticales (el talud se desprecia, la ventana lo recuerda). Un **relleno** se quita del vacío pero sigue en el volumen explotado (la roca sí se extrajo). Una **masa sin explotar** se quita del volumen explotado **y** del vacío. Un **suelo rebajado** se añade a ambos. Donde un suelo elevado se superpone a un Colmatado, solo cuenta el Colmatado; donde una masa sin explotar se superpone a un relleno, prevalece. Las superficies (sector, explotada, tasa) no cambian.

Bajo la tabla (a su derecha en una pantalla ancha, cada lado con su propio desplazamiento), dos bloques desplegables: la **Estimación de relleno** (coste del material elegido — hormigón, lechada o relleno inerte — con las pérdidas, sondeos y duración de la intervención, coste total; un orden de magnitud, no un presupuesto) y **Por diversión** (hormigoneras, piscinas olímpicas, masa, CO₂, duración); tus precios y ajustes se quedan en este dispositivo, **Valores por defecto** los restablece.

La ventana indica siempre sobre qué se calcula («todo el plano» o los niveles). En un plano de varios niveles, marca los niveles que cuentan (o **Todos**): cada uno cuenta con **su** sector y **su** altura, la ventana da el total y un **detalle por nivel** desplegable; un nivel marcado sin sector lo indica y propone **Dibujar** o **Usar el sector del nivel X**. Al principio es el nivel mostrado (en la 🧊 Vista 3D: el de la 3D). El plano debe estar **calibrado** (escala en ⚙️ Ajustes): sin escala no se da ninguna cifra. Estas cifras se quedan en pantalla: no se exportan.

---

## 🏗️ Modo multinivel (canteras de varias plantas)

En un mapa multinivel, cada punto, trazado, zona y estructura pertenece a un **nivel**, y el itinerario solo pasa de un nivel a otro por una **unión** — nunca porque dos galerías se crucen en la pantalla. Las galerías se apilan en el orden de los niveles (el nivel 0 encima del −1).

Numeración: **0** = nivel de referencia, **1, 2…** por encima, **−1, −2…** por debajo.

### 🎯 El nivel activo y la ventana de Niveles

Una **pastilla amarilla** bajo los botones de zoom muestra el **nivel activo**. Un toque abre la ventana **🏗️ Niveles**:

- **🎯 Nivel activo (para dibujar)** — todo lo que dibujas toma este nivel. **[ − ]** y **[ + ]** añaden un nivel por debajo o por encima. Cambiar de nivel activo **anula el trazado en curso** y solo muestra ese nivel.
- **👁️ Niveles visibles (filtro)** — marca los niveles que quieres mostrar (**Todos** / **Solo activo**). Desmarcar el **0** oculta también la imagen principal del mapa, para mirar una planta sola. La casilla **🖼️ Mostrar el plano base** sigue al nivel 0 mientras no la toques; marcada o desmarcada a mano, tu elección manda (fondo bajo otra planta, o retirado aunque el 0 esté visible) y **Mostrar todo** la vuelve a automática (elección guardada con la sesión del mapa; la misma casilla está también al principio de **Capas de imagen**, su único sitio en un mapa de un solo nivel). Una unión sigue visible si uno de sus dos niveles lo está. Cuando un nivel **se entrelaza** con un nivel mostrado (separación negativa, 📉 Niveles) sin estar mostrado él mismo, sus pilares, muros y frentes que entran en tu altura se ven **en gris**: en el nivel de arriba, los del nivel de abajo que suben hasta él; en el nivel de abajo, los del nivel de arriba que bajan hasta él. Son los que te bloquean en la vista 3D. No se pueden tocar (ni ficha ni edición: muestra su nivel para retocarlos), siguen los **Tipos de estructuras** marcados y no salen en ninguna exportación.

Si el mapa contiene elementos en otros niveles, la lista se amplía sola. Los mismos ajustes están en ≡ **Filtros**. En la exportación de imagen, **🎨 Avanzado → 🏗️ Niveles a exportar** elige los niveles con independencia de lo que se muestra.

### 🔀 Cambiar el nivel de un objeto

¿Un objeto quedó en el nivel equivocado? En la ventana de un trazado, una zona o una estructura que hayas dibujado, la lista **Nivel** (bajo 🔄 Convertir) lo mueve al instante; para un punto, es la lista **Nivel** de **✏️ Editar**, guardada con el resto de la ficha. El nivel actual del objeto siempre se propone, aunque esté fuera de la lista del mapa. Si el nivel elegido está oculto por el filtro, el objeto desaparece del mapa y un mensaje lo indica: la vista se queda en tu nivel. **⏪** lo deshace.

Una zona que toca varios niveles (un derrumbe entre el −1 y el −2): trázala en el nivel activo y luego, en su ventana, marca los demás niveles en **También en los niveles** y toca **🏗️ Aplicar los niveles**. Es la misma zona, con el mismo contorno, mostrada en cada uno de sus niveles: modificarla o eliminarla actúa en todas partes, y una zona ⛔ bloquea el itinerario en cada uno de ellos. Desmarca todo para devolverla a su único nivel. **⏪** lo deshace.

Una sala cuyo suelo sube de un nivel al otro (una cámara en pendiente): **⬛ Suelo y relieve → 🪜 Zona de unión**, elige **del nivel … al nivel …** (la misma ventana que para una unión) y dibuja la sala: queda puesta en esos dos niveles, sin marcar nada. Luego traza una unión que la cruce, de un nivel al otro: da el sentido de la pendiente y el itinerario pasa por ella. Mientras ninguna la cruce, la ventana de la zona lo indica y propone **🪜 Trazar la unión**: el trazado de unión empieza con los niveles de la zona, solo queda colocar sus puntos. En la ventana, **Del nivel** / **Al nivel** y **🪜 Cambiar los niveles** los modifican (**⏪** deshace). En la vista 3D, el suelo y el techo de la sala siguen la pendiente, y también sus pilares y los muros a lo largo de la unión; sin unión, el suelo queda plano. La zona de unión tiene el color, el nombre y la línea de leyenda del trazado de unión: cambiar uno cambia el otro, el filtro **Unión** de los trazados también la oculta, y sale en las mismas exportaciones. Una zona marcada «Zona de unión» en una versión anterior se convierte en zona de unión al abrir el mapa, sin perder nada.

Una unión tiene su propia ficha, con sus dos niveles (ver más abajo). No hay lista en un objeto de capa (🔄 Modificar la capa antes) ni durante un trazado en curso.

### 🪜 Trazar una unión entre niveles

Una unión enlaza dos niveles en el lugar real del paso (escalera, pendiente, pozo, escala):

1. **🛣️ Trazados → 🪜 Unión entre niveles**
2. Elige el **Nivel de salida** (tu nivel activo, por defecto) y el **Nivel de llegada** (el itinerario la recorre en los dos sentidos, pero el primer punto que pones está en el nivel de salida) y luego **OK — Trazar la unión**
3. Toca tantos puntos como quieras y vuelve a pulsar **🪜** para validar

Aparece en magenta punteado, con un círculo en cada extremo. **Sin unión, ningún itinerario cambia de nivel.** Dos escaleras entre los mismos niveles = dos uniones: el itinerario toma la más corta. Se borra como un trazado (🧹 Borrar y corregir).

**Su ficha**: toca una unión que hayas trazado (fuera de un trazado en curso) para abrir **🪜 Unión N0 ↔ N+1**: su **nota** (💾 Guardar la nota), las listas **Salida (1.er punto)** y **Llegada (último punto)** con **🪜 Cambiar los niveles** (dos niveles distintos obligatorios; el itinerario lo sigue al instante) y **🗑️ Eliminar**. **⏪** deshace cada gesto. Sin 🔄 Convertir: una unión sigue siendo una unión.

### ↕️ Escalera o pozo entre niveles (punto)

Un paso vertical **en un lugar preciso** (escalera, pozo con peldaños, pozo sin peldaños) se coloca como un punto, con
uno de los tres tipos **Escalera entre niveles**, **Pozo con peldaños entre niveles**, **Pozo sin peldaños entre
niveles** (grupo «↕️ Pasos entre niveles» de la leyenda). La unión trazada sigue sirviendo para las pendientes suaves.

1. Coloca (o modifica) el punto y elige su tipo: aparece el bloque **↕️ Niveles servidos**
2. Marca los niveles que une el paso (el nivel del punto siempre está marcado)
3. Para cada nivel, la app propone las galerías a menos de **5 m** (50 px en un mapa sin escala, y lo indica):
   **marca aquella a la que sale el paso**. No se valida nada por ti; se avisa de un nivel sin galería cercana
4. Guarda

El punto se muestra en cada uno de sus niveles. Su ficha indica sus niveles y conexiones, y las dibuja en magenta
punteado mientras está abierta. **El itinerario solo usa las conexiones validadas.** Cuenta el paso como **10 m por
nivel para una escalera, 20 m para peldaños**; si la profundidad de los niveles está introducida, usa la diferencia
real. El guiado dice «bajar al nivel −1 **por la escala**». Un **pozo sin peldaños** solo se usa si marcas **🧗 Equipo
equipado (cuerda)** en las Evitaciones de la ventana de itinerario.

🔒 Estos pasos **nunca** se proponen como salida de emergencia ni cuentan como accesos de superficie en el modo
Rescate. Un pozo con peldaños o una escalera de servicio **que sale a la superficie** conserva su tipo y también puede
marcar varios niveles: sigue siendo una salida.

### 📉 Profundidad y altura de los niveles

En un plano de **un solo nivel**, este bloque se llama **⛏️ Profundidad y altura de las galerías** (botón «Ajustar la profundidad y la altura»), con dos campos: el **suelo** de las galerías bajo la superficie, negativo (-20 para 20 m), y su **altura**. El suelo es opcional: déjalo vacío si no lo conoces. Solo lo usa la herramienta Subsuelo (corte del terreno, sondeos); el itinerario, la vista 3D y las exportaciones no cambian.

Cada columna se explica debajo de la tabla. Cada nivel tiene sus cifras, en metros, que se ajustan en **⚙️ Ajustes › Mapa › 📉 Niveles: profundidad y altura** (o abajo en la ventana de la pastilla **Niv X**):

- **Suelo**: su profundidad bajo la superficie, en metros (negativo hacia abajo). Vacío = sin indicar; **Sin** = un nivel que no es una planta (un levantamiento antiguo colocado encima, por ejemplo).
- **Altura**: la altura de sus galerías (si no, 2 m). La vista 3D y ⛏️ Volumen explotado la usan.
- **Separación**: el espesor entre el techo del nivel y el suelo del nivel de arriba. **Negativa** cuando los dos niveles se entrelazan: −1,5 = el techo sube 1,5 m por encima del suelo del nivel de arriba. Cambiar la separación desplaza este nivel **y los de debajo**.
- **Roca del suelo**: el espesor de roca bajo el suelo del nivel (si no, 2 m). Solo sirve donde los suelos no lo dan, es decir cuando el suelo de este nivel o del de abajo no está indicado: la vista 3D lo usa para colocar el nivel de abajo, y un suelo rebajado que desemboca atraviesa ese espesor. Cuando los dos suelos están indicados, el campo muestra la separación del nivel de abajo y no se escribe. Salvo cuando esa separación es **negativa** (niveles entrelazados): el campo vuelve a poder escribirse y ajusta el espesor de la **losa** bajo el suelo del nivel, donde pasa por encima del nivel de abajo en la vista 3D; vacío = 0,5 m.
- **Inundado** (columna «Agua»): todo el nivel está bajo el agua, retenida por sus frentes. El itinerario no entra, y ningún pozo ni escalera lo atraviesa para ir más abajo o más arriba; una salida o una llegada colocadas en ese nivel se rechazan con un mensaje que lo dice. En el mapa, la pastilla del nivel lleva una pequeña ola cuando estás en ese nivel, su botón en la ventana de niveles también, y un mensaje lo recuerda al llegar; el mapa no se tiñe. 📊 Comprobar el plano dice cuántas galerías, POI y pasos entre niveles descarta. En la vista 3D, el agua sube hasta el techo en todo el nivel (bajo la losa de un nivel entrelazado de encima, hasta ella): vista bajo el agua en todas partes, azulada, la lámpara alcanza menos lejos; el techo se queda a su altura, y las zonas de agua dibujadas en ese nivel ya no cambian nada. Desde arriba, por un pozo o el hueco de un suelo rebajado, se ve el agua al fondo; al subir una escalera, la cabeza sale del agua al pasar el techo.

Si dos niveles seguidos tienen cifras que no encajan (el suelo del nivel de arriba más bajo que el de abajo, dos niveles que se solapan al menos la altura de uno de ellos, o una **separación negativa**: el suelo de un nivel pasa por debajo del techo del de abajo), aparece un aviso ⚠️ debajo de la tabla y la fila queda marcada. Nada se bloquea: una separación negativa puede ser voluntaria. La vista 3D no separa esos niveles, los entrelaza (donde uno de los dos tiene una galería, está abierto), a la misma altitud en el peor caso, nunca invertidos. Una separación negativa olvidada mezcla los niveles en 3D: comprueba la cifra.

El creador del mapa los propone en el Generador; lo que corriges aquí se queda en tu dispositivo y prevalece. **↺ Valores del mapa** vuelve a los del mapa. Indicar los suelos alarga las rutas que pasan por un pozo: su longitud deja de medirse en plano.

### 🛠️ Del lado del creador del mapa

El modo multinivel, el nivel de cada capa de imagen y el de los elementos de las capas de datos los ajusta el creador del mapa en el Generador (ver 🔭 Para ir más lejos › 🏗️ Crear o modificar un mapa). En un mapa que no lo ha activado, nada de esto aparece; si se activa más tarde, los elementos existentes quedan en el nivel 0.

---

## 📔 Mis salidas y mis datos

### 💾 Guardado automático

Tus anotaciones (puntos, trazados, zonas, estructuras, mediciones) se guardan solas en el navegador, en cada cambio, **por separado para cada mapa**: volver a un mapa que dejaste recupera lo que habías dejado en él.

Al reabrirlo (**▶️ Reanudar** en la pantalla de inicio), una ventana resume lo que se ha restaurado («3 puntos · 1 trazado · 2 zonas») y propone **🗑️ Borrar la sesión** (empezar de cero en este mapa) o **✓ Continuar**. Esc o un clic fuera = Continuar.

- El camino del tracker no se restaura: vuelve a lanzar el seguimiento y recolócate.
- Para guardar una sesión aparte, o pasarla a otro dispositivo: **⬆️ Exportar → 💾 Exportación completa** (ver «⬆️ Guardar y compartir»).

### 📔 Mi cuaderno — el historial de tus salidas

El guardado automático conserva **el estado** de un mapa; el **cuaderno** conserva **la historia**: cada paso por un mapa se convierte en una **salida**, con su fecha, su duración, la distancia recorrida, lo que añadiste, el trazado de tu desplazamiento (minimapa), las fotos tomadas durante la salida y una nota libre que puedes escribir cuando quieras. Borrar una sesión no afecta a las salidas ya archivadas.

**Cómo acceder:** icono **📔 Mi cuaderno** en la tarjeta «🧰 Herramientas» de la pantalla de inicio, sin cargar ningún mapa. Desde un mapa: **📊 Detalles de la sesión** → sección **📔 Salida en curso**, con los botones **📔 Iniciar una salida**, **🏁 Cerrar mi salida** y **Afinar el trazado**.

**🚶 ¿Salida de campo o 🖥️ trabajo sobre el mapa?** La app las distingue sola:
- te has **desplazado** (tracker, o un solo **📍 Estoy aquí**) → **salida de campo**;
- solo has **anotado sin moverte** → **trabajo sobre el mapa**, archivado aparte al final del cuaderno.

Los totales del cuaderno (salidas, tiempo, distancia) solo cuentan el campo. ¿La app se ha equivocado? Abre la ficha → **Clasificar como salida de campo** (o **Clasificar como trabajo sobre el mapa**); los mismos botones 🚶 / 🖥️ están en 📊 Detalles de la sesión. Tu corrección nunca se recalcula.

**¿Cuándo se archiva una salida?**
- **Automáticamente**, cuando sales del mapa: primero queda **en pausa 2 horas** (ver «Reanudación» más abajo) y luego se archiva si has recorrido **al menos 50 m**, **o** has trabajado **10 minutos** con al menos un añadido. Por debajo, no se guarda nada: abrir un mapa 20 segundos no ensucia el cuaderno.
- **A mano**, con **🏁 Cerrar mi salida**: se archiva sin condiciones y empieza otra. Práctico para dividir una jornada en etapas.

El interruptor **📔 Llevar un cuaderno de mis salidas** está en **⚙️ Configuración** (inicio), activado por defecto. Desmarcado, ya no se abre nada solo; siempre puedes empezar una salida con **📔 Iniciar una salida**.

#### 🏁 La distancia cuando el podómetro no vio nada

Con el teléfono en el bolsillo, el podómetro cuenta poco. Cada **📍 Estoy aquí** deja un **hito con fecha y hora**, y la app une esos hitos **siguiendo las galerías** (no en línea recta): de A a C y luego de C a B, cuenta A→C y después C→B.

- Durante la salida, la cifra es **prudente** (en línea recta), para que «Estoy aquí» siga siendo instantáneo. El cálculo por las galerías se hace cuando la salida se archiva: en ese momento la distancia **aumenta**. En un mapa muy grande, la app puede quedarse con la línea recta antes que bloquearse.
- **Afinar el trazado** hace ese cálculo cuando quieras y vuelve a dibujar el recorrido en la ficha. En un mapa muy voluminoso, la app avisa de que se bloqueará unos segundos y te deja decidir.
- Al cerrar, la app te pregunta **por dónde saliste**: un clic en el mapa y el último tramo (tras tu último hito) entra en el total. **Omitir** si cierras desde casa.
- Si el podómetro midió entre dos hitos, cuenta él, nunca los dos. Un clic en el mapa para corregir tu posición, o el paso por un enlace hacia otro mapa, no cuentan como trayecto.

La ficha dice de dónde sale la cifra:

| Lo que pone | Lo que significa |
|---|---|
| *de ellos 900 m calculados por las galerías entre 6 hitos* | Recorrido reconstruido sobre tus trazados: fiable |
| *de ellos 900 m en línea recta entre 6 hitos (sin afinar)* | Línea recta: **subestimado**, a veces mucho |

> ⚠️ Es una **reconstrucción**, no un levantamiento: la app supone el camino más corto entre dos hitos. Rodeos, callejones sin salida y medias vueltas quedan subestimados. El recorrido redibujado solo aparece en la ficha: tus exportaciones y el mapa de calor conservan el trazado realmente registrado. Sin ningún «Estoy aquí», solo queda el podómetro.

#### ⏱️ La duración de una salida

Una salida **de campo** se cuenta **del inicio al final**: teléfono en el bolsillo o app en reposo, el tiempo cuenta. Justo debajo, la ficha da el **tiempo con la app abierta**: *3 h de salida para 12 min de app* es un podómetro que no ha visto casi nada. Una sesión de **trabajo sobre el mapa** conserva, en cambio, el tiempo de uso.

¿Olvidaste **🏁 Cerrar mi salida** al salir? La app tomó el último momento en que estaba activa, a menudo cuando el teléfono la puso en reposo. Abre la ficha → **✏️ Corregir el final** e introduce la hora real: la duración se recalcula. El tiempo con la app abierta no cambia, y un final anterior al inicio se rechaza.

#### 🔁 Salida interrumpida: reanudación y fusión

- **El teléfono cerró la app** (una llamada, otra aplicación): si vuelves al mismo mapa en menos de **45 minutos**, la salida **continúa** en lugar de abrir otra. Un mensaje te lo indica.
- **Abres otro mapa por el camino**: tu salida queda **en pausa**. Vuelve a su mapa en menos de **2 horas** y se reanuda, con contadores y trazado; el tiempo pasado en otro sitio cuenta en su duración. El seguimiento, en cambio, se detiene al cambiar de mapa: al reanudar, la app propone **▶️ Reanudar el seguimiento**.
- Una salida que **cerraste tú** nunca se reanuda.

Para unir salidas ya partidas: **📔 Mi cuaderno → 🔗 Fusionar salidas**, márcalas (al menos 2) → **Fusionar**. Duraciones, distancias, pasos y añadidos se suman; la duración va del inicio de la primera al final de la última; las notas se apilan; fotos y trazados se reúnen; si un solo fragmento era de campo, el conjunto lo es.

> ⚠️ **Irreversible**: las salidas de origen desaparecen. La app pide confirmación.

#### 📖 La pestaña Relatos

La segunda pestaña del cuaderno, **📖 Relatos**, reúne las notas y los PDF del **Modo Historia** de **todos tus mapas, sin cargar ninguno**: la nota se muestra con formato y se **edita ahí mismo** (es la misma nota que en el mapa), los PDF se abren (mismo visor que el Modo Historia), se eliminan (🗑️) o se añaden (**➕ Añadir un PDF**). Un PDF incluido en el ZIP de un mapa aparece aquí en cuanto has abierto ese mapa una vez.

**Conviene saber:** todo se queda en tu dispositivo; cada salida se elimina desde su ficha; por encima de **500 salidas**, las más antiguas se borran; el cuaderno viaja con la exportación del perfil.

### 📊 Estadísticas de sesión

En la parte superior de **📊 Detalles de la sesión** (cabecera de la pantalla, o la etiqueta 📊 en móvil):

| Estadística | Contenido |
|---|---|
| **Total** | Puntos + trazados + zonas + estructuras, con el detalle por tipo |
| **Distancia** | Longitud acumulada de los trazados (en km a partir de 1000 m) |
| **Superficie** | Área acumulada de las zonas (en ha a partir de 10 000 m²) |
| **Fotos** | Fotos adjuntas a los puntos |
| **Duración** | Tiempo transcurrido desde que se abrió el mapa |

En un mapa multinivel se añade un reparto por nivel. **Copiar** pone un resumen de texto en el portapapeles (para un mensaje a tu compañero); **Exportar en TXT** lo descarga.

### 👤 Perfil

El **panel de perfil**, arriba en la pantalla de inicio, muestra tu **avatar** (tu foto, o tu inicial sobre un color que no cambia mientras no cambie tu apodo), tu **apodo** (editable) y de una a tres estadísticas. Un toque abre la ventana **👤 Perfil**: apodo, foto, **🖼️ Fondo de pantalla del inicio**, tu **rango** y tus **🏆 Logros**.

#### 📊 Tus estadísticas

- **Contadores**: mapas, sesiones, favoritos, copias de sesión (10 como máximo por mapa, las más antiguas se van), fotos, y espacio que ocupan tus datos de MyKTAMap.
- **📊 Mis mapas**: una tabla, mapa por mapa, de puntos, trazados y distancia (en m o km si el mapa está calibrado), con un total. Se rellena un mapa tras otro para no saturar la memoria. Un mapa marcado con ⚠️ aún no se ha abierto: solo se cuentan sus anotaciones; ábrelo una vez para completar su fila.
- **📊 Reparto por categoría**: gráficos circulares de todos los mapas (puntos por icono, trazados, zonas, estructuras por tipo). Muestran los nombres de origen de los tipos: un cambio de nombre hecho en la leyenda de un mapa sigue visible en las estadísticas de ese mapa. Misma regla que arriba: un mapa nunca abierto solo cuenta sus anotaciones.
- **🏷️ Filtro por etiqueta**, encima de los gráficos: un clic conserva los mapas que llevan la etiqueta, un segundo los excluye, un tercero vuelve a cero; todos los gráficos siguen, y la exclusión gana. El gráfico «Mapas por etiqueta» muestra lo que te queda por etiquetar. El filtro vuelve a cero cada vez que abres la ventana.
- ¿Un tipo personalizado aparece con un identificador (`cust-…`)? Abre su mapa una vez, o toca **🔎 Recuperar los nombres**: la app lee tus mapas sin abrirlos uno a uno, con tu permiso; los nombres encontrados se conservan.
- **🎨 Estadísticas del panel de inicio**: elige de 1 a 3 entre ⏱️ Tiempo total, 💾 Almacenamiento y 🗺️ Mapas visitados, entre otras (por defecto: tiempo y almacenamiento). El panel se actualiza al instante.

#### 📤 Exportar e importar tu perfil

En la ventana Perfil, **📤 Exportar mi perfil** genera un archivo que lleva todo a otro dispositivo: lista de mapas y carpetas, preferencias, favoritos, sesiones, copias, cuaderno, identidad. Marcas las secciones; se muestra el tamaño estimado. El código de acceso y el PIN nunca se exportan.

- **PDF del Modo Historia**: desmarcados por defecto, porque un mapa puede llevar hasta 100 MB. Marcados, se colocan de nuevo en su sitio al importar, sin duplicados si vuelves a importar.
- **Archivos de mapas**: marca los mapas memorizados que quieras llevarte (nada viene marcado); la exportación se convierte en un `.zip` «perfil completo» y la importación vincula cada archivo a su mapa. Por encima de unos 50 MB en iPhone/iPad (500 MB en otros), la app pide confirmación. Si el navegador borró un archivo, la exportación te dice cuáles faltan. Los mapas en «volver a seleccionar» no aparecen: su ZIP está en tu disco, no en la app.
- **Mapas de una organización (☁️)**: ni ellos ni sus sesiones, fotos, favoritos o copias van en el archivo, y un perfil importado no restaura ninguno (el resumen de importación dice cuántos se ignoraron): se recuperan al conectarse a la organización.

**📥 Importar un perfil** te deja elegir las secciones y el modo: **🔄 Merge** añade sin sobrescribir (recomendado), **♻️ Replace** vacía antes las secciones marcadas. En Merge, un mapa que ya tiene su archivo en el dispositivo conserva el suyo. Solo se recuperan las preferencias que produce una exportación: un archivo modificado a mano no puede fijar ningún otro ajuste. Al final se propone recargar la app. En una instalación que solo ofrece los mapas de su servidor, la importación de perfil se rechaza (podría ocultar esos mapas); la exportación sigue siendo posible.

---

## ⬆️ Guardar y compartir

Todas las exportaciones parten del grupo **⬆️ Exportar** de la barra lateral: abre un lanzador de mosaicos en cuatro partes — **🖼️ Imagen**, **💾 Sesión**, **🗺️ Mapa** (🔄 Actualizar el mapa, más arriba), **🌍 Exportación externa**. Antes de compartir una imagen, un PDF o un KMZ, comprueba que no revela nada sensible (accesos, lugar privado).

En iPhone y iPad, cada archivo exportado abre la hoja de compartir (**Guardar en Archivos**, Mail, Mensajes…); en otros dispositivos se descarga. Cuando la exportación ha tardado un poco (archivo comprimido, PDF, imagen del mapa), aparece primero una pequeña ventana **Archivo listo**: toca **Guardar** para abrir la hoja de compartir.

### 📤 Exportar tu sesión

**⬆️ Exportar → 💾 Sesión** ofrece dos mosaicos:

- **💾 Exportación completa** — toda la sesión en un archivo, para volver a importarla más tarde: puntos, trazados, zonas, estructuras, mediciones y seguimiento del tracker (posición, camino, cronología: el replay funciona tras reimportar). `.json`, o `.zip` si marcas las fotos. La opción **🛡️ Anonimizar para compartir públicamente** sustituye los nombres por códigos y quita el seguimiento.
- **🎨 Exportación avanzada** — tú eliges: puntos (por icono, incluido «sin etiqueta»), trazados, zonas y estructuras (por tipo), mediciones, tracker (un contador muestra lo que contiene). Salida en **📄 Un solo archivo de sesión** reimportable, o en **📦 ZIP multiarchivo** (uno por categoría).
- **🔎 Conservar solo** (en cabecera de ambos) — limita los puntos, trazados, zonas y estructuras a un **periodo** (fecha de su última modificación) y, en una instalación conectada, a su autor (**Creado por**); un contador indica cuántos salen. En el mapa ☁️ de otra cuenta, la exportación sigue siendo posible pero limitada a **tus** añadidos: «Creado por» queda fijado en ti. Seguimiento, mediciones y notas se exportan tal cual.

### 🖼️ Exportar como imagen

**⬆️ Exportar → 🖼️ Imagen (PNG / JPEG)**, dos modos:

- **⚡ Exportación rápida** — todo lo visible (mapa, capas, anotaciones, tracker), en PNG a la resolución original. Un clic en **Descargar**.
- **🎨 Exportación avanzada** — marcas las capas de imagen, las capas de datos y tus anotaciones (incluida **Puntos precisos**, marcada al principio: la línea dorada de puntos y el cuadrado del mapa, incluso de lejos), y ajustas:
  - una **leyenda** colocada sobre el mapa: posición (una de las 4 esquinas, o 🎯 donde quieras), estilo (Opaco / Semitransparente / Filigrana), tamaño (Compacto / Estándar / Grande), contenido (iconos, trazados, zonas, etiqueta del tracker, nombre, versión, autor y fecha del mapa); sus textos se pueden personalizar;
  - el **formato**: PNG, o JPEG (más ligero);
  - la **resolución**: Original, ½ o ¼. La app preselecciona la mayor que sigue siendo razonable e indica el tamaño y la memoria necesarios; en iPhone/iPad, las resoluciones imposibles aparecen en gris y, cuando incluso ¼ es demasiado grande para el iPhone, se marca por defecto la opción **📱 Máx. iPhone** (la imagen más grande posible); el tamaño indicado es el de la imagen producida.
  - Una vista previa se actualiza en directo.

### 🖨️ Exportar a PDF imprimible

**⬆️ Exportar → 🖨️ PDF imprimible**: un PDF para imprimir y llevar al terreno, enviar a alguien que no tiene la app, o archivar.

- **Formato**: de A0 a A4, vertical u horizontal (A4 horizontal por defecto).
- **Contenido**: tus anotaciones (incluidos los **puntos precisos**, dibujados como en el mapa), la imagen del mapa y sus capas, las capas de datos, una cabecera (título e información del mapa).
- **Calidad**: Estándar ×1 (A3/A4), Alta definición ×2 (A0/A1, archivo más pesado), Borrador ×0,5. A0/A1 en ×2 puede tardar de 30 a 60 segundos en móvil. Si la imagen supera lo que el dispositivo puede producir, la resolución se reduce y la app te dice cuál obtienes.
- **🗺️ Leyenda** colocada en una esquina (abajo a la izquierda por defecto), en tres tamaños y cuatro estilos: **Pro (fondo blanco)** para imprimir (por defecto), Oscuro opaco, Oscuro semitransparente, Filigrana discreta. Su tamaño sigue al papel, no al mapa: texto de unos 6 pt en A4 (Compacto), algo mayor de A3 a A0, y la leyenda se ordena en 1 a 4 columnas para caber en su esquina (como máximo el 30 % del ancho y el 40 % del alto del mapa en Compacto); en un mapa muy cargado impreso pequeño en la página, mantiene un texto de al menos 5 pt y puede entonces superar esos límites. Sus iconos son los del mapa exportado; trazados, zonas y estructuras muestran todos sus tipos.

El PDF lleva la mención «Généré par MyKTAMap · CC BY-NC-SA 4.0 · myktamap.fr» y se llama `<mapa>_<fecha>.pdf`.

### 🛰️ Exportar a GeoTIFF georreferenciado (SIG)

**⬆️ Exportar → 🖼️ Imagen → 🛰️ GeoTIFF georreferenciado (SIG)**: el mapa como imagen georreferenciada. Abierto en **QGIS** (o cualquier SIG), se coloca solo en su sitio, sin volver a escribir nada.

- **Contenido**: **Solo el escaneo** (el fondo limpio, para dibujar encima en un SIG) o **Escaneo + dibujos** (como la exportación de imagen: capas visibles, puntos, trazados, zonas, estructuras).
- **Proyección**: **Lambert 93** (la referencia SIG en Francia, por defecto: imagen más nítida en un proyecto Lambert 93) o **WGS84** (latitud / longitud).
- **Resolución**: Original, ½ o ¼; la ventana indica el tamaño de la imagen producida. En el teléfono se limita a 64 Mpx (para la resolución completa de un mapa grande, exporta desde un ordenador); las opciones imposibles aparecen en gris y, si hace falta, aparece una opción **Máx.**.
- **El mapa debe estar calibrado** (georreferenciación GPS, ver «⚙️ Ajustes» o la exportación KMZ): si no, el botón **Descargar** queda en gris y la ventana explica qué hacer.

El archivo se llama `MyKTAMap_<mapa>_<fecha>_L93.tif` (o `_WGS84.tif`). Un mapa grande tarda: el botón muestra el progreso.

El archivo contiene sus pirámides (vistas reducidas): el mapa sigue siendo legible al alejar el zoom en el SIG. Para un renderizado suave, en QGIS: Propiedades de la capa › Simbología › Remuestreo «Bilineal» (o «Cúbico»).

### 🌍 Exportar a otra app (KMZ, GPX, GeoJSON)

**⬆️ Exportar → 🌍 Exportación externa** (mosaico **KMZ**, **GPX** o **GeoJSON**) genera:
- un **KMZ**: tu mapa y tus anotaciones situados sobre el globo, para **Google Earth**, **OsmAnd**, **Locus** o **Avenza**;
- un **GPX**: puntos y trazados, para TopoDroid, OsmAnd, Strava… y reimportable en MyKTAMap con sus niveles;
- un **GeoJSON**: tus objetos para **QGIS** o cualquier SIG, con su tipo, etiqueta, nombre, nivel, nota y color.

**El mapa debe estar georreferenciado**: dos puntos cuyas coordenadas GPS conoces. Los campos vienen rellenados con la georreferenciación del mapa (ver «⚙️ Ajustes») y se guardan para este mapa. Mientras escribes, una **🌐 Vista previa esquinas** da la posición de las 4 esquinas, la escala, la rotación, y un enlace **🔗 Ver el centro en Google Maps** para comprobarlo.

Contenido del KMZ:
- **🖼️ Imagen del mapa**, con una **opacidad** ajustable (60 % por defecto) para ver el fondo de satélite a través. Una imagen muy grande se reduce automáticamente; si no es posible, la app te pregunta antes de exportar. Para un mapa **teselado**, **Imágenes grandes (Google Earth móvil)** (marcada por defecto) guarda el mapa en unas pocas imágenes grandes — lo que Google Earth sabe mostrar en un teléfono — con una **nitidez** a elegir: 1 imagen, 4 (por defecto) o 16 (más nítido, más pesado). Sin marcar, la exportación conserva las teselas, nítidas al hacer zoom, para Google Earth en ordenador.
- **📍 Puntos** (por icono), **🛣️ Trazados**, **⬛ Zonas** y **🏛️ Estructuras** (por tipo), **🪜 Uniones entre niveles**, **🗺️ Ruta activa**, y en un mapa multinivel, los **🏗️ niveles** a incluir (todos por defecto, una carpeta por nivel).

Así puedes exportar solo los pozos, o solo las zonas inaccesibles. **Descargar** genera `MyKTAMap_<mapa>_<fecha>.kmz`.

> 💡 La proyección es fiel en un mapa regular; un mapa estirado o ensamblado puede desviarse en los extremos. Un **punto C**, en la georreferenciación del mapa, corrige este tipo de deformación.

El **GeoJSON** retoma las mismas casillas que el KMZ (puntos por icono, trazados, zonas y estructuras por tipo, uniones, itinerario, niveles), sin la imagen. Elige la **proyección**: **WGS84** (por defecto; la norma GeoJSON, para un sitio web o una herramienta estricta) o **Lambert 93** (el archivo termina en `_L93.geojson` y QGIS lo coloca solo).

---

## ⬇️ Cargar / Importar

### 📥 Importar un archivo (sesión o GPX)

**⬇️ Cargar / Importar** abre directamente el selector de archivos; la app reconoce su tipo.

- **Sesión de MyKTAMap** (`.json`, o `.zip` con fotos): **sustituye** tu sesión en curso (puntos, trazados, zonas, medición); sus fotos, en cambio, **se añaden** a las tuyas, sin borrar ninguna. Una vista previa muestra lo que contiene; justo antes se toma una copia de tu sesión actual. **Importar** para validar, **Cancelar** para no cambiar nada.
- **Archivo GPX** (TopoDroid, OsmAnd, Avenza, Strava, Garmin…): sus puntos y trazados **se añaden** a tu sesión. El mapa debe estar georreferenciado. Una vista previa precede a la adición, y **Ctrl+Z** la deshace.

Para cambiar de mapa, toca la **rosa de los vientos 🧭** (vuelta al inicio) o el **título del mapa** en la barra superior; tu sesión se guarda antes del cambio. Volver al inicio **cierra el mapa** para devolver su memoria al dispositivo (el seguimiento se detiene): **▶️ Reanudar** lo vuelve a abrir donde lo dejaste.

---

## ⚙️ Mis mapas y ajustes

### 📚 Tu lista de mapas

La pantalla de inicio guarda todos los mapas que has cargado, desde un servidor o desde tu dispositivo. Un toque en la fila carga el mapa.

| Símbolo | Significado |
|---|---|
| 🌐 | Mapa ofrecido por el servidor |
| 💾 | Mapa ZIP cargado desde tu dispositivo |
| ✅ | Mapa **memorizado en la app**: recarga inmediata, incluso sin conexión |
| 📁 | Mapa no memorizado: hay que volver a seleccionar su ZIP en cada carga — el **💾** de su fila lo memoriza después |
| 🔐 | Entrada antigua de «acceso permanente»: en la próxima selección pasa a ✅ |

La memorización se ajusta en **⚙️ Configuración** («💾 Memorizar el mapa en la app en la primera carga», activado por defecto).

**En cada fila:**
- **💾** (mapa 📁 no memorizado): vuelve a pedir su ZIP, comprueba que es el mismo mapa y lo memoriza, sin abrirlo.
- **⭐** fija el mapa al principio de la lista (otro clic para soltarlo).
- **ℹ️** abre la ficha del mapa: su información (versión, autor, tamaño, modo, fechas…), un **✏️ nombre visible** local (40 caracteres, vacío = nombre original), sus **🏷️ Etiquetas del mapa** (separadas por comas, 12 como máximo), el **Teselado de este mapa** para imágenes muy grandes no divididas, la **💾 Disponibilidad sin conexión** de un mapa de servidor, **Descargar el ZIP** (recuperar el archivo guardado en la app), y **🗑️ Quitar de la lista**. Quitar un mapa no toca el ZIP de tu disco, pero borra su archivo memorizado, su sesión, su georreferenciación, sus fotos y sus copias; sus PDF de historia se quedan en 📔 Mi cuaderno → 📖 Relatos, salvo que marques su eliminación.

**Encima de la lista:**
- **🔎 Filtrar por nombre…** filtra mientras escribes.
- **🌐 Mostrar los mapas del sitio** oculta o vuelve a mostrar los mapas colocados en el sitio (no se borra nada, la elección se conserva).
- En cuanto un mapa lleva una etiqueta, aparecen **etiquetas-filtro**: toca una o varias para ver solo esos mapas.

> 🌐 Los mapas de un servidor pueden llegar ya etiquetados. En cuanto modificas las etiquetas de un mapa, cuentan las tuyas, aunque estén vacías. Para recuperar las del servidor, quita el mapa de la lista: se volverá a descubrir con ellas.

#### 📁 Ordenar tus mapas en carpetas

A la derecha de «📚 Mis mapas», el selector **Todo | Carpetas**. En modo **Carpetas**, crea tus carpetas (➕), cada una con un color que aparece como punto delante del nombre del mapa. Un mapa está en una sola carpeta; los demás van a «Sin clasificar».

- **Ordenar**: **☑ Seleccionar** uno o varios mapas y luego «Mover a…», o **arrastrar** la fila sobre una carpeta (con el ratón, o con el dedo tras una pulsación larga).
- **⋮** en una carpeta: renombrar, color, orden, eliminar (sus mapas vuelven a Sin clasificar, nunca se elimina ningún mapa).
- **📥 Guardar todo sin conexión** (en ⋮, también en «Sin clasificar» para los mapas que muestra): pone al día toda la carpeta en el dispositivo antes de bajar. Los mapas que faltan se descargan, los que tienen una versión más reciente se actualizan y los que ya están al día se saltan (un mapa importado y guardado ya está ahí). Un mapa cada vez, con «3 / 7» y el mapa en curso; **⏹️ Detener** en cualquier momento. La app pide confirmación solo por encima de 200 MB estimados o con datos móviles (cuando el navegador puede saberlo). Si la app pasa a segundo plano o pierde la red, el mapa en curso se reanuda al volver, sin volver a descargar lo que ya está guardado. Al final, el resumen da los mapas descargados, actualizados, ya al día y los que fallaron, con el motivo.
- **🏷️ Regla por etiqueta** (en ⋮): la carpeta acoge sola los mapas que llevan esas etiquetas. En modo Todo, las etiquetas marcadas proponen **📁 Crear una carpeta desde estas etiquetas**. Una colocación a mano gana sobre una regla; el punto es **lleno** para una colocación explícita, **hueco** para una regla.
- Las carpetas viajan con tu perfil. Un servidor puede proponer algunas: no puedes renombrarlas ni eliminarlas, pero metes en ellas lo que quieras. La importación de varios mapas propone «Guardar en:».

#### 💾 Hacer que un mapa de servidor esté disponible sin conexión

Un mapa **memorizado** ya funciona sin conexión. Un mapa **de servidor**, no: solo se guarda lo que hayas visto, sin garantía, y un mapa grande puede volver **con agujeros**. En su ficha **ℹ️**, sección **💾 Disponibilidad sin conexión**, **⬇️ Hacer disponible sin conexión** lo descarga todo (imagen, datos, todas las teselas de todos los zooms) en un espacio que sobrevive a las actualizaciones de la app.

| Lo que ves | Lo que significa |
|---|---|
| **No descargado** + ⬇️ | Solo se guarda lo que hayas visto, sin garantía |
| **✅ Disponible sin conexión** + ↻ / 🗑️ | Está todo; **↻ Actualizar** sustituye al botón de descarga |
| **⚠️ Descarga incompleta** + ⬇️ | Interrumpida, o archivos borrados por el navegador: complétala |
| **✅ Disponible, pero faltan archivos** + ↻ | El servidor no ha entregado algunos archivos; la app los enumera, el mapa sigue siendo utilizable |

Al abrir la ficha, la app comprueba si el servidor ha cambiado: **⚠️ Actualización disponible**, **✓ Actualizado**, o **No se puede comprobar** (sin conexión). Nunca dice «actualizado» sin haberlo comprobado, y si el navegador ha hecho limpieza, vuelve a proponerte la descarga.

### ⚙️ Configuración (inicio) — toda la app

El botón **⚙️** arriba en la pantalla de inicio abre **⚙️ Configuración**: los ajustes que valen para **todos tus mapas**, ordenados en cinco pestañas — abajo en la ventana en el teléfono, a la izquierda en la tableta, el ordenador y el teléfono en horizontal. La ventana se vuelve a abrir en la última pestaña vista, mientras la app siga abierta.

- **Pantalla**:
  - **Idioma**: Français, English, Español. Se aplica al momento, guía y tutorial incluidos; la bandera de la ventana 📖 Documentación cambia solo el idioma de la guía. También se elige en la pantalla de desbloqueo, y se conserva en modo incógnito;
  - **☀️ Tema claro**;
  - **📱 Mantener la pantalla encendida** mientras la app está abierta. El tracker también propone activarlo al arrancar;
  - **❓ Botón de ayuda en las ventanas** (activado): un ❓ en el título de las ventanas que tienen página de ayuda, que abre directamente la página correcta;
  - **🔔 Notificaciones**: **Todas**, **Esenciales** (por defecto: ya no hay mensajes que confirman un gesto que acabas de hacer) o **Silencio** (solo lo importante: batería baja, sensor denegado, errores). Las alertas del servidor y las ventanas que esperan una decisión nunca se silencian;
  - **🪟 Anclar los paneles de herramientas a su botón**: los paneles Trazados, Zonas y Estructuras se abren junto a su botón en lugar de centrados (cómodo en pantalla grande, desaconsejado en el teléfono);
  - **Abrir las fichas en una ventana**: la ficha de un punto, un trazado, una zona o una estructura se abre en una ventana en el centro de la pantalla, como la del Tracker, con la app difuminada detrás, en lugar de una burbuja en el mapa; se desplaza dentro de la ventana, los mismos botones funcionan, **✕**, Esc o tocar fuera la cierra, y el mapa no se mueve detrás. Mientras no la toques, sigue al dispositivo: marcada en un teléfono (pantalla táctil de menos de 900 px de ancho), desmarcada en un ordenador o una tableta en horizontal; tu elección se guarda en este dispositivo.
- **Mapa**:
  - **📐 Adaptar el tamaño de los iconos al zoom** (activado por defecto): en el plano, y también en la Vista mapa y el mapa OSM de la pantalla de inicio;
  - **Grosor de las líneas**: un control deslizante de ×0,75 a ×2 (×1 al principio) engrosa o afina los trazados, los frentes de explotación, los muros en línea, los arcos de sostenimiento y el itinerario, en el plano, el widget OSM de la pantalla de inicio y la Vista mapa, además del afinado al alejar; los contornos de los pilares y las exportaciones PNG, PDF y KMZ no cambian. Ajuste de este dispositivo, nunca exportado;
  - **➕ Botones de zoom +/− en los mapas y en 3D**: muestra los botones + y − en el plano, el widget OSM de la pantalla de inicio y la vista mapa, y en la vista de edición de la 🧊 Vista 3D los botones + / − y ▲ ▼ (inclinación). Desactivado por defecto: se hace zoom con los dedos (pellizcar), la rueda del ratón o el teclado; el ⌖ de la 3D se queda;
  - **Bloquear la rotación del mapa**: dos dedos y Mayús + rueda ya no giran el mapa del plano, el widget OSM de la pantalla de inicio ni la vista mapa; al activarla, los mapas abiertos vuelven a quedar rectos. Útil en dispositivos lentos. Desactivado por defecto. El 🔃 Plano orientado del seguimiento sigue girando, y la 🧊 Vista 3D conserva sus gestos;
  - **🧲 Imantación al dibujar** y su distancia: un clic cerca de un punto existente se engancha a él, para que tus galerías se unan de verdad.
- **Opciones**:
  - **Replay**, **mapa de calor**, **batería** y **vibración**, todas desactivadas por defecto: ver «🔭 Para ir más lejos»;
  - **📔 Llevar un cuaderno de mis salidas** (activado, ver «📔 Mi cuaderno»);
  - **💾 Memorizar el mapa en la app en la primera carga** (activado);
  - **📚 Mapas del sitio**: **🚫 No cargar los mapas del sitio al arrancar**, si solo usas tus propios mapas (tras recargar, desaparecen de la lista y de las estadísticas);
  - **Complementos**: los módulos incluidos en la app, que se abren desde la vista 3D. Desmarca uno para quitarlo de la lista en este dispositivo.
- **Privacidad**:
  - **🕵️ Modo incógnito**: abre una ventana nueva donde no se guarda nada (no disponible en una instalación conectada a una base de datos, cuyo servidor registra lo que haces);
  - **🔐 Código de acceso local** (PIN, Face ID): ver «🔭 Para ir más lejos»;
  - **🔒 Privacidad y Auditoría**: **📋 Ver el registro de red**, **📖 ¿Qué hace la app en la red?** y la casilla **Fondos de mapa** (ver «🔴 Advertencias importantes») — la app no envía ninguno de tus datos; los únicos sitios externos que contacta son los del fondo de la Vista mapa (OpenStreetMap, o el IGN), que esta casilla desactiva, y los de la herramienta Subsuelo, que tiene su propia casilla, **Herramienta Subsuelo**.
- **Sistema**:
  - **🛠️ Modo Desarrollador**: registros detallados para copiar al informar de un problema, y herramientas técnicas — ver «🔭 Para ir más lejos»;
  - **📊 Ver el estado de memoria**: lo que ocupa la app en tu dispositivo, incluido el indicador del **almacenamiento local** (unos 5 MB por sitio según el navegador; lleno, un ajuste cambiado solo vale hasta cerrar la app, un acceso a Internet nunca elegido queda apagado, y el indicador dice qué liberar), con **📋 Copiar el informe** para señalar un problema;
  - **🔧 Resolución de problemas**: una ventana que ordena, de lo más suave a lo más radical, **🔄 Forzar la actualización**, **🔧 Abrir la herramienta Kill SW** (SW = *Service Worker*, la parte de la app que la guarda para usarla sin conexión) y **💥 Reiniciar todo** — ver «🔧 En caso de problema».

### ⚙️ Ajustes (en modo mapa) — este mapa

El botón **⚙️ Ajustes** de la barra lateral abre los ajustes del **mapa abierto**, ordenados en cinco pestañas como ⚙️ Configuración. Cada bloque o casilla indica su alcance: **📍 este mapa**, **🌍 todos los mapas**, o solo este dispositivo.

#### ✓ Todo se guarda en cuanto lo cambias

Sin botón Aplicar: cada campo se guarda al momento (un destello verde lo confirma). Un valor fuera de límites se pone en rojo, el mensaje da los límites y el valor anterior se mantiene. Ciérrala cuando quieras (**✕**, **Esc** o un toque fuera): no se pierde nada.

- **Mapa**:
  - **Escala**, con **🎯** para calibrarla (ver más abajo);
  - **🧭 Calibración del Norte**, si la parte superior del mapa no es el Norte: un ángulo, o **📐 Calibrar (2 clics)** (Sur y luego Norte en el mapa), **↺ Restablecer** para volver a 0. La brújula siempre muestra el Norte verdadero;
  - **🌐 Georreferenciación GPS**: se muestra su estado (no georreferenciado, puntos A y B, A, B y C, B estimado) y **🌐 Abrir la georreferenciación…** abre su ventana. Para los puntos A y B: **🔍 Buscar un punto** o **📍 Haz clic en el mapa** rellena la posición en el mapa, y luego pegas las coordenadas GPS en formato Google Maps (`48.856600, 2.352200`). Elígelos **alejados** entre sí. **Estimar B** deduce B a partir de A, la escala y el Norte: una estimación, que hay que comprobar en la Vista mapa. El **📐 Punto C (opcional)**, lejos de la línea A-B, corrige un mapa deformado (ensamblaje estirado) para la Vista mapa, las exportaciones y el Modo Rescate. **💾 Guardar la calibración** / **🗑️ Borrar**. Debajo de los puntos, la ventana indica la **precisión en las esquinas** de la calibración guardada: «Proyección exacta» para cualquier calibración hecha hoy; «Proyección aproximada, ± X m» para un mapa calibrado antes (el cálculo antiguo se desvía de 2 a 3 m en un mapa de 1 km, hasta 20 m en 6 km). El botón **Recalibrar con proyección exacta** corrige ese mapa: primero indica cuánto se moverán el mapa y sus objetos, sin tocar los puntos de calibración. Nada cambia hasta que lo confirmes, y volver a guardar la misma calibración no la modifica. Esta georreferenciación sirve para la Vista mapa, las exportaciones KMZ, GPX, GeoJSON y GeoTIFF y la importación GPX. Guardada aquí, sustituye a la del plano en este dispositivo, al momento (fondo OpenStreetMap, Modo Rescate) y en cada apertura, y **🔄 Actualizar el mapa** la escribe en el nuevo plano; un plano regenerado en otro sitio con otro calibrado no la sustituye (**Borrar** para volver a la del plano);
  - **Puntos de referencia medidos**: debajo de la georreferenciación, abre la lista de posiciones GPS registradas desde las fichas (número entre paréntesis), descrita en «📍 Puntos de referencia medidos»;
  - **📉 Niveles: profundidad y altura**: la ventana que ajusta la profundidad de cada nivel y la altura de sus galerías (en un mapa de un solo nivel: **⛏️ Profundidad y altura de las galerías**).
- **Tracker**:
  - **🧭 Posición inicial del tracker**: X/Y, **🔍 Elegir mediante un punto** o **📍 Hacer clic en el mapa**. Cambiar el inicio hace que el seguimiento vuelva a empezar desde ahí (el recorrido en curso se borra);
  - **Ajustes del tracker**: abre la ventana de los ajustes del tracker (pasos, calibración, navegación inteligente, ajustes en pruebas), descrita en «⚙️ Ajustes del tracker». También se abre con la ficha **⚙️ Ajustes** del menú Tracker.
- **Pantalla**:
  - **🎨 Fondo bajo el mapa** *(este mapa)*: negro, blanco o gris neutro bajo las partes transparentes del mapa (por defecto: el que recomienda el mapa, si no según el tema); la exportación de imagen lo usa;
  - **⚪ Mostrar círculos en las intersecciones** *(este mapa)*;
  - **🏗️ Mostrar todos los niveles al iniciar** *(este mapa, solo multinivel)*;
  - **📱 Mantener la pantalla encendida** *(todos los mapas)*;
  - **🕹️ Pad clásico en la vista 3D** *(solo este dispositivo)*: en el teléfono, los botones ▲ ▼ ◀ ▶ ↶ ↷ en lugar del joystick;
  - **🎤 Comandos de voz (BETA)** *(todos los mapas)*: un botón 🎤 para manejar la app con la voz, di «ayuda» para la lista de comandos; disponible solo en francés: el botón solo aparece si la app está en francés. Tu voz la reconoce el servicio de tu navegador (Google, Apple), requiere Internet; apagado, no se envía nada. Una opción que tu navegador no admite sigue visible, en gris, con el motivo;
  - **Activar el modo presentación** (pantalla completa sin interfaz; tecla **F** en PC; salida con **F**, **Esc** o la ✕ flotante).
- **Opciones**:
  - **🧩 Funciones opcionales** *(todos los mapas)*: las mismas casillas que en ⚙️ Configuración;
  - **🕵️ Modo incógnito**. El resto de la privacidad se ajusta en ⚙️ Configuración de la pantalla de inicio;
  - **🏠 Ajustados desde el inicio** muestra en modo lectura los ajustes de ⚙️ Configuración, con un botón para ir allí (tu sesión se conserva).
- **Sistema**:
  - **🚀 Modo ULTRA** para los mapas grandes que hacen fallar el teléfono (ver «🔭 Para ir más lejos»);
  - el **modo rendimiento** del mapa, en modo lectura;
  - **↺ Valores por defecto**, abajo del todo (tras confirmación): devuelve este mapa a sus valores de origen (escala, inicio, círculos, Norte) y vuelve a colocar el seguimiento en el inicio. Los ajustes del tracker (pasos, navegación inteligente) no se tocan: tienen su propio botón en la ventana Ajustes del tracker. Los ajustes de la pantalla de inicio no cambian.

#### 🎯 Calibrar la escala

¿La app muestra 100 m donde sabes que hay 150?

1. Mide la distancia con **📐**.
2. **⚙️ Ajustes → 🎯** junto a la escala.
3. Introduce la distancia mostrada (100) y la distancia real (150): aparece la nueva escala.
4. **Aplicar**: se guarda al momento.

Cuanto más larga sea la distancia medida, más preciso será el resultado.

---

## 📚 Ayuda y documentación

### 🎓 Volver a ver el tutorial

El tutorial de bienvenida se puede repetir en cualquier momento: **📖 Documentación** → botón **🎓** en la línea de título, junto al selector de idioma.

### 🔎 Buscar en la documentación

Arriba de la ventana 📖, el campo **🔎 Buscar** busca en todo el texto: los resultados se resaltan, **Intro** o ↓ pasa al siguiente, el contador indica «i / n» y el índice atenúa las partes sin resultado. Los acentos no cuentan: «reglages» encuentra «Réglages». La búsqueda de la ventana **❓ Ayuda** (grupo 📚) busca en los títulos y el contenido de las páginas de ayuda.

### 🤖 Ayuda con IA

En **📖 Documentación**, el botón **🤖** (línea de título) descarga un archivo `.md` que describe todo lo que hace la app: esta guía, unas preguntas frecuentes e instrucciones para la IA.

1. **📥 Descargar el contexto (.md)**.
2. Abre la IA conversacional que prefieras (ChatGPT, Claude, Gemini, Le Chat…) y adjúntale el archivo al principio de la conversación.
3. Haz tus preguntas: *«¿Cómo añado un punto?»*, *«Mi mapa se cuelga, ¿por qué?»*.

El archivo solo contiene la documentación, ninguno de tus datos: puedes compartirlo. La IA, en cambio, puede ser de pago según el servicio.

---

## 🔧 En caso de problema

### 💥 La aplicación se cierra bruscamente

En el teléfono, el sistema cierra las aplicaciones que consumen demasiada memoria. En el siguiente arranque, una ventana roja **«ATENCIÓN — CIERRE BRUSCO DETECTADO»** te lo explica. Para que no vuelva a pasar:
- cierra las demás aplicaciones y las pestañas que no uses;
- activa el **🚀 Modo ULTRA** en este mapa (**⚙️ Ajustes → Sistema**);
- exporta tu sesión con regularidad;
- si sigue pasando con el mismo mapa, hay que **dividirlo al generarlo**: pídeselo a su creador.

### ⚠️ Un mapa no carga

Una ventana **«⚠️ Mapa no encontrado»** significa que sus datos ya no están accesibles: navegador vaciado o almacenamiento lleno, lista importada de otro dispositivo sin los ZIP, cambio de navegador, mapa retirado del servidor. Tres opciones:
- **🔄 Reintentar** (mapa de servidor momentáneamente inaccesible);
- **📁 Volver a seleccionar el ZIP** (mapa local): si estaba memorizado, vuelve a estarlo;
- **🗑️ Quitar de la lista**, si ya no tienes el mapa.

Un ZIP rechazado al cargar está probablemente incompleto o dañado: vuelve a pedírselo a su creador. Un mapa también puede haber sido **revocado** por su autor: ver «🔭 Para ir más lejos → 🛡️ Mapas revocados».

### 🔍 La imagen del mapa está borrosa

En un mapa muy grande no dividido, la app reduce la imagen para que quepa en memoria. Para una imagen nítida, el mapa debe dividirse al generarlo: pídeselo a su creador.

### 🧭 El tracker deriva demasiado rápido

Recoloca tu posición a menudo (**📍 Estoy aquí**), comprueba la escala (🎯 más arriba) y la longitud del paso (**🧭 Tracker → ⚙️ Ajustes → Pasos**).

### 🔘 Un modo sigue activo

Vuelve a tocar el botón activo (en verde) para desactivarlo.

### 🔑 La contraseña se rechaza

En el primer arranque, MyKTAMap presenta la app y te deja **Entrar**: no se pide ningún código. Solo una instalación con su propia contraseña (asociación, club) pide una, en el campo **Código de acceso** arriba de la presentación: es **esa contraseña** la que necesitas, y una licencia pro no la sustituye. Si la instalación la cambia, la app la vuelve a pedir en el siguiente arranque; sin conexión, tu acceso sigue siendo válido.

### 🔄 La app no se actualiza, o se queda bloqueada

Por este orden, conservando tus datos:
1. **⚙️ Configuración → 🔧 Resolución de problemas → 🔄 Forzar la actualización**: vuelve a descargar la app sin tocar tus mapas, sesiones, preferencias ni códigos. Hace falta conexión.
2. Si la app sigue bloqueada (página en blanco, inicio sin formato): comprueba tu conexión (desactiva tu VPN, cambia de red), y luego **⚙️ Configuración → 🔧 Resolución de problemas → 🔧 Abrir la herramienta Kill SW**.
3. Si la app ni siquiera se abre: abre la **página de rescate** en una pestaña privada del navegador (no en la app instalada): **https://myktamap.fr/killsw.html** (su dirección también aparece al pie de la ventana 🔧 Resolución de problemas). Vacía la caché de la app **sin tocar tus datos** (mapas, sesiones, fotos) y propone **🚀 Recargar la app**.

Estas herramientas no borran **ningún** dato (mapas memorizados, sesiones, fotos, cuaderno, preferencias). Por precaución, **📤 Exportar mi perfil** antes.

**La app vuelve a pedir las condiciones de uso cada vez que se abre**, o muestra «Datos no guardados»: tu navegador se niega a guardar los datos del sitio. En Chrome: candado a la izquierda de la dirección › **Configuración del sitio** › permite **Cookies y datos de sitios** (o Configuración › Configuración de sitios); o libera espacio en el dispositivo. Luego vuelve a abrir la app. Mientras se niegue, la app sigue siendo utilizable, pero no se guarda nada de una apertura a otra.

### 💥 Reiniciar todo

**⚙️ Configuración → 🔧 Resolución de problemas → 💥 Reiniciar todo** devuelve la app al estado de un primer arranque. **Irreversible**: borra tu lista de mapas y sus archivos, tus sesiones y sus copias, las fotos, el cuaderno y los PDF de historia, tu perfil (rango, logros, avatar, fondo de pantalla), los escenarios del Modo Rescate, tus preferencias, tu PIN, y la propia app (que habrá que volver a descargar).

- La primera ventana propone **📤 Exportar mi perfil primero**.
- Si tu instalación tiene su propia contraseña, te avisa de que se **volverá a pedir al reiniciar**: asegúrate de conocerla antes de confirmar. Si no, la app volverá a mostrar la pantalla de **Bienvenida**.
- Se piden dos confirmaciones. Hazlo **con conexión**: si estás sin conexión, una ventana roja te avisa de que la app quedará inutilizable hasta que vuelva la red.

No hay que confundirlo con **↺ Valores por defecto** de ⚙️ Ajustes, que solo afecta a los ajustes del mapa abierto.

### ✉️ Problema no resuelto

Escribe a **contact@myktamap.fr**: qué estabas haciendo, tu teléfono y tu navegador, y una captura si es posible (el informe de **📊 Ver el estado de memoria** también ayuda).

---

## 🔭 Para ir más lejos

Este capítulo reúne lo que no necesitas a diario: las **funciones desactivadas por defecto** (actívalas si te sirven), el **Modo Rescate**, las herramientas **para los creadores de mapas** y, por último, el **alojamiento y la administración** (servidor, licencia pro, mapas revocados, registros de diagnóstico).

### 🧩 Funciones opcionales

Cuatro funciones secundarias están **desactivadas por defecto**, para mantener la aplicación ligera. Se marcan en **⚙️ Configuración** de la pantalla de inicio, pestaña **Opciones**, o en **⚙️ Ajustes** con un mapa abierto: es el mismo ajuste, válido para **todos los mapas**.

| Opción | Lo que añade |
|---|---|
| **🎬 Replay del tracker** | El mosaico 🎬 del menú 🧭 Tracker: volver a reproducir tu sesión de seguimiento |
| **🔥 Mapa de calor** | El mosaico 🔥 del menú 🧭 Tracker: mapa de densidad de paso |
| **🔋 Nivel de batería** | La carga restante en la parte superior de la pantalla, y un aviso al 20 %, 10 % y 5 % |
| **📳 Vibración háptica** | Una breve vibración que confirma algunas acciones |

> ⚡ Replay y Mapa de calor aparecen o desaparecen la próxima vez que abres el menú 🧭 Tracker. La batería surte efecto en el **próximo inicio** de la app.

#### ⛔ «Sensor rechazado»

Si la batería o la vibración aparece **en gris** con «Sensor rechazado por iOS» o «por este dispositivo», es que **tu sistema no da ese sensor a las páginas web**. Apple no proporciona ni la vibración ni el nivel de batería a un sitio web, aunque esté instalado como aplicación.

#### 🎬 Replay del tracker

El mosaico **🎬** del menú **🧭 Tracker** abre una ventana a pantalla completa que **vuelve a reproducir tu sesión de seguimiento**: el marcador amarillo rehace tu recorrido y el rastro se alarga a medida que avanza.

- **Controles**: barra de tiempo, ⏮️ ▶️ ⏸️ ⏭️, velocidad de 0.5× a 10×. Al pulsar ▶️, la ventana se reduce a la parte inferior de la pantalla para dejar ver el mapa (el botón **⛶** alterna entre ambos).
- **Teclado**: Espacio = reproducir / pausar · ← → = retroceder / avanzar un segundo · Esc = cerrar.
- **📤 Exportar CSV**: una tabla con fecha y hora de las posiciones (inicio, cada paso, cada recalibración, y el nivel en un mapa multinivel), legible en una hoja de cálculo.
- Una recalibración es un salto: no se dibuja ninguna línea entre la posición antigua y la nueva.
- La sesión reproducida **no se conserva**: vuelve a cero al recargar la app o al cambiar de mapa.

#### 🔥 Mapa de calor

El mosaico **🔥 Mapa de calor** del menú **🧭 Tracker** colorea el mapa según la frecuencia de paso: **rojo = muy transitado, azul = poco explorado**. La escala se adapta sola al mapa.

- **Fuentes** (combinables): el recorrido del tracker, tus puntos, trazados, zonas y estructuras de sesión, y los datos del mapa. Las recalibraciones, los inicios y las pausas de más de 5 min no generan calor.
- **Radio** e **Intensidad** se ajustan en directo: si todo está pálido, sube la intensidad; si todo está rojo, bájala.
- En un **mapa multinivel**, una línea **🏗️ Niveles a incluir** permite quedarse solo con algunos (los niveles visibles vienen marcados): práctico para comparar dos plantas.
- Usos: detectar los ejes realmente recorridos, o los sectores poco cartografiados que conviene revisar sobre el terreno.

El mapa de calor es **puramente visual**: no modifica ni el mapa, ni tus anotaciones, ni las exportaciones. Cierra la ventana para ocultarlo.

> 🚑 El **Modo Rescate** conserva su propio mapa de calor de actividad, esté marcada o no esta opción.

#### 🔋 Nivel de batería

El indicador aparece en la parte superior de la pantalla (`⚡ 78%` cargando, `🪫 23%` descargando, color según el nivel) y en la **visualización XL de emergencia**.

| Nivel | Aviso |
|---|---|
| 20 % | Mensaje: considera el modo Rendimiento ULTRA para ahorrar |
| 10 % | Mensaje: activa ULTRA y considera detener el tracker, cuyos sensores consumen mucho |
| 5 % | Ventana roja **🪫 Batería crítica**: guarda tu sesión, anota tu posición, plantéate volver a subir |

Cada aviso se muestra **solo una vez** por descarga; se reinician cuando vuelves a poner el teléfono a cargar.

Solo **Chrome, Edge y Samsung Internet** dan el nivel de batería a las páginas web. En **Safari (iPhone, iPad, Mac)** y **Firefox**, el indicador permanece oculto, también en la visualización XL de emergencia.

#### 📳 Vibración háptica

Una breve vibración confirma las acciones: etapa del itinerario alcanzada, recalibración, validación de una etapa, alertas del Modo Rescate (equipo con retraso, miembros que faltan).

> 🚨 **Las alertas de supervivencia vibran siempre**, aunque la opción esté desmarcada: salida de emergencia encontrada o no encontrada, alerta crítica difundida.

En iPhone, la opción aparece en gris (ver «Sensor rechazado» más arriba).

### 🧭 Navegación inteligente

El tracker estima tu posición con **tus pasos y la brújula**, lo que **deriva** con el tiempo. Si tu mapa contiene **trazados de galerías**, la navegación inteligente reajusta continuamente tu posición **sobre la galería más cercana**.

**Activación**: **🧭 Tracker** → **⚙️ Ajustes** → **Navegación** → **🧭 Ajustar la posición a los trazados**. **Desactivada por defecto**, y se ajusta **para cada mapa**: depende de la calidad de los trazados de ese mapa.

- Al avanzar, tu posición sigue la galería; en un **cruce**, la app elige el ramal que corresponde a tu dirección de marcha.
- En un mapa de varios niveles, cruzar un paso trazado entre dos niveles (unión) cambia solo el nivel mostrado; un mensaje lo dice.
- Si sales de las galerías trazadas, el tracker vuelve al modo clásico y se reajusta en cuanto vuelves cerca de un trazado.
- En un mapa sin trazados, la opción no tiene ningún efecto.
- La acompañan dos ajustes expertos: la **tolerancia lateral** (distancia al trazado antes de soltarse) y el **peso del rumbo** en los cruces. Si algo falla, vuelve a sus valores por defecto.

> 💡 La **recalibración manual (📍)** sigue siendo tu mejor aliada: en cuanto reconozcas una referencia, recalibra, y la navegación inteligente vuelve a partir de una base sana.

### 🗺️ «Mapa orientado»: el mapa gira contigo

En el menú 🧭 Tracker, el mosaico **🔃 Mapa orientado** hace **girar el mapa** durante el seguimiento, para que tu dirección de marcha apunte siempre hacia la parte superior de la pantalla, como un GPS de coche.

- **Desactivado por defecto**; tu elección se recuerda en este dispositivo.
- El mapa solo gira **durante el seguimiento** y vuelve a enderezarse al detener el tracker.
- **Te sigue**: si lo desplazas a mano, un botón **🎯 Recentrar** te devuelve a tu posición.
- Los textos siguen siendo legibles: las medidas y las fichas de los puntos no giran con el mapa.
- El mapa se endereza en cuanto tomas una herramienta que requiere hacer clic (medida, dibujo, recalibración) o abres un modo a pantalla completa.

⚠️ La rotación sigue tu brújula: **cerca de grandes masas metálicas** (raíles, armaduras), puede volverse aproximada, como el resto del tracker.

### 🔐 Código de acceso local (PIN / Face ID)

Bloquea la app en cada inicio con un código de 4 a 6 cifras, o con **Face ID / Touch ID / huella / Windows Hello** si tu dispositivo lo permite. Todo se queda en el dispositivo: no se envía nada por Internet, y **no hay recuperación posible si lo olvidas**.

> ⚠️ **Es una barrera de uso, no un cifrado.** Impide abrir la app con normalidad, pero tus fotos y sesiones siguen siendo legibles en el navegador para alguien que sepa hacerlo.

**Activar**: desde la pantalla de inicio, **⚙️ Configuración** → **🔐 Código de acceso local** → **🔐 Activar código de acceso**. Elige tu código, confírmalo y acepta la biometría si se te propone. **Apunta tu código** en un lugar seguro.

**Al iniciar**, la pantalla de bloqueo sigue a la pantalla de arranque: la biometría se lanza sola (puedes cancelarla y escribir tu código), si no, escribes tu código. Para volver a bloquearla, cierra la app por completo (o recarga la página): el código se vuelve a pedir en la siguiente apertura.

**Cambiar o desactivar**: misma sección, **✏️ Cambiar código** o **🔓 Desactivar**, tras validar con la biometría o con el código actual.

**5 códigos erróneos seguidos** bloquean la app **temporalmente**: 10 min, luego 1 h, 6 h y 24 h con cada nueva serie. Se muestra una cuenta atrás y el teclado vuelve solo al final del plazo; un código correcto lo pone todo a cero. Los fallos de biometría no cuentan. Un código olvidado no se recupera: solo borrar los datos del sitio en los ajustes del navegador levanta el bloqueo, y lo borra todo (mapas, sesiones, cuaderno).

### 🚑 Modo Rescate — coordinar una búsqueda

> **Para quién**: quien organiza la búsqueda de una persona desaparecida bajo tierra, y los equipos que bajan a buscarla.
>
> **Cuándo**: otra persona está perdida. Si eres *tú* quien está perdido, usa ⛑️ Estoy perdido.
>
> **Requisitos**: el **mismo mapa** en cada teléfono, disponible **sin conexión** — bajo tierra no hay red.
>
> **Instalación conectada**: los equipos se vinculan a **cuentas** (jefe ★), la intervención se **activa** (alerta en cada teléfono, «Unirme a mi puesto») y el tablero se comparte etapa por etapa: lo marcado bajo tierra se envía al volver la red. El teléfono y la radio siguen siendo el canal oficial.
>
> **Prepáralo en frío**: monta uno o dos escenarios en tus mapas habituales antes de cualquier incidente. El día D, la app tiene que estar lista en 30 segundos.

Para abrirlo: menú **🧭 Tracker** → abajo, sobre fondo rojo, **🚑 Modo Rescate — Mapas de búsqueda (equipos + zonas)**.

#### 🧭 Cómo se organiza

Tres roles, cada uno en su teléfono:

| Rol | Quién | Qué hace |
|---|---|---|
| 👤 **Operador de superficie** | el puesto de mando, en superficie | prepara el escenario, sigue a todos los equipos, lo anota todo, reúne los informes |
| 🚨 **Equipo sobre el terreno** | cada equipo que baja | sigue su recorrido etapa por etapa, anota lo que ve |
| 🚑 **Socorrista libre** | un refuerzo sin equipo asignado | toma notas con hora, sin recorrido |

El ciclo: **preparar** el escenario → **transmitirlo** a los equipos antes de bajar → **seguir** la intervención → **cerrar** y hacer el informe.

#### 🧰 1. Preparar un escenario

##### 📝 Crear un escenario

- **➕ Nuevo escenario**: un nombre, la hora del incidente y notas de contexto (opcionales).
- **Desde ⛑️ Estoy perdido**: el botón **🚑 Lanzar un plan de rescate (equipos + zonas)** crea el escenario ya listo — última posición conocida, zona de incertidumbre (círculo en el mapa), hora del incidente y notas deducidas. Antes hay que haber definido allí una última posición conocida.
- **🗐 Duplicar** clona un escenario para probar otra hipótesis («se fue por el este» / «se fue por el sur») sin tocar el original.
- **10 escenarios por mapa** como máximo: por encima, se borra el más antiguo. Nunca un escenario en curso, el que tienes abierto, el más reciente, ni una intervención terminada cuyo informe aún no ha salido del teléfono.

El escenario se edita en tres bloques: **📝 Contexto del incidente**, **🚨 Equipos**, **📤 Exportar este escenario**. En el contexto, **🔍 Herramientas de análisis → 🔥 Mostrar el mapa de calor de actividad** muestra dónde se ha registrado actividad (seguimiento, puntos, trazados): si la persona desaparecida usaba MyKTAMap y te pasó su sesión, ves por dónde pasó.

##### 👥 Los equipos

**➕ Añadir un equipo**, y luego en su ficha:

- **Nombre** (déjalo vacío: Alpha, Bravo, Charlie…) y **🎨 Color**, entre 10 colores fijos;
- **👥 Miembros** (separados por comas), **👤 Jefe**, **Efectivo** — el efectivo es lo que permite contar a los presentes al regresar. Si se deja vacío, vale el número de miembros nombrados (o, en una instalación conectada, de cuentas vinculadas si son más); la línea de abajo indica de dónde sale la cifra y avisa si tu valor es menor. Introdúcelo cuando bajen personas sin cuenta ni nombre;
- **Regreso obligatorio**: hora fijada por el jefe (autonomía de las luces, relevo); prevalece sobre la duración estimada para las alertas de retraso;
- **Nivel** de referencia en un mapa multinivel (o «Sin nivel» si el equipo cambia de planta);
- **📍 GPS superficie** (opcional, ver § 4).

**🧹 Dividir en sectores** reparte todas las galerías del plano en sectores de longitud parecida, cada uno de una sola pieza (un sector puede pasar de un nivel a otro por un pozo), y crea un equipo «Sector N» por sector: su zona, el **acceso abierto** más cercano como entrada y salida, y un recorrido de **barrido completo** ya calculado. Elige el número de sectores (6 por defecto); los equipos existentes no se tocan. El balance da la longitud de los sectores, las galerías no conectadas a ningún acceso, y avisa si el plano solo tiene un acceso abierto etiquetado (todos los equipos salen por él) o ninguno (coloca las entradas a mano).

En un mapa multinivel, **🏗️ Auto: 1 equipo por nivel** crea un equipo por cada nivel que contiene algo. Los equipos se pliegan (▾/▸, «▸ Plegar todo») para que la lista siga siendo legible.

##### 🗺️ Recorrido, zona e itinerario

- **🗺️ Recorrido**: toca **Entrada**, **➕ Añadir una etapa intermedia** y luego **Salida**. Para cada punto: tus **⭐ favoritos** del mapa en un toque, la búsqueda, o **📍 Hacer clic en el mapa** (el punto se ajusta al POI — punto de interés del mapa — más cercano). Tocar un POI lo toma como punto, sin abrir su ficha. Misma entrada y misma salida = bucle. Desde la búsqueda de la app, el botón 📌 asigna un punto a un equipo en dos toques.
- **⬛ Definir zona**: o bien un **polígono** (un toque por vértice, doble toque para cerrar), o bien una **selección de trazados** (toca cada galería, vuelve a tocarla para quitarla). Las zonas de los demás equipos se muestran en punteado para ajustar los límites. Una galería del mapa se encuentra idéntica en todos los teléfonos que tienen ese mapa; un trazado añadido a mano en un solo dispositivo solo existe en él. En un mapa multinivel, la zona vale **en el nivel donde la dibujaste** — marca «Zona en todos los niveles» para extenderla.
- **✨ POI de la zona** añade todos los puntos de la zona como etapas, de cerca a lejos desde la entrada. Si la zona contiene varios tipos de puntos, una ventana los lista con su número: desmarca los que no se toman como etapas (por ejemplo placas por centenares). Tu elección vale para todos los equipos del escenario.
- **🧹 Recorrido**: **Camino más corto por las etapas** (el cálculo clásico de abajo), **Barrido completo de la zona** — un circuito que pasa por **cada** galería de la zona, callejones sin salida incluidos (ida y vuelta) —, o **Esqueleto** — todas las galerías salvo los callejones sin salida, para un reconocimiento rápido antes de la búsqueda. El camino más corto se salta los bucles: con él, un tercio de las galerías de un sector puede quedar sin recorrer. En un barrido, tus etapas se mantienen, reordenadas según el paso del circuito; durante **🧭 Seguir mi recorrido**, un desvío te hace **volver al circuito** donde ibas, sin acortarlo.
- **🗺️ Calc. ruta** calcula el camino por las galerías, de la entrada a la salida pasando por las etapas, con distancia y duración. **Rodea las etapas y las zonas de los demás equipos**; si no puede, lo avisa. También enumera **las etapas a más de 25 m de una galería**: corrígelas antes de bajar. Por último, avisa cuando galerías de otro nivel pasan bajo la zona sin que ningún recorrido baje hasta ellas.
- **⏱️ Duraciones estimadas** (ajustes propios del escenario, que viajan con él): **velocidad de aproximación** fuera de la zona (3 km/h por defecto), **velocidad de búsqueda** dentro de la zona (1,5 km/h), **pausa por etapa** (0) y **alerta roja tras** (30 min de retraso).
- **🗺️ Ver en el mapa** muestra zonas, entradas, salidas e itinerarios de todos los equipos, cada uno con su color.

##### 📊 Comprobar la cobertura

El bloque **📊 Cobertura** da, por nivel: la longitud de galerías, la parte **en una zona**, la parte **en un recorrido** y la longitud asignada a dos equipos. Solo la parte «en un recorrido» se buscará de verdad: un 86 % de galerías en una zona puede quedarse en un 24 % en un recorrido. También enumera los POI situados en la zona de un equipo pero fuera de su recorrido, y los visitados por varios equipos. **🗺️ Resaltar las galerías fuera de recorrido** las muestra en rojo en el nivel mostrado, para preparar la fase siguiente. Es una ayuda a la lectura: nada se asigna automáticamente.

##### 📋 Varias fases

Una intervención puede encadenarse en fases, con un debrief entre cada una — por ejemplo, fase 1: un equipo barre los ejes principales; fase 2: varios equipos registran las salas señaladas. Si no las necesitas, ignóralas: un escenario siempre tiene una fase, y los botones de fase solo aparecen a partir de dos.

En **📋 Fases**, **➕ Añadir una fase**: un nombre, y luego marca los **equipos participantes**. Los equipos se definen una sola vez para todo el escenario; un mismo equipo puede participar en varias fases. ✏️ renombra o cambia los equipos; 🗑️ elimina, salvo la última fase, la fase activa o una fase ya iniciada. Durante la intervención, una pastilla ámbar en la cabecera de las vistas recuerda la fase activa y su posición.

#### 📤 2. Transmitir antes de bajar

- **📤 Exportar .mkmsec.json**: envía este archivo a cada equipo (mensajería, correo, cable). En su teléfono, el equipo abre 🚑 Modo Rescate → **📥 Importar un plan**, revisa la vista previa y luego **✓ Importar este escenario** — o, más rápido, suelta el archivo en **📦 Añadir un mapa** en la pantalla de inicio: la app abre el mapa correcto, muestra la vista previa y propone lanzar como «Equipo». La importación conserva el vínculo con el puesto de mando: es lo que permitirá al operador aceptar su informe. Si el escenario ya está en el teléfono, elige **Reemplazar** (recomendado: conserva el vínculo, pero borra lo ya introducido durante la intervención en ese teléfono) en vez de **Importar como copia** (el informe de esa copia será rechazado). La vista previa avisa si el archivo viene de otro mapa o de otra versión del mapa.
- ⚠️ **Tras una actualización de la aplicación, vuelve a importar el escenario en cada teléfono antes de la intervención**: si no, el puesto de mando puede no lograr fusionar los informes.
- **Sin conexión**: al lanzar, la app avisa si el mapa no está totalmente disponible sin conexión en el dispositivo; descárgalo desde **ℹ️ Información del mapa** antes de bajar. El mapa de superficie (Vista mapa) necesita la red: anota las coordenadas de salida antes de bajar.
- **📄 Exportar PDF (1 página/equipo)**: una ficha por equipo, para imprimir o llevar en el teléfono — contexto, miembros, jefe y efectivo, regreso obligatorio, misión, mapa de la zona (a la resolución completa del mapa: los nombres de galerías se leen incluso en un mapa grande), etapas, **hoja de ruta** cruce por cruce (cambios de nivel incluidos, si el itinerario está calculado) y un recuadro «Observaciones» para rellenar a bolígrafo.
- **🌍 Exportar KMZ geolocalizado**: el escenario para Google Earth, OsmAnd o Avenza — una carpeta por equipo (puntos, zona, itinerario) sobre el mapa de fondo. Los itinerarios que faltan se calculan antes de exportar, y MyKTAMap vuelve a leer ese KMZ con el escenario. Hace falta un mapa calibrado con dos puntos GPS (**⚙️ Ajustes › Georreferenciación GPS**, o **⬆️ Exportar → KMZ**).

#### 🔦 3. Sobre el terreno

##### 🚀 Lanzar y elegir tu rol

**🚀 Lanzar el plan de rescate** (banda en la cabecera del escenario), y luego elige tu rol: 👤 Operador de superficie, 🚨 Equipo sobre el terreno (y cuál), o 🚑 Socorrista libre. Puedes cambiar de rol más tarde sin perder lo introducido.

En el rol de equipo, quedas **colocado en la entrada de tu equipo** — de oficio si tu posición aún no estaba confirmada; si no, la app te lo propone («Colocarme en la entrada» / «Mantener mi posición»). Un único mensaje resume el lanzamiento.

Cerrar la ventana no quita nada: tu zona y tu recorrido siguen en el mapa (el equipo ve el suyo, el operador todos), incluso tras recargar. Abajo de la pantalla, la pastilla **🚑 Rescate · Alpha · 3/8 ›** recuerda que la intervención está en marcha; al tocarla vuelves a las etapas por validar. **⏸️ Pausa** congela el cronómetro, **▶️ Retomar** lo reanuda: el tiempo de pausa no se cuenta.

##### 🚨 Lado del equipo

La vista muestra tu recorrido etapa por etapa (Entrada, 1…N, Salida — el mismo número en todas partes). En cada etapa, **📝 observaciones** (se guardan solas) y un **estado**:

| Estado | Cuándo |
|---|---|
| • En espera | aún no tratada |
| 🟢 Sin novedad | nada que señalar |
| 🟡 Sospechoso | huellas, ruido u olor inusuales |
| ⬛ Bloqueado | paso impracticable (derrumbe, agua) |
| 🔵 Indicio | objeto o huella encontrado |
| 🟠 Ayuda solicitada | refuerzo humano o material |
| 🟣 Media vuelta forzada | recorrido abandonado, regreso anticipado |
| 🚨 **Víctima encontrada** | urgencia absoluta: tarjeta roja parpadeante en el lado del operador |
| ⚪ Pasada, sin informar | la pone la app cuando pasas a la etapa siguiente sin elegir estado — una etapa saltada no es una etapa registrada |

- **📸 Foto**: hasta 5 por etapa, cámara o galería; toca una miniatura para ampliarla.
- **Validar una etapa te recalibra en ella** (con Sin novedad, Sospechoso, Indicio, Ayuda solicitada o Víctima encontrada): sin preguntar a menos de 30 m, con una pregunta más allá. Nunca con Bloqueado o Media vuelta forzada: no llegaste allí.
- **🧭 Seguir mi recorrido (guiado paso a paso)** convierte el recorrido en un itinerario guiado: la banda «En 40 m, gira a la izquierda», la hoja de ruta y la 🔆 Vista XL te llevan de etapa en etapa, y el seguimiento 🧭 arranca. Las etapas validadas se marcan; si te desvías, **Recalcular** vuelve a salir hacia la siguiente etapa sin hacer, rodeando siempre las zonas de los demás equipos. Al llegar a una etapa, un mensaje y una vibración te avisan, y la pastilla 🚑 abre esa etapa. Hace falta que el itinerario del equipo esté calculado.
- Tres atajos si algo va mal: **🚪 Salida de emergencia**, **🔆 Vista XL**, **⛑️ Estoy perdido**.
- **▶️ Salida** anota tu hora de salida (si no, la del lanzamiento); **✅ De vuelta** detiene el cronómetro al subir.

##### 👤 Lado del operador

- En cabecera: **«X desplegado(s) · Y bajo tierra · Z desaparecido(s) al regresar»**. Al lanzar, la app señala los equipos sin efectivo: a su regreso, no se contaría a nadie.
- Una tarjeta por equipo: progreso, último estado, última observación. **🚨 Víctima encontrada** → tarjeta roja parpadeante; **🟠 Ayuda solicitada** → naranja; equipo terminado → en gris. **👁️ Detalles** muestra todas sus etapas.
- **Retrasos**: cada equipo tiene una hora de regreso prevista (salida + duración estimada, o su regreso obligatorio). Pasada esa hora, su tarjeta pasa a **naranja**; tras el margen, a **rojo**. Los equipos con retraso suben arriba, la pastilla de abajo cambia de color, y un mensaje y una vibración avisan.
- **✅ De vuelta**: la app pregunta **cuántos han subido** (nada viene prerrellenado: cuenta). Por debajo del efectivo, la alerta roja **«N PERSONA(S) DESAPARECIDA(S)»** sigue en pantalla, pastilla incluida, hasta que se corrija el recuento (**Corregir el recuento**).
- **📢 Llamada general** (o **📢 Llamar** para un equipo) marca los equipos que siguen bajo tierra como llamados, con la hora. ⚠️ **La app no avisa a nadie** — bajo tierra no hay red: transmite la orden tú mismo, por radio o de viva voz.
- **🚨 Tomar el control**: ¿un equipo llama por radio? Pasas a su vista, en su primera etapa sin terminar, para introducir datos en su lugar; **👤 Volver a Operador** te devuelve. En ese caso, Seguir mi recorrido, Salida de emergencia, Vista XL y Estoy perdido no aparecen: actuarían sobre tu propio teléfono.
- **📜 Diario de operaciones**: todo queda anotado con la hora — lanzamiento, estados, víctima, salidas, regresos, llamadas, importaciones, fases — más tus propias notas (llamada por radio, decisión). Se imprime como anexo del informe.
- **Modificar durante la intervención**: un equipo añadido como refuerzo, o cuya entrada, salida o etapas cambias, recibe enseguida sus etapas. Lo introducido se queda en la misma etapa. Quitar una etapa ya rellenada pide confirmación, y se rechaza si señala Ayuda solicitada o Víctima encontrada: cambia antes su estado. Si la vuelves a poner en la misma fase, la etapa recupera lo introducido.

El 🚑 **socorrista libre** no tiene recorrido ni etapas: añade notas, cada una con un estado y la hora. Su informe se importa como el de un equipo, y sus notas se suman al diario de operaciones.

##### 🚑 Víctima encontrada

Una etapa marcada como **Víctima encontrada** da una posición: la de la etapa, nivel incluido. **📍 Precisar en el mapa** la ajusta. Un **✚ rojo** la marca en el mapa, para todos; el operador la ve en una banda en la cabecera de su vista, y el informe la imprime en primer lugar.

**🚑 Evacuar** abre la Salida de emergencia desde la víctima: salidas del mapa y accesos de los equipos, ordenados por distancia real («Acceso n.º 3 (Charlie, Delta) — a abrir desde la superficie» si está cerrado). Antes del cálculo, las **opciones de camilla**: zonas que evitar (agua marcada por defecto; Colmatado y derrumbe siempre se evitan si existe otro camino) y, como último recurso, paso por las zonas inaccesibles. Si ningún camino evita esas zonas, la ventana lo indica.

#### 🚒 4. Rescate exterior

- **🚒 Briefing bomberos** (en todas las bandas del Modo Rescate) genera un PDF para los bomberos, para imprimir o enviárselo antes de que lleguen — no necesitan instalar nada:
  - **ACCESOS EN SUPERFICIE**: el mapa encuadrado en los accesos de los equipos, un marcador numerado por acceso, y una tabla N.º · acceso (entrada, salida o ambas) · equipos · GPS y enlace de mapa clicable. Indica qué acceso hay que abrir desde la superficie. **Pon nombre a tus entradas** («Tapa calle X»); si no, la tabla dice «Acceso sin nombre»;
  - **LOCALIZACIÓN EN EL MAPA**: coordenadas del centro del mapa, enlaces OpenStreetMap y Google Maps;
  - **EQUIPOS EN EL LUGAR**: miembros, jefe, efectivo, regreso obligatorio, GPS superficie;
  - **POI CRÍTICOS**: los accesos del mapa con su nivel, primero los abiertos y luego los cerrados (que los bomberos y los servicios competentes pueden abrir).
  
  Eliges las capas del mapa OSM del PDF; las secciones de texto siempre se incluyen. El crédito del fondo de mapa se escribe bajo la imagen. Si la Vista mapa está desactivada (⚙️ Configuración) o en modo incógnito, el mapa del PDF no tiene fondo: el marco del plano y los equipos sobre fondo blanco, sin ninguna petición a OpenStreetMap ni al IGN.
- **📍 GPS superficie** (ficha del equipo): la posición del puesto de mando, del punto de encuentro o de cualquier lugar de superficie ligado al equipo, en formato «latitud, longitud» (p. ej. 48.856600, 2.352200). Figura en el briefing con un enlace de mapa.
- **🚪 Punto de entrada del mapa**: esta etiqueta (categoría 🚨 Rescate del editor de POI) marca las entradas principales; aparecen en los POI críticos y en la Vista mapa.
- **🌍 Vista mapa**, presente en la banda del escenario y en las tres vistas, muestra el mapa sobre OpenStreetMap a los equipos de rescate que llegan. Hace falta un mapa georreferenciado.

#### 📦 5. Cerrar y hacer el informe

##### 🏁 Cerrar una fase

En la vista del operador, **✓ Fase finalizada** (visible en cuanto hay 2 fases). Cuando todos los equipos de la fase han validado su salida, el botón se pone verde y un mensaje te avisa; la decisión sigue siendo tuya. Escribe el **debrief** (equipos de vuelta, puntos encontrados, zonas a explorar con prioridad) y luego **✓ Finalizar la fase**: la fase queda archivada, no se borra nada y se conserva su recorrido previsto. Si existe una fase siguiente, la app propone iniciarla: las etapas de sus equipos se rehacen a partir de su recorrido **actual** — así que puedes ajustarlo durante el debrief. Si no, propone detener el plan. **➕ Añadir una fase** también está disponible durante la intervención.

##### 📥 Importar los informes de los equipos

1. Al volver, cada equipo toca **📤 Informe** → archivo **.mkmsec.report.json**, y lo envía al operador.
2. El operador, con el plan lanzado, toca **📥 Importar informe de equipo**: la vista previa muestra el equipo, el número de etapas y de fotos, y los conflictos con lo que ya ha introducido.
3. **✓ Importar y fusionar**: las observaciones se juntan con la fecha (no se pierde nada), se conserva el estado más grave (a igualdad, el más reciente; una víctima nunca se rebaja), las fotos se añaden sin duplicados. La tarjeta del equipo muestra «📥 importado».

La importación se rechaza si el equipo no existía en el escenario del operador al lanzar, si el archivo viene de otro escenario, o si es un informe global de operador. Un informe sobre una fase ya cerrada se guarda en el historial de esa fase, y la app lo indica. Un aviso de Ayuda solicitada o Víctima encontrada en una etapa que habías quitado vuelve a poner el punto en el recorrido del equipo y se muestra en rojo; si no, figura en «Avisos fuera del recorrido» del informe.

**Deshacer una importación**: se hace una copia justo antes; restáurala desde **📊 Detalles de la sesión → 📦 Backups recientes** («Antes de importar informe de equipo …»).

##### 📄 Informe final

**📤 Informe** (cada vista, y la banda del escenario) genera en cualquier momento el estado actual, en tres formatos: **PDF imprimible** (fotos en anexo), archivo **.mkmsec.report.json** (fotos si «📸 Incluir las fotos» está marcado), o **Copiar texto** para un mensaje rápido. El operador obtiene todos los equipos, un equipo su recorrido, el socorrista sus notas.

El PDF del operador empieza por las víctimas, luego recorre cada fase (recorrido previsto, etapas, debrief), los avisos fuera del recorrido, una página «BRIEFING SUPERFICIE» con el mapa de accesos, y el diario de operaciones en anexo.

**⏹️ Finalizar el plan** detiene la intervención; la banda pasa a **📦 PLAN FINALIZADO** con **📤 Ver el informe histórico** y **🚀 Relanzar**. ⚠️ Relanzar borra la intervención anterior, fotos e informes recibidos incluidos: exporta antes su informe.


### 🏗️ Crear o modificar un mapa

El botón **🏗️ Generar un mapa** de la pantalla de inicio abre el **Generador** (**📦 Crear / Modificar un mapa**), que produce el archivo ZIP de un mapa.

#### 🧙 El Generador

- **🧙 Asistente**: el Generador avanza **paso a paso** (nombre, imagen, capas…). Los pasos opcionales se saltan con un clic (**⏭️ Omitir**), y un **✅ Resumen antes de generar** muestra lo que está completo, omitido o falta, con avisos útiles (por ejemplo: sin georreferenciación GPS, ni Vista mapa ni exportación KMZ / GPX). **🗒️ Mostrar todo** muestra en cambio el formulario entero de una vez; tu elección se recuerda.
- **🚀 Simple / ⚙️ Avanzado**: el modo Simple se limita a lo esencial (imagen, nombre, versión, V2 — la imagen cortada en teselas, ver «🧱 Convertir a teselas V2» —, multinivel) y carga los iconos por defecto; el modo Avanzado da acceso a todas las opciones.
- **📂 Cargar un archivo** acepta un **ZIP de MyKTAMap** (para modificarlo), un **KMZ** o un **GPX** exportado por MyKTAMap (el GPX da un fondo en blanco calado automáticamente), una **exportación SIG** (`.geojson`, `.kml`) o un **GeoTIFF**. Si no, rellena el formulario para crear un mapa desde cero.

Cuando esté listo, **📦 Generar el ZIP** descarga el archivo.

#### 📄 Nuevo mapa

- **Información**: nombre, versión, autor, **🏷️ etiquetas** (separadas por comas, 12 como máximo). Viajan en el ZIP y se **proponen** a quien lo importa, sin sustituir las etiquetas que esa persona ya haya puesto.
- **Imagen principal** (obligatoria): sus dimensiones se leen automáticamente, con un aviso rojo por encima de 10 000 px de lado o de 30 MB.
- **Posición de inicio del tracker**: centrada automáticamente en el mapa; **🎯 Recentrar la posición de inicio** la devuelve al centro.
- **Capas de imagen** (leyendas, anotaciones) y **capas de datos**: hasta 10 de cada. La capa **Añadidos** se incluye siempre.
- **🧊 Representación 3D por defecto**: Mixto (propuesto), Estructuras o Galería — la representación de la 🧊 Vista 3D al abrir el plano; cada uno puede luego elegir la suya con el ajuste Representación, guardada para él.
- **Parámetros de tracking**: escala y orientación del **Norte** (0 si la parte superior del mapa es el Norte; cada uno puede corregirla en sus Ajustes).
- **Iconos y tags**: **↺ Cargar predeterminados** rellena los iconos estándar, **+ Añadir un tag** crea un tipo propio. Los tags `default` y `track` son obligatorios.
- **🏷️ Leyenda del mapa**: los renombrados, ocultamientos y entradas añadidas valen para todos los que abren el mapa; cada uno puede luego cambiarla para sí.
- **🌐 Georreferenciación GPS** (opcional): dos puntos A y B, más un punto C para un mapa deformado. Sin ella, ni Vista mapa ni exportación KMZ / GPX. Debajo de los campos, la **precisión en las esquinas** de la calibración aparece en cuanto A, B y la imagen están: «Proyección exacta» para una calibración nueva o un GeoTIFF importado; «Proyección aproximada, ± X m» para la calibración original de un mapa calibrado antes, conservada mientras no cambies sus puntos (⚙️ Ajustes → Georreferenciación propone recalibrarla).
- **📖 PDF Historia** (opcional): uno o varios PDF, al principio de la lista en el Modo Historia. Al modificar, se conservan los del mapa.

#### 📂 Modificar un mapa existente

Carga el ZIP del mapa en **📂 Cargar un archivo**: el formulario se rellena con su configuración. Cambia lo que quieras (tags, iconos, capas, posición de inicio…) y luego **📦 Generar el ZIP**. Desde un mapa abierto, **⬆️ Exportar → 🔄 Actualizar el mapa** abre este modo ya rellenado con tus capas corregidas y tus dibujos.

Si el mapa tiene **fotos adjuntas a sus puntos** en tu dispositivo, la casilla **📸 Incluir las fotos adjuntas** (marcada por defecto) las incluye en el ZIP. Quien abra ese mapa encontrará las fotos en las ventanas de los puntos. Desmarcada, el ZIP es más ligero, sin fotos.

#### 🎨 Imagen en blanco

Para dibujar un mapa **sin imagen de origen**, elige **Imagen en blanco** en lugar de **Desde una imagen** en **🖼️ Imágenes principales**:

- **ancho** y **alto** de 500 a 12 000 px — en iPhone / iPad, 16 Mpx como máximo (unos 4096 × 4096), un fondo mayor se genera en un ordenador (tomados del mapa al recargar un ZIP: para hacer transparente el fondo de un mapa ya hecho, elige **🫥 transparente** y vuelve a generar);
- **color de fondo**: blanco, gris, negro, sepia o **🫥 transparente** (en la vista mapa se ve debajo el mapa de fondo; en modo mapa, el fondo elegido en los Ajustes);
- **🎨 Fondo recomendado** (opcional): el fondo mostrado bajo las partes transparentes en modo mapa — cada uno puede cambiarlo en ⚙️ Ajustes › Pantalla;
- **🎨 Generar la imagen vacía** la instala como imagen principal.

Termina el formulario y genera el ZIP como de costumbre; después dibuja pilares, frentes, trazados y puntos con las herramientas del mapa.

> 💡 Ejemplo: en una cantera sin mapa en papel, un fondo negro de 4000 × 4000 px, completado a medida que exploras, con el tracker como referencia.

#### 📦 Recuperar las capas y fotos de otro mapa

En **📊 Capas de datos**, **📦 Elegir un ZIP datalayer…** importa de una vez las anotaciones de otra persona: puntos, trazados, zonas, estructuras y fotos. Ese ZIP se obtiene en **📊 Editor de datos → conversión → Sesión a data layer**, con la casilla 📸 de fotos marcada para incluirlas.

- Las capas se crean automáticamente; un mensaje verde da el detalle.
- En un mapa **existente**, tus capas se **conservan**: las del ZIP se añaden al lado sin sobrescribirlas nunca, y las fotos se fusionan.
- Genera el ZIP: al abrir el mapa, cada cual encontrará las fotos en las ventanas de los puntos.

#### 🗺️ Partir de un GeoTIFF

Si has georreferenciado tu mapa en **QGIS**, expórtalo en **GeoTIFF** (`.tif`): la imagen y su georreferenciación viajan en el mismo archivo. Elígelo como imagen del mapa, en el Generador o desde la pantalla de inicio: la app rellena la **georreferenciación GPS**, deduce la **escala** y la **extensión**, y convierte la imagen para lo que sigue. No hay nada que volver a introducir.

> ✅ **Aceptado**: compresión LZW, Deflate o ninguna · 8 bits por canal · gris, RGB o RGBA · imagen en bandas · norte arriba, sin rotación · Lambert 93, Web Mercator o WGS84.
>
> ❌ **Rechazado**, con un mensaje que dice qué cambiar en la exportación: BigTIFF, canales separados, paleta / CMYK / YCbCr, georreferenciación que deforma la imagen (estirada o cizallada; una imagen solo girada se acepta), otro sistema de coordenadas.

#### 🗺️ Convertir un archivo SIG (QGIS…)

Suelta tu exportación **en la zona «📦 Añadir un mapa» de la pantalla de inicio** o en el Generador: la app abre **🗺️ Convertir desde SIG**. Formatos: `.geojson`, `.json`, `.kml`, `.kmz`. Se recuperan puntos, trazados y zonas.

- **No hace falta imagen**: la app crea un fondo en blanco ajustado a las coordenadas del archivo. Podrás sustituirlo por una imagen real más adelante.
- **Se respetan tus denominaciones**: una pantalla de correspondencia te hace elegir la columna que lleva el tipo y luego a qué corresponde cada valor (`CANALISATION`, `galerie_tech`…). Los valores evidentes vienen rellenados, y cada uno puede apuntar a cualquier familia: un polígono puede ser una zona, un pilar, un muro o un frente de cantera.
- **Un nivel por planta**: si el archivo tiene una columna de nivel, elígela en «Columna del nivel». Una vista previa muestra el reparto, «Un color por nivel» da a cada planta su tono, y el botón 🏷️ renombra y recolorea los niveles. Todo lo que ajustes ahí se conserva en el mapa generado. Si la pantalla muestra «Leyenda restablecida», vuelve a abrir 🏷️ antes de generar.
- **Solo indicas el ancho**: el alto se calcula para que nada se desborde. A partir de cierto tamaño aparece un aviso, sin bloquear.

> 📐 **Coordenadas**: WGS84 (EPSG:4326) o **Lambert 93** (EPSG:2154, convertido automáticamente; un aviso te pide comprobar la posición obtenida). Cualquier otra proyección se rechaza, con los pasos a seguir: en QGIS, *Exportar → Guardar objetos como…*, SRC **EPSG:4326**.

A tener en cuenta: los huecos de los polígonos se ignoran; por encima de 20 000 objetos se muestra un aviso, y por encima de 60 000 la importación se rechaza (filtra tu capa en QGIS). Shapefile y GeoPackage no se leen: vuelve a exportar en GeoJSON.

> ⚠️ Un mapa creado desde un GPX o un SIG con una versión anterior de la app tiene una **escala errónea** y, por tanto, distancias erróneas: regenéralo desde el archivo original. Los mapas hechos a partir de una imagen no están afectados.

#### 🧱 Convertir a teselas V2

La casilla **🧱 Convertir a teselas V2 (recomendado)** corta la imagen en **teselas**: la app ya solo carga los trozos visibles. Se **recomienda para todo mapa**: sin ella, la **Vista mapa** no se abre y el mapa no aparece en el mapa OpenStreetMap de inicio. En un mapa pesado (imagen de más de 50 MB o de más de 8000 px), además reduce mucho la memoria utilizada.

1. Elige una imagen principal, o carga el ZIP del mapa que vas a convertir.
2. Márcala y lee el aviso: la conversión es pesada.
3. **📦 Generar el ZIP**: una barra de progreso sigue el corte (de 1 a 5 min). El ZIP descargado lleva el sufijo `_v2`.
4. Importa ese ZIP: el mapa se abre en V2 (distintivo violeta `V2`).

- Los **márgenes blancos** de un mapa escaneado se recortan automáticamente. Un plano que modificas conserva su encuadre: sus capas siguen en su sitio. Para un plano nuevo con capas, una calibración GPS o calibraciones de capas de imagen introducidas, el Generador pregunta si se introdujeron sobre la imagen original: **Desplazarlas** las vuelve a colocar todas a la vez, **Dejarlas** no las toca.
- Una imagen **PNG / WebP transparente** conserva su transparencia: en la Vista mapa, el mapa se ve a través de tu mapa. Para un mapa V2 generado antes de este tratamiento, regenéralo una vez para aprovecharlo.
- En un mapa **ya V2**, la casilla viene marcada y las teselas se rehacen; desmarcarla vuelve a convertir el mapa en una sola imagen.
- Inconvenientes: un ligero parpadeo al cambiar de nivel de zoom, y un borde negro al alejar mucho el zoom.

> 💻 **Haz la conversión en un ordenador.** En el teléfono, el navegador se queda sin memoria y falla casi con seguridad con una imagen grande. El ZIP V2 generado en el PC se abre luego sin esfuerzo en el móvil.

#### 📦 Importar varios mapas a la vez

En la sección **🧰 Herramientas** de la pantalla de inicio, **📦 Importar varios mapas** añade a tu lista tantos archivos ZIP como quieras, **sin abrir ninguno**.

1. **Elige** tus archivos.
2. **Revisa** lo que va a pasar, línea por línea: añadido, ya presente, rechazado (y por qué), con el peso total y el espacio restante.
3. **Lanza**: los mapas entran uno a uno y después se muestra un balance.

- **Mapa ya en tu lista**: una sola elección para todo el lote, dejarlo como está (por defecto), sustituirlo o conservar los dos.
- **📁 Guardar en:** elige la carpeta de «Mis mapas» que recibe el lote («Sin clasificar» por defecto).
- **💾 Memorizar los mapas en la app** (marcada por defecto, como el ajuste «Memorizar el mapa en la app en la primera carga»): la app guarda los archivos, y cada mapa se abre luego **sin volver a seleccionar su ZIP**. Desmarcada, no se copia nada y el ZIP se te pedirá la primera vez que abras cada mapa.
- **El espacio se comprueba antes**: si el lote no cabe, la importación no empieza y la app te dice cuánto falta. Si el espacio se agota por el camino, la importación se detiene en seco y conserva los mapas ya añadidos.

### 🚀 Optimizar tu mapa

Un mapa ligero carga más rápido, se recorre con más fluidez y **falla mucho menos en el móvil**. Los consejos siguientes van del más eficaz al menos eficaz.

#### 🖼️ La imagen principal

Es lo que más memoria consume.

| Lado más largo | Comportamiento |
|---|---|
| hasta 4000 px | ✅ Bien en todas partes |
| 4000 a 8000 px | ⚠️ Bien en ordenador, alejamiento limitado en el móvil |
| 8000 a 16 000 px | ⚠️ Posibles fallos en el móvil: convierte a teselas V2 |
| más allá | ❌ Fallo casi seguro en el móvil |

- **Redimensiona** una imagen gigante a 6000 - 8000 px de lado (GIMP, Photoshop, [Squoosh](https://squoosh.app/)): algo menos de detalle en el zoom máximo, mucha más estabilidad.
- **Formato**: JPEG con calidad 80 - 90 % para un escaneo o un mapa con degradados (a menudo de 5 a 10 veces más ligero que un PNG, sin diferencia visible); WebP, aún más ligero; PNG solo para la transparencia o colores mapas nítidos.

#### 🗂️ Capas, trazados y puntos

- **Capas de imagen**: cada una añade memoria, aunque esté oculta. Una sola es lo ideal; dos o tres de 2 MB como máximo siguen siendo aceptables. Mejor integra leyenda y referencias en la imagen principal.
- **Trazados**: a partir de unos cincuenta, desplazar el mapa puede ir más lento. Para una red muy grande, dibuja las galerías **directamente en la imagen** y deja la capa de trazados **oculta**: el itinerario la sigue usando.
- **Puntos**: a partir de unos cientos visibles a la vez, el dibujo se ralentiza en el móvil. Repártelos en varias capas de datos (pozos, pasos…) que cada cual pueda ocultar.

#### ✂️ Corte de la imagen

Una imagen muy grande se **corta en teselas** al cargarse para no saturar la memoria. El ajuste está en **ℹ️ Información** del mapa, línea **🖼️ Teselado de este mapa**, y solo aparece para un mapa **que no se ha convertido a V2** (un mapa V2 ya está cortado). Se memoriza para ese mapa.

| Opción | Efecto |
|---|---|
| **Auto** (por defecto) | Corta en cuanto la imagen supera 4096 × 4096 px o 60 MB. ✅ La opción correcta en casi todos los casos. |
| **Desactivado** | La imagen entera de una vez, calidad nativa en ordenador. ⚠️ Puede hacer fallar un teléfono con un mapa muy grande; un mensaje te avisa. |

#### 🚀 Modo Rendimiento ULTRA

Si un mapa grande sigue fallando o va lento, abre **⚙️ Ajustes** → **Sistema**. **🚀 Modo ULTRA (activa todo)** aligera todo lo que no es la imagen: trazados, puntos, cálculos. Este ajuste vale **solo para el mapa abierto**, en este dispositivo.

| Opción | Efecto | Contrapartida |
|---|---|---|
| 🪜 **Diezmar los trazados al alejar el zoom** | Simplifica los trazados vistos de lejos | Trazados menos suaves al alejar |
| ⚡ **Desactivar animaciones zoom/paneo** | Transiciones instantáneas | Hay que recargar |
| 🎯 **Desactivar círculos de intersecciones** | Sin círculos en los cruces a partir de 50 trazados (en lugar de 500) | Cruces menos visibles |
| 🚫 **Desactivar popups en capas de datos** | Sin ventana al hacer clic en los puntos de las capas de datos | Usa 🔍 Búsqueda |
| 🐢 **Autoguardado lento (30s)** | Guarda cada 30 s | Hasta 30 s perdidos si la app falla |
| 🛡️ **Limitar el alejamiento del zoom en móvil** | Limita el alejamiento en el teléfono. **Marcada por defecto** | Sin vista de conjunto completa en el móvil; hay que recargar |

- ULTRA lo marca todo; desmarcarlo lo desmarca todo. Además de las opciones anteriores, solo dibuja los trazados y puntos cercanos a la pantalla (ligero retardo de aparición al desplazar el mapa) y bloquea la rotación del mapa con dos dedos o Mayús + rueda en este plano (y en la vista mapa abierta desde él), sin cambiar la opción de la pantalla de inicio; el 🔃 Plano orientado del seguimiento sigue girando. También puedes activar solo algunas opciones, por ejemplo **🐢** para una buena ganancia sin pérdida visible.
- **Tus puntos de sesión se muestran siempre**, sean cuales sean las opciones.
- Cuando hay optimizaciones activas, un mensaje te lo recuerda al abrir el mapa: una visualización aligerada no es un error.
- **Aligerar el mapa girado (mapas grandes)** (mismo grupo, fuera de ULTRA, marcada por defecto): en un mapa grande, mientras giras el mapa con dos dedos, solo se dibujan los puntos y trazados de la pantalla, lo que evita que el teléfono se quede sin memoria; todo vuelve cuando el mapa apunta de nuevo al norte. Los puntos siguen siendo táctiles. Desmárcala si prefieres verlo todo al girar.
- En un mapa multinivel, **🏗️ Mostrar todos los niveles al iniciar** (⚙️ Ajustes → **Pantalla**, fuera de ULTRA, marcada por defecto) puede desmarcarse para abrir solo los niveles -1, 0 y +1.

#### 📱 En el móvil

- En iPhone, la app **instalada en la pantalla de inicio** aguanta mejor los mapas grandes que Safari; Android Chrome suele ser más tolerante que iOS.
- iOS puede cerrar la app sin avisar para recuperar memoria; la app te lo indica al reiniciarse. Durante un trabajo intenso de anotación, **exporta tu sesión** (📤 Exportar) cada cuarto de hora.
- Para diagnosticar un fallo, ver **🐛 Registros detallados** más abajo.

#### ✅ En resumen

- Imagen en **JPEG con calidad 85**, 8000 px de lado como máximo.
- Una o dos capas de imagen como máximo.
- Red grande: galerías **dibujadas en la imagen**, capa de trazados oculta para el itinerario.
- Puntos repartidos en unas pocas capas de datos.
- Mapa grande: **convertido a teselas V2**; dispositivo modesto: **🚀 ULTRA**.

### 📊 Editor de datos del mapa

el botón **📊 Editor de datos** de la barra izquierda (justo bajo Exportar) en el mapa, o **📊 Editor de datos** en la pantalla de inicio, abre una tabla para **ver, modificar y exportar** los puntos, trazados, zonas y estructuras de un mapa.

#### 📂 Abrir

- **🗺️ Mapa actual**: las capas de datos del mapa abierto (no aparece desde la pantalla de inicio, donde no hay ningún mapa cargado).
- **📦 Importar un ZIP**: las capas de un mapa completo.
- **📄 Importar un archivo JSON**: un archivo de datos o de sesión.
- **🔄 Convertir sesión ↔ capas**: transforma tu sesión en **capa de datos** para integrarla en un mapa (ver «🏗️ Crear o modificar un mapa»). Misma elección por categoría y por icono; granularidad **Básico** (un archivo por categoría) o **Fino** (un archivo por tipo). El tracker nunca se convierte: una deriva fijada en un mapa engañaría a sus futuros usuarios. También existe el sentido contrario: **Data layer a sesión** convierte una capa en un archivo de sesión para importar. Para corregir una capa del mapa abierto, basta **🔄 Modificar** en su línea de **≡ Filtros**.
- **🔗 Fusionar capas**: reúne varias capas de datos (`.json` o `.zip`, de varias sesiones) en un solo juego por categoría. Una vista previa da los totales y señala los identificadores de puntos duplicados (se conservan tal cual).
- **🔁 Recalar datos sobre otro escaneo**: pasa tus archivos de datos de un escaneo a otro escaneo del mismo mapa (recortado, más grande, más pequeño). **Abre primero el mapa de destino** y elige tus archivos `.json`:
  - **Por nombres e identificadores** (lo más seguro, elegido por defecto): si las dos versiones salen del mismo Generador, los objetos que conservan el mismo identificador interno sirven primero de referencias (puntos, y vértices de trazados, zonas y estructuras que conservan su número de vértices); luego los puntos con el mismo nombre en tus archivos y en el mapa abierto sirven de referencias (se ignoran mayúsculas, acentos y puntuación; nombres únicos de al menos 4 caracteres). La app calcula la escala, la rotación y el desplazamiento, descarta los homónimos que no encajan e indica la calidad («73 referencias, desviación mediana 0 px, 90 % por debajo de 1 px»). Las referencias salen primero de las **capas del plano** (los datos del ZIP); tu sesión solo se usa si las capas dan menos de tres, y sus objetos que siguen en la misma posición que en tu archivo (una copia sin convertir, importada antes) se ignoran. El aviso dice de dónde vienen las referencias, con la escala y la rotación encontradas. Si la mayoría de las referencias están en la misma posición que en tu archivo, la app te avisa (archivo ya en este marco, o copia sin convertir) y propone descartarlas. Si el escaneo está estirado, propone una transformación afín.
  - **Referencias pulsadas** (cuando los nombres no bastan): elige un punto de tu archivo en la lista y pulsa su posición en el mapa; al menos tres referencias, alejadas entre sí. Se muestra la desviación de cada una: un mal clic aparece en rojo y queda fuera del cálculo.
  - **Resoluciones** (último recurso): solo si los dos escaneos tienen exactamente el mismo encuadre. Si sus proporciones difieren en más de un 2 %, la app se niega: hacen falta nombres o referencias.
  - **👁️ Vista previa en el mapa**: tus datos recalados se dibujan en discontinuo sobre el mapa antes de descargar; la vista previa desaparece al cerrar la herramienta. Luego obtienes archivos `_conv.json`.
  - Desde la pantalla de inicio (ningún mapa abierto), solo están disponibles las resoluciones y las referencias escritas a mano. Los enlaces entre mapas, la georreferenciación y la escala hay que rehacerlos en el mapa nuevo.
- **Regenerar en alta resolución** (mapa abierto): tu mapa calcado sobre un escaneo de baja resolución se convierte en un **nuevo mapa** dos, tres o cuatro veces más grande, sobre el que seguir dibujando; el mapa abierto no cambia. Elige la ampliación (se muestra el tamaño final; una ampliación que tu dispositivo no puede dibujar aparece en gris, con el motivo — un ordenador llega más lejos que un teléfono; por encima de 16,8 Mpx se marca el teselado V2 para que el mapa se abra en un teléfono) y luego el fondo de la nueva imagen: **liso** (un color) o **renderizado de los datos** (trazados, zonas y estructuras pintados en la imagen, sin los iconos). En ambos casos tus datos quedan encima y editables. **Conservar el escaneo antiguo como capa de imagen** lo pone debajo, a la misma escala, con su transparencia ajustable en los Filtros; **Incluir los objetos de la sesión** se lleva también lo que dibujaste o modificaste sin haberlo pasado aún al mapa. Todo se escala: puntos, trazados, zonas, estructuras, puntos precisos, calibración GPS, escala, inicio del tracker. El Generador se abre ya rellenado, con el nombre «(HD)» (editable): revisa, genera y luego **Descargar** o **Añadir a mis mapas y abrirlo**. Las fotos y los enlaces siguen; tus favoritos, tu sesión y los ajustes se quedan en el mapa original. El mapa original debe estar guardado en el dispositivo (si no, ábrelo desde su archivo ZIP).
- **Recalar una parte del mapa** (mapa abierto y georreferenciado): para un mapa que une dos redes con un enlace erróneo en la imagen, cuando una sola georreferenciación no puede ajustar las dos mitades. **Antes de nada, georreferencia el mapa solo sobre la red que está bien** (Ajustes del mapa, Georreferenciación); sin georreferenciación, la tarjeta aparece en gris. Luego: **Trazar el contorno del sector** que desplazar (toca el mapa vértice a vértice, **Terminar**); **Añadir una referencia**: toca dónde está hoy en el mapa y escribe su verdadera posición GPS («lat, lon» en decimal, o en grados minutos segundos con N, S, E, O). Dos referencias bastan; con tres o más se muestra en metros la desviación restante de cada una. El sector se **desplaza y gira, nunca se agranda ni se encoge**. Los vértices dentro del contorno se mueven, los de fuera se quedan: una galería a caballo se estira y sigue conectada, la retocas después con la herramienta Trazados o Frente. Se mueven los puntos, trazados, zonas y estructuras de tu sesión, también en los niveles ocultos (la ventana dice cuántos); los de una capa del mapa solo tras «Pasar estas capas a modificación»; si no, al aplicar, una confirmación dice cuántos se quedarán en su sitio. **Vista previa** muestra el resultado en discontinuo, **Aplicar** lo escribe en su sitio y Deshacer (Ctrl+Z) lo devuelve todo de una vez. La imagen de fondo no se mueve.
- **🔗 Empalmes por revisar** (mapa abierto): enumera los lugares donde dos trazados de la red no se tocan, hasta 6 m de separación en un mismo nivel, cuando unirlos juntaría dos partes de la red hoy separadas (la más corta por par de partes). Toca una línea: la ventana se pliega, el mapa muestra el lugar (los dos puntos rodeados) y una banda abajo te lleva de uno a otro (**◀ Anterior · 3 / 12 · Siguiente ▶**). **🔗 Empalmar** pega el vértice sobre el otro trazado, que gana ahí un vértice: el cruce es exacto, el itinerario y la vista 3D lo siguen, y **Ctrl+Z** lo deshace. Un trazado de una capa de datos del mapa pasa primero a modificación (misma pregunta que **🔄 Modificar**). **Ignorar** guarda en este mapa una separación voluntaria (un muro, una galería tapiada): no vuelve, salvo si redibujas el lugar; **Volver a mostrar los ignorados (N)** los devuelve todos.
- **Revisar el mapa** (mapa abierto): enumera los errores de datos que engañan al itinerario y a la salida de emergencia, ordenados por gravedad y luego por control: un **trazado cortado por una zona inaccesible o un muro (línea)** (con la longitud dentro de la zona; «en el borde» cuando solo entra unos centímetros, suele ser un dibujo que rehacer), un **paso entre niveles** (escalera, pozo) **sin empalme validado** en uno de sus niveles, o cuyo empalme ya no toca ninguna galería, un **trazado de unión** que une un nivel consigo mismo o cuyo extremo no toca ninguna galería. En **Por revisar**, un **suelo rebajado que desemboca sin trazado de unión** (el itinerario no pasa por ahí: la burbuja de la zona propone un enlace) y un **trazado que atraviesa una zona colmatada o derrumbada**: no es un error (el itinerario la evita si puede, si no pasa por ella), pero confirma la galería o corrige la zona. También en **Por revisar**: un **extremo de galería aislado por una zona inaccesible o un muro** (a pocos pasos de otra galería, pero el obstáculo está entre ambas: el itinerario se detiene ahí; **Galería clausurada** si es intencionado), **objetos duplicados** (mismo tipo, mismo nivel, misma forma al centímetro; «idénticos» cuando nada más los distingue, como un pilar detectado dos veces), un **hueco entre dos galerías** que no se tocan (los Empalmes por revisar: **Empalmar** en la banda; ahí, **Visto, normal** equivale a **Ignorar**), una **zona o un pilar cuyo contorno se corta** o que no tiene superficie, un **objeto en un nivel desconocido** (ausente del selector de niveles, o nivel ilegible tras una importación). En **Para información**: **niveles entrelazados** (una separación negativa entre dos niveles, con los niveles y la separación: querida, o a corregir en los ajustes del plano), un **nivel inundado** (lo que el itinerario descarta: galerías y POI del nivel, pasos entre niveles que llegan a él o lo atraviesan), un **objeto fuera de la imagen** del mapa, un **tipo ausente de la leyenda** (color de reserva), **vértices duplicados**. Los **enlaces hacia un mapa ausente** del dispositivo no se enumeran: el pie de la ventana los cuenta y **Ver los enlaces** abre el gestor de enlaces. Toca una línea: el mapa va al nivel correcto, muestra el lugar (el objeto resaltado, el obstáculo rodeado) y abre la ficha; la banda inferior pasa de uno a otro (**Anterior** · 1 / 4 · **Siguiente**), **Ficha del obstáculo** abre la de la zona o el muro (**Ficha del otro ejemplar** para un objeto duplicado). **Visto, normal** recuerda un caso voluntario en este dispositivo, para este mapa: no vuelve, aunque modifiques el objeto; **Vistos, normales (N)** los enumera, **Restablecer** devuelve uno. Para una galería **clausurada a propósito** (trazado cortado por una zona inaccesible o un muro), toca mejor **Galería clausurada**: queda escrito en la zona o el muro y viaja con el mapa (sincronización, exportaciones, otros dispositivos); la revisión ya no la señala, el itinerario sigue sin pasar; **Galerías clausuradas (N)**, al pie de la lista, las muestra y **Quitar** devuelve una. Cuando la corrección es segura, se hace en un gesto desde la banda: **Conservar un ejemplar** (objetos duplicados idénticos en todo; queda el más antiguo), **Eliminar el contorno** (contorno sin superficie; el que se corta queda para corregir a mano), **Quitar los vértices duplicados**. En la lista, un botón hace todo un control de una vez (**Conservar un ejemplar de cada uno (N)**…). Una eliminación pide confirmación con el número de objetos; un solo **Ctrl+Z** (⏪) deshace todo el gesto. Un objeto de una capa pasa primero a tu sesión (misma pregunta que **🔄 Modificar**); cuando uno de los ejemplares está dibujado aquí y el otro viene de una capa, se va el de tu sesión y la capa queda tal cual (la banda lo dice). Una capa de solo lectura o un mapa abierto en solo lectura nunca se corrigen (la banda dice por qué). En un mapa compartido por una instalación, la eliminación deja una marca que llega a los demás dispositivos, y la instalación puede rechazarla (más allá de cierto número de objetos de otros miembros sin el derecho «gestionar»): un mensaje lo dice, no se elimina nada. Al dibujar, un mensaje también te avisa cuando un trazado que colocas (o una zona inaccesible, un muro) corta una galería. **Al abrir el mapa**, una vez asentada la pantalla, la app busca sola los problemas **bloqueantes**: su número aparece como pastilla en el botón **📊 Editor de datos** de la barra izquierda y en **Revisar el mapa**, y un mensaje te avisa **una vez**; no vuelve mientras ese número no cambie (los casos **Visto, normal** no cuentan). Nada cuando no hay ninguno; durante una urgencia (🚨, Modo Rescate) o en un mapa de solo lectura, solo la pastilla. El **Generador** hace la misma búsqueda en el mapa que acaba de producir y te avisa si encuentra alguno; cuando el mapa actualizado se vuelve a abrir, el mensaje no se repite (la pastilla sí).
- **Detectar pilares y frentes** (mapa abierto): la misma herramienta que el botón del grupo 🏛️ Estructuras, descrita en la sección Estructuras.
- **Detectar galerías** (mapa abierto): la misma herramienta que el botón del grupo 🛣️ Trazados, descrita en la sección Trazar vías.
- **🧹 Desduplicar los datos**: elimina los vértices idénticos consecutivos de trazados, zonas, estructuras y medidas, invisibles pero que hacen más pesados los archivos. Obtienes un archivo `_dedup.json` y el recuento de lo eliminado; los puntos nunca se tocan.

Si la fuente contiene varios conjuntos de datos, un selector te deja elegir.

#### ✏️ Modificar

- **Haz clic en una celda** para modificarla (salvo el identificador). **Tab**: celda siguiente · **Intro**: fila siguiente · **Esc**: cancelar.
- Una coordenada fuera del mapa se pone en **rojo**.
- La celda **Tags** abre un selector con vista previa de los iconos; puedes crear un tag desde ahí.
- En trazados, zonas y estructuras se pueden modificar la **nota**, el **tipo** y el **nivel**, pero no la **geometría**: vuelve a dibujarla en el mapa. Un tipo ausente de la leyenda se pone en **rojo**.
- En un mapa **multinivel**, la columna **level** siempre está (0 si el objeto aún no tiene nivel) y se elige en una lista de los niveles del mapa.
- En los puntos: búsqueda en todas las columnas, orden con clic en el encabezado, selección múltiple (casilla + Mayús+clic), **+ Añadir fila**, **📋 Duplicar**, **🗑️ Eliminar**, **📍 Ver en el mapa**.

#### 💾 Guardar

| Lo que editas | **💾 Guardar** |
|---|---|
| **Datos del mapa** | Descarga el archivo `.json` modificado. Para aplicarlo, vuelve a importarlo en el **Generador**: el editor nunca cambia el mapa mostrado. |
| **Tu sesión** | Descarga el archivo, o lo aplica al momento con **✏️ Aplicar a la sesión actual** (puntos, trazados, zonas y estructuras): solo se aplican las celdas que has modificado, una fila no tocada no cambia nada aunque el archivo sea antiguo; un cambio de tipo o de nivel funciona como desde la ficha del objeto; una fila quitada de la tabla se elimina de la sesión; un objeto eliminado desde la exportación no se vuelve a crear, salvo si has modificado su fila. Un tipo ausente de la leyenda se rechaza, con el número de la fila. **⏪** deshace toda la operación de una vez. En un mapa compartido por una instalación, quitar objetos exige el permiso de eliminarlos para todos, y una confirmación. |

Si cierras con cambios sin guardar, la app te propone guardar, salir sin guardar o seguir editando.

### 🖥️ Alojar la app en tu servidor

Para instalar MyKTAMap en tu propia máquina (PC, Raspberry Pi, NAS, servidor de un club) y servirla en tu red local.

#### 🐳 Con Docker

```bash
docker run -d --name myktamap -p 8443:8443 ghcr.io/karmakta91/myktamap:latest
```

Abre después **`https://localhost:8443/`**. El navegador avisa de un **certificado no reconocido** (la imagen genera uno al arrancar): acéptalo mediante **«Configuración avanzada» → «Continuar»**, y luego recarga la página para que la app funcione sin conexión.

Si el puerto `8443` ya está ocupado en tu máquina, cambia la parte izquierda: `-p 9443:8443`. Las actualizaciones no son automáticas: tú decides cuándo descargar la nueva imagen.

La imagen sirve exactamente la misma app que el sitio oficial, desde tu propio equipo; no se envía nada a ningún otro sitio.

> 📖 Instalar Docker, conservar tus mapas entre reinicios, usar tu propio certificado o un nombre de dominio local, actualizar, resolver los errores habituales: todo está en la guía **[`docs/applications/DOCKER_INSTALL.md`](DOCKER_INSTALL.md)**.

#### 🗂️ Ofrecer los mapas del servidor

Si tu servidor aloja mapas en `data/` (por ejemplo `data/test1/`, `data/test2/`), un archivo `data/index.json` hace que aparezcan automáticamente en **Mis mapas**, marcados como «descubierto», listos para cargarse con un clic:

```json
{
  "plans": [
    { "id": "test1", "path": "data/test1", "name": "Plan Test 1", "version": "V1" },
    { "id": "test2", "path": "data/test2", "name": "Plan Test 2", "version": "V1" }
  ]
}
```

La forma corta `{ "plans": ["test1", "test2"] }` también funciona; la forma detallada muestra los nombres de inmediato.

Más sencillo aún: deja el ZIP del mapa tal cual (sin descomprimirlo) y decláralo con `"zip"` en lugar de `"path"`, por ejemplo `{ "id": "test3", "zip": "data/test3.zip", "name": "Mapa de prueba 3" }`. La app lo descarga al abrirlo, lo guarda en el dispositivo para usarlo sin conexión (según **Memorizar el mapa en la app**) y solo vuelve a descargarlo si ha cambiado. En la fila del mapa, 💾 lo guarda sin abrirlo y ✅ indica que está guardado y al día.

> 📖 Subtítulo de tu instancia, etiquetas de mapas, contraseña de acceso propia, modo «consulta» (importación y Generador ocultos), enlaces entre mapas: la página `confadmin.html` de tu instancia fabrica este archivo por ti — instrucciones en la guía **[Alojar una instancia con sus mapas](SELFHOST.md)** (en francés).

### 💼 Edición pro

La edición pro la instala **la persona que gestiona tu instalación**: coloca la licencia en el servidor, no tienes nada que hacer. Tu perfil muestra entonces ✓ Edición pro activa, y la pantalla de arranque «Edición profesional». La aplicación ya no propone importar una licencia por tu cuenta: una licencia importada en un dispositivo no activaba ninguna función pro.

Una licencia está **firmada por el autor** y se emite para una dirección y un periodo. Si caduca, o si el servidor la rechaza, la aplicación **permanece cerrada** en la pantalla «Licencia de la instalación no válida», nunca reabierta en modo comunitario: avisa a la persona que gestiona la instalación (el enlace **💼 Descubrir o renovar la licencia pro** de esta pantalla presenta la licencia). Lo que se guarda en el dispositivo no se borra.

> ⚖️ La licencia es **nominativa**: compartirla con un tercero no autorizado infringe el contrato firmado con el autor.
### 🛡️ Mapas revocados

Cuando un mapa se ha difundido fuera de su grupo de confianza (foro, red social pública…), su autor puede **revocarlo**: la app se niega entonces a abrirlo, para todo el mundo.

- **Al importar un mapa revocado**, aparece una ventana roja **⛔ Mapa revocado** con el motivo y la fecha. El mapa no se abre: pulsa **Entendido, eliminar este mapa** para quitarlo de tu lista.
- **Si un mapa que ya está en tu lista se revoca más tarde**, la app lo retira en el siguiente inicio y una ventana naranja te lo indica (nombre, motivo, fecha); pulsa **Entendido**.

No hay nada más que hacer.

> 🔒 La app descarga la lista pública de mapas revocados y la compara **en tu dispositivo**: nadie sabe qué mapas tienes. Sin conexión, se aplica la última lista conocida.

### 🐛 Registros detallados

En **⚙️ Configuración** de la pantalla de inicio → **🛠️ Modo Desarrollador** (sin contraseña: una confirmación explica lo que hace), **🐛 Registros detallados** añade información en la consola del navegador (sensores del tracker, corte de la imagen). Útil para informar de un problema. Desactivado por defecto.

**Para enviar tus registros** a quien te ayuda: **⚙️ Configuración** → **🛠️ Modo Desarrollador** → activa **🐛 Registros detallados**, repite lo que falla, luego **Mostrar los registros** → **Copiar** o **Exportar (.txt)**, y pega el texto en tu mensaje o adjunta el archivo. La ventana guarda las 300 últimas líneas, incluso tras un cierre inesperado. Reléelas antes de enviarlas: pueden citar nombres de mapas o de archivos.

**Página que se congela** (ya no responde ningún toque, clic ni tecla): con los registros detallados activados, la app anota cada segundo si sigue respondiendo y lo que has tocado (sin nombre de mapa). Recarga la página y luego **Exportar (.txt)**: el archivo incluye este registro de las tres últimas sesiones.

**Imágenes por segundo en 3D**, en el mismo lugar: una pequeña línea arriba a la izquierda de la vista 3D da la fluidez (imágenes por segundo) y la nitidez del dibujo, que la app baja por sí sola cuando el dispositivo no da abasto. Útil si la vista va a tirones. Desactivado por defecto. Debajo, el botón **Medir el 3D**: camina un minuto en la vista, tócalo, espera menos de un minuto sin tocar nada y luego **Copiar el informe** para enviarlo a quien te ayuda. Dice lo que cuesta cada ajuste en tu dispositivo; no contiene ni tu plano ni tu posición, y tus ajustes se restablecen después.

El modo desarrollador contiene también **🔧 Ver el estado de la caché (Service Worker)**: el detalle, archivo por archivo, de lo que resume la pastilla sin conexión.

### 📖 Toda la documentación en línea

Esta guía, y todo lo que la rodea, también se puede leer en **[doc.myktamap.fr](https://doc.myktamap.fr/)** (sobre todo en francés): instalar tu propia copia (con o sin Docker), entender lo que la aplicación envía por la red, la seguridad y las claves de la edición pro, y cómo se comprueba cada versión antes de llegar a ti.

---

*MyKTAMap — Guía de usuario*
*Estos lugares son frágiles. La discreción es una forma de respeto.*
