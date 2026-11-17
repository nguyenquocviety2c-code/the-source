#!/usr/bin/env python3
"""ts-fix-images.py — vá ảnh 16 bài Blogger live (17/11).

Nguyên nhân lỗi: ảnh trỏ https://preview-chat-*.space-z.ai/images/articles/…
(tunnel phiên chat đã gãy 502). Cách vá AN TOÀN TUYỆT ĐỐI nội dung:
GET post → thay THẲNG chuỗi src ảnh bằng data URI (base64 đọc từ
public/images/articles/… trong app) → PATCH content, KHÔNG render lại,
KHÔNG đụng title/labels/chữ — mỗi byte ngoài thẻ ảnh giữ nguyên.
Idempotent: bài không còn preview-chat → bỏ qua.
"""
import json, re, base64, os, sys, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
env = open(os.path.join(ROOT, ".env")).read()

def val(k):
    m = re.search(rf"^{k}=(.+)$", env, flags=re.M)
    return m.group(1).strip() if m else ""

def get_token():
    data = urllib.parse.urlencode({
        "client_id": val("GOOGLE_CLIENT_ID"),
        "client_secret": val("GOOGLE_CLIENT_SECRET"),
        "refresh_token": val("GOOGLE_REFRESH_TOKEN"),
        "grant_type": "refresh_token",
    }).encode()
    with urllib.request.urlopen(urllib.request.Request(
        "https://oauth2.googleapis.com/token", data=data, method="POST"), timeout=20) as r:
        return json.loads(r.read())["access_token"]

MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif"}

def fix_content(content: str):
    """Thay mọi src ảnh preview-chat (hoặc tương đối /images/…) bằng data URI.
    Trả về (content_mới, số_ảnh_nhúng, danh_sách_file_thiếu)."""
    pat = re.compile(r"""(src=)(["'])([^"']*?/images/articles/[^"']*?)\2""")
    missing, seen = [], set()
    def repl(m):
        prefix, quote, src = m.group(1), m.group(2), m.group(3)
        rel = src[src.index("/images/articles/"):]
        if rel in seen:
            # đã nhúng lần đầu ở trên → mỗi lần gặp lại thì nhúng lại cùng data
            pass
        seen.add(rel)
        # rel dẫn đầu "/" — os.path.join coi absolute và GẠT phần trước → phải lstrip
        f = os.path.join(ROOT, "public", rel.lstrip("/"))
        try:
            with open(f, "rb") as fh:
                b = fh.read()
            mime = MIME.get(os.path.splitext(f)[1].lower(), "image/png")
            return f'{prefix}{quote}data:{mime};base64,{base64.b64encode(b).decode()}{quote}'
        except FileNotFoundError:
            missing.append(rel)
            return m.group(0)  # giữ nguyên
    return pat.sub(repl, content), len(seen) - len(missing), missing

def main():
    tok = get_token()
    blog_id = val("BLOGGER_BLOG_ID")
    req = urllib.request.Request(
        f"https://www.googleapis.com/blogger/v3/blogs/{blog_id}/posts?maxResults=30",
        headers={"Authorization": f"Bearer {tok}"})
    with urllib.request.urlopen(req, timeout=20) as r:
        items = json.loads(r.read()).get("items", [])
    ok = fail = skip = 0
    for it in items:
        pid, title, content = it["id"], it["title"], it.get("content", "")
        if "preview-chat-" not in content and "/images/articles/" not in content:
            skip += 1
            continue
        new_content, embedded, missing = fix_content(content)
        if "preview-chat-" in new_content and embedded == 0:
            print(f"BỎ QUA (chỉ còn URL lỗi mà không nhúng được — {len(missing)} file thiếu): {title[:50]}")
            fail += 1
            continue
        body = json.dumps({"content": new_content, "title": title,
                           "labels": it.get("labels", [])}).encode()
        req = urllib.request.Request(
            f"https://www.googleapis.com/blogger/v3/blogs/{blog_id}/posts/{pid}?revert=false",
            data=body, method="PUT",
            headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                json.loads(r.read())
            still = "preview-chat-" in new_content and len(missing) > 0
            tag = "VÁ XONG (sót file thiếu)" if still else "VÁ XONG"
            print(f"{tag}: {embedded} ảnh | {title[:55]}")
            ok += 1
        except Exception as e:
            print(f"LỖI PATCH: {title[:50]} — {str(e)[:90]}")
            fail += 1
    print(f"TỔNG: vá {ok} · lỗi/bỏ {fail} · không cần vá {skip}")

if __name__ == "__main__":
    main()
