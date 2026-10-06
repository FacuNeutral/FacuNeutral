# Especificación del escenario modular low-poly en Three.js

## 1. Generación del terreno

### Recursos existentes y prioridad visual

Las rutas de recursos de esta especificación son relativas a la raíz del repositorio. Los PNG de mapas y objetos son referencias para reconstruir geometría, no modelos 3D. Las texturas son imágenes de material; su repetición sin costuras debe comprobarse antes de usarlas en el terreno.

| Recurso existente | Uso en la generación |
| --- | --- |
| `nuevos estilo de terreno/terreno modular/01_mapa_cuadriculado_sin_arboles.png` | Referencia principal de la superficie: cuadrícula, silueta, recorrido del río, caminos, terrazas y caras exteriores. |
| `nuevos estilo de terreno/terreno modular/02_mapa_con_todos_los_assets.png` | Referencia principal de composición y ubicación relativa de objetos. Excluir la casa/gallinero de la reconstrucción y conservar su zona de suelo. |
| `nuevos estilo de terreno/01_terreno.png` | Dos vistas de apoyo para interpretar profundidad, elevaciones y lados ocultos del paisaje. |
| `nuevos estilo de terreno/terreno modular/03_tiles_superficies_y_caminos.png` | Familias de suelo y transiciones de caminos sobre tiles cuadrados. |
| `nuevos estilo de terreno/terreno modular/04_tiles_rio_y_orillas.png` | Agua, cauce, orillas rectas, giros, entrantes y salientes dentro de la cuadrícula. |
| `nuevos estilo de terreno/terreno modular/05_tiles_bordes_desniveles.png` | Bordes exteriores, esquinas, paredes de roca, terrazas y pendientes. |
| `canvas/assets/reference-render/objetcs/templetes/02-ground-tiles.png` | Referencia original de proporción y construcción de los cuatro suelos existentes. |

Conservar la paleta verde lima/oliva, arena cálida, roca gris facetada y agua azul. La cuadrícula debe seguir siendo visible de forma sutil. Resolver el volumen con caras planas, cortes, biseles pequeños y variación de color; el detalle no debe convertirse en una superficie fotorealista ni suavizada.

### Base existente que debe ampliarse

Las rutas de implementación siguientes parten de `canvas/src/application/canvas/`.

| Recurso de código existente | Función y adaptación |
| --- | --- |
| `scene/terrain/terrain.types.ts` | Conservar `TILE_SIZE = 1.5`, `MAX_TILES = 40`, `HEIGHT_STEP = 0.5`, `CAP_HEIGHT = 0.3`, `TILE_DEPTH = 0.6` y el rango de separación vigente. Los materiales actuales son `grass`, `dirt`, `stone`, `soil`. |
| `scene/terrain/Terrain.tsx` | Ampliar sus lotes de columnas, tapas y variantes para admitir perfiles de borde, transiciones y agua. Mantener sus props actuales y su comportamiento cuando no exista configuración nueva. |
| `scene/terrain/groundGeometry.ts` | Aprovechar las tapas ya astilladas, columnas y surcos; añadir geometrías compatibles por perfil y orientación, sin deformaciones aleatorias independientes en bordes compartidos. |
| `scene/terrain/groundTextures.ts` | Conservar las texturas procedurales y sus cuatro variantes como alternativa existente; incorporar los materiales de referencia como opción del nuevo escenario. |
| `scene/terrain/terrainHeight.ts` | Mantener `flat`, `mountains`, `ridges` y sus semillas. Para replicar este mapa usar alturas explícitas por celda, sin sustituir su topografía por ruido. |
| `scene/EditorScene.tsx` | Ya resuelve `heightAt`, tipos por celda, pintura y posición de objetos. Centralizar la consulta de superficie para que terreno, apoyo, pincel y selección usen el mismo resultado. |
| `data/scenarioSchema.ts` | Ya guarda `terrainCells` con claves `ix,iz` y campos opcionales `type` y `height`. Extenderlo de forma aditiva para datos modulares; no guardar campos que el esquema descarte al validar. |
| `scene/config/mainScene.ts` | Reutilizar `gridEdge`, la convención de límites y la distribución izquierda/derecha. `MAIN_TERRAIN_TILES = 27` es una base existente para interpretar el mapa. |

Mantener el único viewport de `core/CanvasViewport.tsx`, las escenas normal y sandbox y el recorrido actual de composición mediante `MainScene.tsx` y `EditorScene.tsx`. Las nuevas opciones deben tener valores predeterminados equivalentes a los existentes. La base persistida usa versión `1` y exactamente cinco IDs de escenario; incorporar el mapa como configuración de un escenario permitido, sin agregar un sexto ID ni sobrescribir documentos guardados de forma automática. Las extensiones deben conservar carga, guardado, edición y deshacer/rehacer a través de los recursos existentes en `canvas/src/zustand/editor/`.

### Contrato de cada tile cuadrado

- Cada celda ocupa `TILE_SIZE × TILE_SIZE` en XZ. Su centro es `(ix * TILE_SIZE, iz * TILE_SIZE)` y la celda `(0,0)` permanece en el origen. Y es el eje vertical.
- Mantener una celda lógica cuadrada incluso cuando su superficie visible forme una orilla curva facetada, una esquina en L, un escalón o una rampa. Un entrante de roca no cambia el tamaño lógico ni el anclaje de la celda.
- Separar material superior, altura de apoyo, perfil geométrico, orientación, variante y caras expuestas. Un camino mixto o una orilla no se representa como un nuevo objeto decorativo que tapa el suelo.
- Para la silueta irregular, permitir celdas explícitamente ausentes; la ausencia de configuración debe seguir significando terreno existente, no un hueco. Una celda ausente no admite apoyo ni pintura como si fuera suelo sólido.
- Calcular los cuatro vecinos para decidir qué caras laterales mostrar. Una cara interior a la misma altura se oculta; un desnivel expone solamente el tramo necesario. Cerrar el fondo y las esquinas exteriores visibles.
- Compartir alturas y puntos de conexión entre tiles contiguos. El detalle de los cantos debe depender del borde compartido y de una semilla estable, evitando grietas, solapes y variaciones al volver a cargar.
- Usar giros de 90° para reutilizar perfiles. Mantener el límite actual de `gap`; las juntas decorativas no deben romper la continuidad del agua ni el apoyo de los objetos.
- Agrupar tiles por geometría/perfil, material y variante mediante instancias, como hace `Terrain.tsx`. Cada celda conserva una identidad estable para interpretar su selección y edición.

Los datos adicionales necesarios son: presencia de celda, perfil, orientación, combinación de superficies, conexiones de camino/río, nivel de agua y variante estable. Su representación debe ampliar los tipos y el esquema existentes; estos datos todavía no están implementados.

### Familias de geometría a reconstruir

| Familia | Variantes necesarias | Referencia |
| --- | --- | --- |
| Suelos | Césped, arena de camino, arena de corral, pavimento claro y tierra cultivada con surcos. Camino y corral pueden compartir `dirt` con estilos diferentes. | `03_tiles_superficies_y_caminos.png` |
| Transiciones | Césped/arena recta, esquina convexa, esquina cóncava, franja de camino, giro, T, cruce y final. Conectar las entradas en posiciones constantes sobre el borde de la celda. | `03_tiles_superficies_y_caminos.png` |
| Río | Agua completa, fondo somero, canal recto y canal en giro. Mantener ancho de entrada y nivel compatibles entre vecinos. | `04_tiles_rio_y_orillas.png` |
| Orillas | Césped/agua y roca/agua; recta, convexa y cóncava; península y salida del cauce por el borde del mapa. | `04_tiles_rio_y_orillas.png` |
| Bordes de tierra | Cara exterior recta, esquina exterior y entrante, con tapa de césped y tierra marrón expuesta. | `05_tiles_bordes_desniveles.png` |
| Desniveles de roca | Pared recta, esquina exterior e interior, alturas de uno o varios pasos, bloque de meseta, escalón y pendiente. | `05_tiles_bordes_desniveles.png` |

Los cantos rocosos integrados en una pared pertenecen al tile. Las piedras sueltas y los grupos de vegetación pertenecen a objetos independientes. Desactivar las piedras automáticas del terreno donde dupliquen piedras colocadas mediante el catálogo de objetos.

### Texturas existentes y aplicación

Todas las imágenes siguientes están en `nuevos estilo de terreno/texturas terreno/` y tienen resolución de `1254 × 1254`.

| Archivo | Superficie |
| --- | --- |
| `01_cesped.png` | Tapa de césped y porción verde de tiles mixtos. |
| `02_tierra_camino.png` | Arena de caminos y porción arenosa de transiciones. |
| `03_tierra_corral.png` | Claro arenoso del recinto izquierdo. |
| `04_tierra_cultivada.png` | Tierra de plantación; orientar el patrón con los surcos geométricos. |
| `05_piedra_acantilado.png` | Caras de roca de terrazas y orillas. Complementa el relieve geométrico. |
| `06_tierra_lateral.png` | Columnas y caras exteriores de tierra, sin estirar el patrón en columnas altas. |
| `07_agua_rio.png` | Color y facetas de la superficie del agua; no contiene una simulación. |
| `08_piedra_camino.png` | Pavimento claro del tipo `stone`. |

Cargar una vez y compartir materiales/texturas. Usar resolución de URL compatible con Vite, registrando recursos en el mecanismo de assets de la arquitectura cuando se incorporen al runtime. Los archivos actuales fuera del paquete `canvas` son fuentes: su ubicación no implica que ya estén publicados por Vite. Comprobar UV y repetición; si un borde no coincide, conservar la alternativa procedural existente o preparar el recurso antes de activarlo. No confundir colores pintados en una textura con relieve real. No existen mapas de normales, roughness ni modelos GLB de estos nuevos tiles.

### Agua y superficie de apoyo

Construir el cauce como fondo y paredes sólidos más una superficie de agua separada dentro de cada celda. El nivel del agua debe ser común al tramo conectado y permanecer por debajo de las orillas. Usar una oscilación visual pequeña y desplazamiento de UV o facetas mediante tiempo compartido; evaluar la animación en coordenadas de mundo para que no reinicie en cada tile. Se requiere una simulación visual ligera de corriente/ondas, no dinámica de fluidos.

La animación se actualiza con delta/uniformes dentro del renderizado, sin guardar frames en el estado React ni modificar el documento del escenario. Su desplazamiento máximo no atraviesa las orillas. Las piezas de agua se agrupan por material compatible.

La consulta de apoyo distingue suelo, pendiente, fondo del río, agua y celda ausente. El agua no soporta automáticamente árboles, vallas o bancos. El puente se apoya en ambos extremos y añade una superficie transitable propia; los nenúfares siguen el nivel del agua. Conservar la semántica actual de `position[1]` como desplazamiento local respecto al apoyo y sumar ese apoyo una sola vez. El cálculo actual en `EditorScene.tsx` usa la celda del centro; ampliar la resolución para piezas con varios puntos de contacto. `shared/groundSupport.ts` ya interpreta contactos, pero consulta únicamente el relieve procedural: adaptarlo a la consulta del escenario antes de usarlo para este mapa.

### Reconstrucción de la distribución

Usar la imagen cuadriculada para trazar primero la máscara de celdas, los materiales y las alturas; luego las conexiones del río/caminos y las caras exteriores. No deducir posiciones XZ directamente de píxeles sin corregir la proyección isométrica. Registrar el resultado como datos explícitos en `scene/config/` y celdas del escenario, con semilla estable solamente para variaciones pequeñas.

Orientación de trabajo: X negativo corresponde al recinto izquierdo, X positivo al jardín, Z negativo al fondo elevado y Z positivo al frente del mapa. Fijar una cámara de comparación que presente esos lados como en la referencia.

Las siguientes bandas son una interpretación inicial sobre una cuadrícula de 27 × 27 (`ix,iz` entre `-13` y `13`), no coordenadas extraídas ni verificadas de la imagen. Ajustarlas al registrar la referencia, conservando el orden espacial y la silueta.

| Región | Banda inicial de celdas | Generación |
| --- | --- | --- |
| Claro izquierdo | X `-8..-1`, Z `-4..6` | Arena de corral y perímetro de césped. Conservar vacío el espacio de la casa excluida. |
| Jardín derecho | X `1..12`, Z `-4..6` | Césped y camino interior; mismo nivel de apoyo que el claro. |
| Fondo elevado | Z `-13..-8`, especialmente X `3..13` | Meseta y terrazas con caras de roca mirando al centro. |
| Río lateral | X `-12..-10`, Z `-7..7` | Canal con orillas, ensanchamientos y transiciones. |
| Río frontal | Z `9..11`, X `-11..7` | Continuación conectada del río lateral y salida en el borde. |
| Caminos | Desde el claro hacia el jardín y desde el puente hacia el centro | Trazado sobre celdas y transiciones, sin cubrir el cauce con suelo. |
| Perímetro | Celdas exteriores según la máscara trazada | Bordes escalonados, esquinas y entrantes; no completar la silueta como un cuadrado macizo. |

Para este escenario se puede elevar el terreno principal a `1.0`, usar fondo de cauce a `0.0`, agua a `0.2` y terrazas a `1.5`, `2.0` y `2.5` unidades como punto de partida. Son alturas propuestas que deben ajustarse a las imágenes; los escenarios anteriores mantienen sus alturas actuales.

## 2. Generación de objetos

### Recursos existentes, piezas independientes y reutilización

Los PNG siguientes están en `nuevos estilo de terreno/`. Cada lámina orienta la forma, materiales y vistas del objeto; las variantes deben reconstruirse como geometrías independientes, con origen local y sin posición del mapa incrustada en el modelo. Excluir la casa/gallinero y su lámina del catálogo de esta implementación.

| Referencia existente | Objetos a generar por separado | Relación con código existente |
| --- | --- | --- |
| `02_arboles.png` | Árbol de copa facetada pequeño, mediano y alto; tronco, ramas y raíces. | Ampliar `objects/environmental/tree/Tree.tsx` y `treeModel.ts`; preservar variantes actuales `apple` y `peach`. |
| `03_pinos.png` | Pinos de tres tamaños, con capas de follaje y tronco independiente. | Nueva familia ambiental siguiendo el contrato de árboles y vegetación. No existe un pino registrado actualmente. |
| `04_piedras.png` | Roca individual, grupo de rocas y piedras pequeñas, con o sin musgo. | Reutilizar `objects/environmental/rock/Rock.tsx`, `rockModel.ts` y las variantes `plain`/`moss`; ampliar siluetas. |
| `05_puente.png` | Puente de tablas, soportes, postes y cuerdas; pieza ensamblada independiente. | Nueva pieza en `objects/primary/`; dimensiones y contactos compatibles con el río modular. |
| `06_girasoles.png` | Girasol individual y grupo de tres; pétalos, centro, tallo y hojas. | Nueva familia ambiental compatible con `shared/VegetationInstances.tsx`. |
| `07_flores.png` | Grupos de flores blancas, rosas y amarillas con distintos tamaños. | Ampliar `objects/environmental/flowers/Flowers.tsx` y `flowersModel.ts`, manteniendo la pieza existente. |
| `08_arbustos.png` | Arbusto pequeño, grande y rastrero. | Nueva familia ambiental; compartir materiales y animación de vegetación. |
| `09_pastizales.png` | Mata corta, mata alta, pasto con espigas y grupo de pradera. | Nueva familia ambiental; raíz inmóvil y desplazamiento del follaje. |
| `10_plantas_acuaticas.png` | Juncos, totoras, pasto de ribera y nenúfares como piezas distintas. | Nuevas familias ambientales con apoyo de ribera o anclaje al nivel de agua. |
| `11_divisores_madera.png` | Tramo recto, esquina y puerta de madera. | Reutilizar `objects/primary/enclosure/Enclosure.tsx`, `enclosureModel.ts` y `fence`, `fence-corner`, `gate`. El tramo existente mide 3 unidades, equivalente a dos tiles. |
| `12_huertos.png` | Marco de bancal, tierra interior, zanahoria y cultivo de hojas; composición en bancal plantado. | Reutilizar plantas `round-leaf`/`long-leaf` de `objects/environmental/crops/`; crear marco y zanahoria como piezas propias. `nesting-box` no es un bancal equivalente. |
| `13_pozo.png` | Pozo con mampostería, soportes de madera, tejado, eje, cuerda y cubo. | Nueva pieza primaria; no sustituye ni altera `SupplySystem`. |
| `14_banco.png` | Banco de madera con asiento, respaldo, patas y refuerzos. | Nueva pieza primaria con volumen de selección propio. |
| `15_heno.png` | Fardo individual y composición de tres fardos. | Nueva pieza primaria; la variante de nido `straw` existente no representa estos fardos. |
| `16_cajas_comedero.png` | Caja abierta, bebedero rectangular y jardinera baja separados. | Reutilizar geometría compatible de `objects/primary/supply-system/supplyGeometry.ts` cuando corresponda; conservar el sistema de suministro actual como objeto independiente. |
| `17_carteles.png` | Poste con una flecha y poste con dos flechas, sin texto. | Nueva pieza primaria con variantes propias. |

Referencias originales de apoyo existentes: `canvas/assets/reference-render/objetcs/templetes/01-environment-elements.png`, `03-walls-and-fences.png` y `08-crops.png`. Utilizarlas para conservar la relación visual con las piezas actuales; las láminas nuevas gobiernan la mejora de detalle.

### Contrato de modelado y composición

- Mantener componentes y constructores en `objects/environmental/` o `objects/primary/`; la composición de bancales y otros conjuntos pertenece a `scene/assemblies/`. Una pieza no importa su ensamblaje padre.
- Construir cada objeto en origen local, Y arriba y pivote sobre su punto de apoyo. Aceptar ID, posición, giro, escala, variante, estado explícito y selección; mantener la ubicación en datos de escena.
- Aprovechar `shared/environmentModel.ts`, `shared/EnvironmentInstances.tsx`, `shared/VegetationInstances.tsx` y `objects/primary/primaryGeometry.ts`. Mantener geometrías/materiales compartidos e inmutables. Las funciones de pintura facetada existentes eliminan UV: no aplicarles texturas sin conservar o reconstruir esas UV.
- Instanciar repeticiones por modelo/material. Los objetos que requieran estados independientes pueden separar solamente las partes móviles. Conservar la animación de viento existente, con raíces y bases estructurales inmóviles.
- Registrar familias nuevas de forma coherente en `data/scenarioSchema.ts`, `scene/EditorScene.tsx`, `scene/config/sandboxVariants.ts`, `scene/config/sandboxSizing.ts`, `scene/config/editorPlacement.ts` y sus tipos/catálogos dependientes. Conservar todas las familias y variantes guardadas actualmente.
- Las posiciones del documento están en unidades de mundo y el giro se guarda en grados; los constructores/placements existentes utilizan `rotationY` en radianes. Convertir una sola vez al componer.
- Conservar `size`, límites actuales y cálculo de dimensiones reales. Las vallas se anclan a la retícula de bordes mediante la regla vigente de `snapPosition`; no se trasladan a centros de tile.
- Mantener el modo libre de objetos orgánicos y el comportamiento actual que permite solapes. Añadir reglas de apoyo de agua/celda ausente para el nuevo terreno sin introducir bloqueos de colisión globales.
- Presentar cada pieza y sus variantes en el sandbox existente antes de componer el mapa. Mantener iluminación y cámara comparables para leer proporción y facetas.

### Interpretación de ubicación sobre el mapa

La tabla siguiente usa la orientación y bandas iniciales de la parte 1. Los anclajes son propuestas de composición; confirmar su proyección contra `02_mapa_con_todos_los_assets.png` antes de fijarlos como colocaciones definitivas. Una imagen por sí sola no proporciona coordenadas exactas ni posiciones ocultas.

| Grupo | Ubicación y anclaje interpretados |
| --- | --- |
| Árboles de copa redonda | Fondo, lados del claro y recinto derecho; árbol dominante próximo a `(2,0)`, otros alrededor de `(6,-3)` y `(9,-1)`. Dejar abiertos los caminos y el claro izquierdo. |
| Pinos | Banda izquierda entre el claro y el río, aproximadamente X `-10..-8`, Z `-5..6`, y pequeños grupos sobre el fondo. |
| Rocas | Base de terrazas, bordes exteriores y ambas riberas. Grandes rocas en cambios de nivel; piedras pequeñas alrededor de vegetación. No duplicar la mampostería del tile. |
| Arbustos, flores y pastos | Grupos cerca de rocas, postes, caminos y perímetro; evitar una distribución uniforme. Mayor densidad en bordes y fondo, menor en el centro transitable. |
| Girasoles | Lado derecho del camino junto al jardín, aproximadamente X `10..12`, Z `2..5`; orientar flores hacia la vista de referencia. |
| Juncos y totoras | Línea de orilla, con raíces en suelo húmedo; repartir en grupos a ambos lados del río y fuera de los accesos del puente. |
| Nenúfares | Agua tranquila entre grupos de roca, al margen del cauce; colocar sobre el nivel del agua, sin arraigar en la altura del terreno principal. |
| Puente | Cruce del río frontal cerca de X `-7`, Z `10`. Su eje longitudinal atraviesa el río hacia el centro; extremos aproximadamente Z `8` y `12`, ajustados a contactos reales y ancho del canal. |
| Divisores de madera | Bordes del claro izquierdo y recinto del jardín. Usar extremos conectados y esquinas, con puerta en la conexión hacia el camino derecho. Compartir postes donde corresponda. |
| Bancales y cultivos | Dos bancales paralelos en el sector inferior derecho, alrededor de `(6,3)` y `(9,3)`; ajustar huellas y orientación a la referencia, conservar paso alrededor. Cada planta mantiene ID y colocación relativos al bancal. |
| Pozo | Sector frontal derecho alrededor de `(11,7)`, apoyado en terreno sólido y fuera del cauce. |
| Banco | Interior del recinto derecho, cerca de `(8,0)`, junto a la valla y mirando al camino. |
| Cajas y jardinera | Próximas al banco y al camino interior del jardín; anclajes aproximados `(9,1)` y `(10,2)`. |
| Bebedero y heno | Zona izquierda que rodeaba la casa, aproximadamente `(-6,-2)` y `(-7,-3)`; mantenerlos independientes aunque se excluya la construcción. |
| Carteles | Bifurcación junto al puente y aproximación al pozo, alrededor de `(-5,7)` y `(9,6)`. |

Cada colocación debe conservar ID estable, familia, variante, celda o borde de anclaje, desplazamiento local, giro, tamaño y regla de apoyo. Convertir los anclajes interpretados a las posiciones de mundo que el escenario ya guarda. Los grupos orgánicos admiten pequeñas variaciones deterministas de giro, tamaño y desplazamiento; los elementos dominantes, perímetros, río y caminos conservan posiciones explícitas para replicar la composición de referencia. El resultado se compone exclusivamente con el terreno modular y estas piezas separadas, sin casa/gallinero ni personajes.
