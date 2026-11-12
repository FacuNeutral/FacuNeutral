# App preview

The **App** section runs the mobile and tablet dashboard over a static image of the farm.

## Run locally

1. From `canvas/`, run `npm ci` and `npm run dev` with `VITE_PRODUCTION=FALSE` in `.env`.
2. Open [App on localhost](http://localhost:8080/?canvasSection=app&renderMode=off) or select **App** from the development menu.
3. Switch between **Mobile (390 px)** and **Tablet (768 px)**. On smaller screens the panel fits the available width.
4. Use **Escenario** and **Etapa** to play the dashboard's simulated readings. The infrared scan and ventilation buttons advance their corresponding stages.

## Canvas walkthrough

The designer and the production walkthrough (`VITE_PRODUCTION=TRUE`) use the same dashboard. The wider layout docks the app beside the scene. On a narrow screen, open the app from the scene controls. In development, **Ajustes de escenario** opens the existing tools in the same panel.

- The background is the supplied 1920 × 922 farm screenshot. [Preview asset](src/assets/images/app-preview-farm.png)
- The legacy app is in `deprecated/ia-agro` and runs separately. [Legacy localhost](http://localhost:5173/)

See the [dashboard README](src/application/app/main/README.md) for scenario mapping and JSON settings.
