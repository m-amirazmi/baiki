import { app } from "./app";
import { env } from "./lib/env";
import { ensureBucket } from "./lib/storage";

app.listen(env.PORT);

void ensureBucket();

console.log(`Baiki API running at http://localhost:${app.server?.port}`);

export type { App } from "./app";
