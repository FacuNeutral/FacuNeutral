# Proyecto de monitoreo y control de un gallinero

## Propósito

Representar en un entorno 3D la solución integral de monitoreo y control web aplicada a una infraestructura física para gallinas. El entorno debe permitir visualizar lo que ocurre en la aplicación y comprender la relación entre los sensores, los objetos físicos y las acciones de control.

## Necesidades del proyecto

- Mostrar un corral y un jardín conectado para la salida de las gallinas.
- Reflejar el nivel de agua y la disponibilidad de alimento.
- Reflejar la temperatura interior y la calidad del aire.
- Mostrar información del clima, humedad, velocidad del viento y lluvia.
- Visualizar alertas y acciones de control vinculadas a la infraestructura.
- Relacionar cada lectura con su objeto o ubicación en el entorno.
- Diferenciar los datos simulados de los datos reales.
- Mostrar los resultados de las acciones cuando exista confirmación del sistema.

## Escenarios previstos

1. Operación normal durante el día.
2. Nivel bajo de agua o alimento y su reposición.
3. Alerta por temperatura o calidad del aire y activación de ventilación.
4. Lluvia y viento con resguardo de las gallinas.

Los valores de los bocetos son ilustrativos. Los rangos de alerta y las acciones disponibles deben ajustarse a la infraestructura y la aplicación existentes.

## Criterios generales

- Utilizar Three.js para la representación 3D.
- Mantener un estilo de videojuego con gráficos low-poly.
- Priorizar la claridad espacial y la identificación de los objetos.
- Utilizar una vista isométrica y una grilla modular cuadrada.
- Mantener el corral a la izquierda y el jardín a la derecha.
- Mantener ambos espacios al mismo nivel.
- Ubicar una única puerta de conexión entre el corral y el jardín.
- Mantener el cerco exterior cerrado.
- Mostrar el interior mediante una vista de corte tipo Los Sims.
- Conservar paredes y cercas rectas.
- Utilizar módulos de terreno iguales en todo el piso, incluido el interior.
- Incluir ambientes de día y de lluvia.

## Etapa de diseño

Los bocetos se trabajan en trazados de lápiz, sin interfaz. El color se reserva para elementos importantes vinculados al monitoreo y control, como agua, alimento, ventilación, luces y pluviómetro.

La base arquitectónica vigente se encuentra en `estructuras-niveladas-v7.png`. Esta versión contiene las estructuras sin entidades ni objetos, como punto de partida para incorporar los elementos del entorno.

## Definiciones pendientes

- Dimensiones reales de la infraestructura.
- Sensores y actuadores disponibles.
- Datos y eventos que proporciona la aplicación web.
- Rangos de alerta y reglas de control.
- Forma de conexión entre la aplicación y la visualización 3D.
- Comportamientos simulados de las gallinas.

## Scenario controls

With `VITE_PRODUCTION=FALSE`, the environment designer's right panel provides five independent profiles: General, Tormenta, Entidades, Suministros and Sistema. Adjust weather, wind, fog, time of day and infrared camera scanning to preview changes immediately. Each profile and the last selected profile are saved automatically in [`app/poultry-track/use-cases/canvas/data/scneraies.json`](app/poultry-track/use-cases/canvas/data/scneraies.json), through the local `/api/scneraies` endpoint. Save failures appear in the panel with a retry action.

With `VITE_PRODUCTION=TRUE`, the controls are hidden and the simulator uses General. A production event controller can pass `controlProfile` to `Canvas` to activate a saved event profile; a live event source is not connected yet. Static deployments read the bundled JSON and need an equivalent backend for runtime writes. Farm geometry remains in the separate `scenarios.json` database.

## Documento del entorno

Consultar [README del entorno 3D](README-entorno-3D.md) para el listado de escenario, entidades, objetos fundamentales y extras.

## App preview

See the [App preview README](README-app.md) for the mobile and tablet development workspace.
