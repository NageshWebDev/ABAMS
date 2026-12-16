import { readSession } from "@/features/auth/session";
import { API_BASE_URL } from "@/features/projects/constants";

export async function sendAssetEmail(input: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ test: boolean }> {
  const headers = new Headers({ "Content-Type": "application/json" });
  const token = readSession()?.token;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE_URL}/api/email/send`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });

  if (res.ok) {
    const data = (await res.json()) as { test?: boolean };
    return { test: Boolean(data.test) };
  }

  let detail = `Could not send email (${res.status})`;
  try {
    const data = (await res.json()) as { detail?: string | { msg?: string }[] };
    if (typeof data.detail === "string") detail = data.detail;
    else if (Array.isArray(data.detail) && data.detail[0]?.msg) {
      detail = data.detail[0].msg;
    }
  } catch {
    /* ignore */
  }
  throw new Error(detail);
}
