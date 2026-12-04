import { app } from "./app";
import { env } from "./lib/env";

app.listen(env.PORT);

console.log(`Baiki API running at http://localhost:${app.server?.port}`);

export type { App } from "./app";
