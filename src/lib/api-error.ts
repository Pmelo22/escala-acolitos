export async function getApiErrorMessage(response: Response, fallback: string) {
  try {
    const data = await response.json();
    if (typeof data?.erro === "string" && data.erro.trim()) return data.erro;
    if (typeof data?.error === "string" && data.error.trim()) return data.error;
    if (typeof data?.message === "string" && data.message.trim()) return data.message;
  } catch {
    // Ignora respostas que não sejam JSON.
  }

  return fallback;
}
