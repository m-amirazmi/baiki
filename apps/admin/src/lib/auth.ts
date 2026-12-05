import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, apiUrl } from "./api";
import { ApiRequestError, unwrap } from "./api-error";

export const adminMeQuery = () =>
  queryOptions({
    queryKey: ["admin", "me"],
    queryFn: () => unwrap(api.admin.me.get()),
    retry: false,
    staleTime: 60_000,
  });

async function postAuth(path: string, body: unknown): Promise<Response> {
  try {
    return await fetch(`${apiUrl}/api/auth/${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Network unavailable";
    throw new ApiRequestError({ status: 0, code: "NETWORK", message, network: true });
  }
}

function failure(res: Response): ApiRequestError {
  const code = res.status === 401 || res.status === 400 ? "INVALID_CREDENTIALS" : res.status === 429 ? "RATE_LIMITED" : "HTTP_ERROR";
  return new ApiRequestError({ status: res.status, code, message: `Request failed (${res.status})` });
}

/** Better Auth email/password sign-in. The session cookie is HttpOnly, so the app only reads `/api/admin/me`. */
export function useSignIn() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "online",
    mutationFn: async (input: { email: string; password: string }) => {
      const res = await postAuth("sign-in/email", input);
      if (!res.ok) throw failure(res);
      queryClient.removeQueries({ queryKey: ["admin", "me"] });
      await queryClient.fetchQuery(adminMeQuery());
    },
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: "online",
    mutationFn: async () => {
      const res = await postAuth("sign-out", {});
      if (!res.ok) throw failure(res);
    },
    onSettled: () => queryClient.clear(),
  });
}
