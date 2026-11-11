// Fetch wrapper — API luôn trả {error} khi lỗi
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : {}
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Lỗi HTTP ${res.status}`)
  }
  return data as T
}

export async function apiPost<T>(url: string, body: unknown): Promise<T> {
  return api<T>(url, { method: "POST", body: JSON.stringify(body) })
}

export async function apiPatch<T>(url: string, body: unknown): Promise<T> {
  return api<T>(url, { method: "PATCH", body: JSON.stringify(body) })
}

export async function apiPut<T>(url: string, body: unknown): Promise<T> {
  return api<T>(url, { method: "PUT", body: JSON.stringify(body) })
}
