import { createApiClient } from "@baiki/api-client";

const apiUrl = import.meta.env.VITE_API_URL ?? "http://localhost:14000";

export const { api } = createApiClient(apiUrl);
