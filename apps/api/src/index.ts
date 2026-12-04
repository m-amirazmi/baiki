import { app } from "./app";

app.listen(Number(process.env.PORT ?? 14000));

console.log(`Baiki API running at http://localhost:${app.server?.port}`);

export type { App } from "./app";
