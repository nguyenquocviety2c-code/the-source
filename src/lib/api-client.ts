// Fetch wrapper — API luôn trả {error} khi lỗi
// FIX rà soát 11/2026: parse an toàn — phản hồi không phải JSON (trang lỗi HTML
// 502/504 của gateway) không còn ném SyntaxError mù mờ mà trả lỗi HTTP rõ ràng.
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    cache: "no-store",
  })
  const text = await res.text()
  let data: unknown = {}
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      if (!res.ok) throw new Error(`Lỗi HTTP ${res.status} — phản hồi không hợp lệ`)
      throw new Error("Phản hồi máy chủ không phải JSON hợp lệ")
    }
  }
  if (!res.ok) {
    // AUDIT 08/12 (C-01): mọi 401 ở phía client phát sự kiện toàn cục — App shell
    // lắng nghe để hiện màn đăng nhập thay vì dữ liệu lỗi rải rác từng màn hình.
    if (res.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ts-unauthorized"))
    }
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

export async function apiDelete<T>(url: string): Promise<T> {
  return api<T>(url, { method: "DELETE" })
}
