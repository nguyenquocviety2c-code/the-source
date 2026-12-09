#!/usr/bin/env python3
# DÀN BÌA SÁCH "A Map of Modern RAG Systems" (09/12/2026 · TB chỉ thị: bìa tiếng
# Anh + tác giả Nguyễn Quốc Việt). Nền = artwork AI (scripts/tmp/cover-art.png,
# 768x1344 → resize 1600x2800 → crop giữa 1600x2400); chữ phủ bằng PIL cho sắc
# nét + kiểm soát dấu tiếng Việt (DejaVu đủ glyph). Xuất 1600x2400 PNG →
# public/images/books/ban-do-cac-he-thong-rag-hien-dai.png (đè bìa cũ).
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

W, H = 1600, 2400
ART = "/home/z/my-project/the-source/scripts/tmp/cover-art.png"
OUT = "/home/z/my-project/the-source/public/images/books/ban-do-cac-he-thong-rag-hien-dai.png"

SERIF_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
SANS_BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

IVORY = (243, 238, 224)
GOLD = (217, 180, 91)
SOFT = (232, 226, 210)


def tracked(draw, xy, text, font, fill, tracking=0, anchor_center_w=None):
    """Vẽ text có tracking (khoảng chữ); nếu anchor_center_w cho sẵn thì căn giữa theo chiều đó."""
    widths = [draw.textlength(ch, font=font) for ch in text]
    total = sum(widths) + tracking * max(0, len(text) - 1)
    x, y = xy
    if anchor_center_w is not None:
        x = anchor_center_w / 2 - total / 2
    for ch, w_ in zip(text, widths):
        draw.text((x, y), ch, font=font, fill=fill)
        x += w_ + tracking
    return total


def main():
    # ── 1) nền artwork: scale + crop giữa ──
    art = Image.open(ART).convert("RGB")
    art = art.resize((W, 2800), Image.LANCZOS)
    top = (2800 - H) // 2
    img = art.crop((0, top, W, top + H))

    # tăng tương phản nhẹ, giữ nền tối
    img = ImageEnhance.Contrast(img).enhance(1.06)
    img = ImageEnhance.Brightness(img).enhance(0.94)

    # ── 2) lớp tối hoá dần trên/dưới để chữ nổi (gradient alpha) ──
    overlay = Image.new("L", (1, H), 0)
    for y in range(H):
        a = 0
        if y < 900:            # tối dần vùng tiêu đề
            a = int(120 * (1 - y / 900) ** 1.4)
        elif y > 1700:         # tối dần vùng tên tác giả
            a = int(150 * ((y - 1700) / (H - 1700)) ** 1.2)
        overlay.putpixel((0, y), a)
    overlay = overlay.resize((W, H))
    img = Image.composite(Image.new("RGB", (W, H), (5, 10, 22)), img, overlay)

    # ── 3) bóng chữ (vẽ 2 lần: lớp blur đen dưới, chữ chính trên) ──
    texts = []  # (y, text, font, fill, tracking)

    from PIL import ImageFont
    f_eyebrow = ImageFont.truetype(SANS, 44)
    f_modern = ImageFont.truetype(SERIF_BOLD, 196)
    f_rag = ImageFont.truetype(SERIF_BOLD, 148)
    f_sub = ImageFont.truetype(SANS, 38)
    f_author = ImageFont.truetype(SANS_BOLD, 58)
    f_footer = ImageFont.truetype(SANS, 30)

    texts.append((318, "A  M A P  O F", f_eyebrow, GOLD, 6))
    texts.append((404, "MODERN", f_modern, IVORY, 8))
    texts.append((626, "RAG SYSTEMS", f_rag, IVORY, 8))
    texts.append((952, "Nine chapters from naive RAG", f_sub, SOFT, 1))
    texts.append((1006, "to agentic and security", f_sub, SOFT, 1))
    texts.append((2088, "NGUYỄN QUỐC VIỆT", f_author, IVORY, 10))
    texts.append((2236, "THE SOURCE · RESEARCH, VERIFIED", f_footer, GOLD, 6))

    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    for y, t, f, fill, tr in texts:
        tw = sum(sd.textlength(c, font=f) for c in t) + tr * (len(t) - 1)
        x = W / 2 - tw / 2
        for ch in t:
            sd.text((x + 3, y + 5), ch, font=f, fill=(0, 0, 0, 175))
            x += sd.textlength(ch, font=f) + tr
    shadow = shadow.filter(ImageFilter.GaussianBlur(7))
    img = Image.alpha_composite(img.convert("RGBA"), shadow)

    # ── 4) chữ chính + gạch vàng ──
    draw = ImageDraw.Draw(img)
    for y, t, f, fill, tr in texts:
        tw = sum(draw.textlength(c, font=f) for c in t) + tr * (len(t) - 1)
        x = W / 2 - tw / 2
        for ch in t:
            draw.text((x, y), ch, font=f, fill=fill)
            x += draw.textlength(ch, font=f) + tr

    # gạch vàng trang trí dưới đốm phụ đề
    draw.rectangle((W / 2 - 260, 876, W / 2 + 260, 882), fill=GOLD)

    img = img.convert("RGB")
    img.save(OUT, "PNG", optimize=True)
    print(f"✓ Bìa 1600x2400 đã lưu: {OUT}")


if __name__ == "__main__":
    main()
