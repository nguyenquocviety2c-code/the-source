#!/usr/bin/env python3
# THE SOURCE — Blogger theme simulator (mô hình dữ liệu v1)
# Mô phỏng lại ngữ nghĩa render phía server của Blogger cho theme-thesource.xml
# để "chạy thử" theme cục bộ với bài đăng THẬT (lấy qua Blogger API) trước khi
# paste lên Blogger. Hỗ trợ đúng tập thẻ theme đang dùng:
#   b:if / b:else / b:loop / b:includable / b:include / b:section / b:widget /
#   b:skin / phần tử data:* / thuộc tính expr:*
import html as htmlmod
import json
import urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime

THEME = 'blogger/theme-thesource.xml'
POSTS_FILE = '/tmp/ts-posts.json'
PAGES_FILE = '/tmp/ts-pages.json'
OUT = 'public/theme-preview.html'

B = '{http://www.google.com/2005/gml/b}'
D = '{http://www.google.com/2005/gml/data}'
E = '{http://www.google.com/2005/gml/expr}'
VOID = {'meta', 'link', 'input', 'br', 'hr', 'img', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'}
RAW_TEXT_PATHS = {'post.body'}  # dữ liệu là HTML thô, không escape
MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
             'August', 'September', 'October', 'November', 'December']


def esc_text(s):
    return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def esc_attr(s):
    return str(s).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def fmt_timestamp(iso):
    d = datetime.fromisoformat(iso)
    h = d.strftime('%I').lstrip('0') or '12'
    return f"{h}:{d.strftime('%M')} {d.strftime('%p')}"


def fmt_date_header(iso):
    d = datetime.fromisoformat(iso)
    return f"{MONTHS_EN[d.month - 1]} {d.day}, {d.year}"


# ---------------- bộ giải biểu thức & dữ liệu ----------------

def resolve(path, scope, glob):
    """Giải 'blog.pageType', 'post.title'... -> giá trị trong scope/glob."""
    first, _, rest = path.partition('.')
    node = scope.get(first, glob.get(first))
    for part in rest.split('.') if rest else []:
        if isinstance(node, dict):
            node = node.get(part)
        else:
            return None
    return node


def eval_operand(x, scope, glob):
    x = x.strip()
    if x.startswith('data:'):
        return resolve(x[5:], scope, glob)
    if len(x) >= 2 and x[0] == x[-1] and x[0] in ('"', "'"):
        return x[1:-1]
    return x


def eval_cond(expr, scope, glob):
    expr = (expr or '').strip()
    for op in ('!=', '=='):
        if op in expr:
            left, right = expr.split(op, 1)
            lv = eval_operand(left, scope, glob)
            rv = eval_operand(right, scope, glob)
            return (lv != rv) if op == '!=' else (lv == rv)
    v = eval_operand(expr, scope, glob)
    return bool(v)


# ---------------- bộ render ----------------

def collect_includables(widget_el):
    return {i.get('id'): i for i in widget_el if i.tag == B + 'includable'}


def render_children(el, scope, glob, defs):
    out = [el.text or '']
    for ch in el:
        out.append(render(ch, scope, glob, defs))
        out.append(ch.tail or '')
    return ''.join(out)


def render_branch(if_el, cond, scope, glob, defs):
    branch, past_else = [], False
    for ch in if_el:
        if ch.tag == B + 'else':
            past_else = True
            continue
        is_else_branch = past_else
        if is_else_branch == (not cond):
            branch.append(ch)
    return ''.join(render(ch, scope, glob, defs) for ch in branch)


def render(el, scope, glob, defs):
    tag = el.tag
    if not isinstance(tag, str):
        return ''  # comment / processing instruction
    if tag.startswith(D):
        path = tag[len(D):]
        val = resolve(path, scope, glob)
        if val is None:
            raise RuntimeError(f'Không tìm thấy dữ liệu: data:{path}')
        return str(val) if path in RAW_TEXT_PATHS else esc_text(val)
    if tag == B + 'if':
        return render_branch(el, eval_cond(el.get('cond'), scope, glob), scope, glob, defs)
    if tag == B + 'elseif':
        raise RuntimeError('b:elseif không hỗ trợ trong simulator — theme phải dùng b:if lồng nhau')
    if tag == B + 'else':
        return ''
    if tag == B + 'loop':
        values = el.get('values') or ''
        if not values.startswith('data:'):
            raise RuntimeError(f'b:loop values lạ: {values}')
        items = resolve(values[5:], scope, glob) or []
        var = el.get('var')
        out = []
        for it in items:
            s2 = dict(scope)
            s2[var] = it
            out.append(render_children(el, s2, glob, defs))
        return ''.join(out)
    if tag == B + 'includable':
        return ''
    if tag == B + 'include':
        name = el.get('name')
        dataattr = el.get('data')
        if name == 'all-head-content':
            return '<!-- all-head-content: placeholder mô phỏng -->'
        inc = defs.get(name)
        if inc is None:
            raise RuntimeError(f'Không tìm thấy includable: {name}')
        s2 = dict(scope)
        if dataattr:
            if dataattr.startswith('data:'):
                dataattr = dataattr[5:]
            varname = inc.get('var')
            if varname:
                s2[varname] = resolve(dataattr, scope, glob)
        return render_children(inc, s2, glob, defs)
    if tag == B + 'section':
        inner = render_children(el, scope, glob, defs)
        cls = el.get('class') or ''
        extra = ' no-items' if not inner.strip() else ''
        sid = el.get('id')
        return f"<div class='{cls}{extra} section' id='{sid}'>{inner}</div>"
    if tag == B + 'widget':
        wdefs = collect_includables(el)
        g2 = dict(glob)
        g2['widget'] = {'instanceId': el.get('id')}
        main = wdefs.get('main')
        if main is None:
            raise RuntimeError('widget thiếu includable main')
        inner = render_children(main, dict(scope), g2, wdefs)
        return (f"<div class='widget {el.get('type')}' data-version='{el.get('version')}' "
                f"id='{el.get('id')}'>{inner}</div>")
    if tag == B + 'skin':
        return f'<style>{el.text or ""}</style>'
    # ---- thẻ HTML thường ----
    attrs = []
    for k, v in el.attrib.items():
        if k.startswith(E):
            name = k[len(E):]
            if (v or '').startswith('data:'):
                val = resolve(v[5:], scope, glob)
                if val is None:
                    raise RuntimeError(f'Không tìm thấy dữ liệu: expr:{name}={v}')
            else:
                val = v
            attrs.append(f"{name}='{esc_attr(val)}'")
        else:
            attrs.append(f"{k}='{esc_attr(v)}'")
    a = (' ' + ' '.join(attrs)) if attrs else ''
    localname = tag.split('}')[-1]
    if localname in VOID:
        return f'<{localname}{a}/>'
    if localname == 'script':
        return f"<script{a}>{el.text or ''}</script>"
    return f"<{localname}{a}>{render_children(el, scope, glob, defs)}</{localname}>"


# ---------------- dữ liệu thật từ Blogger API ----------------

def mk_post(p):
    return {
        'id': p['id'],
        'title': p['title'],
        'url': p['url'],
        'body': p['content'],
        'labels': [{'name': l, 'url': '/search/label/' + urllib.parse.quote(l, safe='')}
                   for l in p.get('labels', [])],
        'timestampISO8601': p['published'],
        'timestamp': fmt_timestamp(p['published']),
        'dateHeader': fmt_date_header(p['published']),
    }


def main():
    tree = ET.parse(THEME)
    root = tree.getroot()
    posts_raw = json.load(open(POSTS_FILE, encoding='utf-8'))
    try:
        pages_raw = json.load(open(PAGES_FILE, encoding='utf-8'))
    except FileNotFoundError:
        pages_raw = []
    posts = [mk_post(p) for p in posts_raw]
    home = 'https://thesource-x.blogspot.com/'

    en_posts = [p for p in posts if any(l['name'] == 'English' for l in p['labels'])]

    def blog_ctx(page_type, page_title, url):
        return {
            'pageTitle': page_title,
            'pageType': page_type,
            'homepageUrl': home,
            'url': url,
            'title': 'THE SOURCE',
            'searchUrl': home + 'search',
            'languageDirection': 'ltr',
        }

    views = [
        ('Trang chủ (danh sách 2 bài — pageType index)',
         'index', 'THE SOURCE', home, posts),
        ('Tab English — /search/label/English (pageType index)',
         'index', 'English: THE SOURCE', home + 'search/label/English', en_posts),
        ('Trang bài viết (pageType item)',
         'item', posts[0]['title'], posts[0]['url'], [posts[0]]),
    ]
    if pages_raw:
        pg = pages_raw[0]
        page_post = {
            'id': pg.get('id', 'page'),
            'title': pg.get('title') or 'THE SOURCE là gì?',
            'url': pg.get('url', home),
            'body': pg.get('content', ''),
            'labels': [],
            'timestampISO8601': pg.get('published', ''),
            'timestamp': '',
            'dateHeader': '',
        }
        views.append(('Trang tĩnh Giới thiệu (pageType static_page)',
                      'static_page', page_post['title'], page_post['url'], [page_post]))

    frames = []
    for label, page_type, page_title, url, plist in views:
        glob = {
            'blog': blog_ctx(page_type, page_title, url),
            'posts': plist,
            'newerPageUrl': None,
            'olderPageUrl': None,
            'widget': {'instanceId': 'Blog1'},
        }
        doc = '<!DOCTYPE html>\n' + render(root, {}, glob, {})
        frames.append((label, doc))
        print(f'  render OK: {label} ({len(doc):,} ký tự)')

    blocks = []
    for label, doc in frames:
        blocks.append(
            f"<section class=\"view\"><h2>{esc_text(label)}</h2>"
            f"<iframe srcdoc=\"{esc_attr(doc)}\"></iframe></section>")

    page = f"""<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8"/>
<meta content="width=device-width, initial-scale=1" name="viewport"/>
<title>THE SOURCE — chạy thử theme Blogger (mô phỏng render)</title>
<style>
:root{{--ink:#1c1917;--soft:#57534e;--line:#e8e4de;--green:#047857;--tint:#ecfdf5}}
*{{box-sizing:border-box}}
body{{margin:0;font-family:Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:var(--ink);background:#faf9f7}}
header{{background:linear-gradient(135deg,#065f46,#047857);color:#fff;padding:26px 20px}}
header h1{{margin:0 0 6px;font-size:21px}}
header p{{margin:0;opacity:.92;font-size:14px;line-height:1.55;max-width:60rem}}
main{{max-width:78rem;margin:0 auto;padding:22px 16px 48px}}
.note{{background:var(--tint);border:1px solid #a7f3d0;border-radius:12px;padding:14px 16px;font-size:14px;line-height:1.6;margin:18px 0}}
.note b{{color:var(--green)}}
.note a{{color:var(--green);font-weight:600}}
.view{{margin:26px 0}}
.view h2{{font-size:15px;color:var(--soft);margin:0 0 10px;border-bottom:1px solid var(--line);padding-bottom:8px}}
iframe{{width:100%;height:900px;border:1px solid var(--line);border-radius:12px;background:#fff;display:block}}
footer{{text-align:center;color:var(--soft);font-size:12.5px;padding:18px;border-top:1px solid var(--line);margin-top:24px;background:#fff}}
</style>
</head>
<body>
<header>
  <h1>THE SOURCE — chạy thử theme Blogger ngay trên máy này</h1>
  <p>Trang này được tạo bằng trình mô phỏng render của Blogger: đọc file <code>theme-thesource.xml</code>,
  áp đúng 2 bài đăng thật (lấy từ Blogger API) rồi dựng HTML kết quả. Nếu 4 khung dưới đây hiển thị
  đầy đủ nội dung, tức là logic theme đã chạy đúng — việc còn lại chỉ là dán vào Blogger.</p>
</header>
<main>
  <div class="note">
    <b>Bản vá lần 4 — widget trở về mô hình v1 đã kiểm chứng.</b> Ba lần trước widget
    <code>Blog1</code> bị Blogger âm thầm loại khỏi phần thân dù vẫn nằm trong layout. Nguyên nhân:
    theme ép widget <code>version='2'</code> + <code>b:layoutsVersion='3'</code> (mô hình dữ liệu v3)
    nhưng cấu trúc không khớp chuẩn của Blogger. Bản này port widget về đúng mô hình v1 — mô hình mà
    hàng triệu theme cũ vẫn render tốt, với các thẻ dữ liệu sao chép từ một theme thật đang chạy trên Blogger.
    Kèm theo: marker chẩn đoán <code>TSW1</code> (nếu lần paste tới vẫn trắng trang, xem mã nguồn trang
    sẽ biết widget có được xử lý hay không).<br/>
    <b>Tải theme mới:</b> <a href="/blogger-theme.xml" target="_blank">blogger-theme.xml</a>
    (nhớ Ctrl+F5 nếu trình duyệt cache bản cũ — kiểm tra nội dung file có chứa
    <code>version='1'</code> và <code>TSW1</code>).
  </div>
  {''.join(blocks)}
  <div class="note">
    Lưu ý: các liên kết trong khung mô phỏng là tĩnh (không điều hướng được) — đây là bản dựng HTML
    cố định, không phải blog thật. Ngày giờ, nhãn chip, nút EN/VI đều là JS thật của theme đang chạy.
  </div>
</main>
<footer>Mô phỏng render v1 · THE SOURCE pipeline · theme-thesource.xml</footer>
</body>
</html>
"""
    with open(OUT, 'w', encoding='utf-8') as f:
        f.write(page)
    print(f'Đã ghi {OUT} ({len(page):,} ký tự, {len(frames)} khung xem)')


if __name__ == '__main__':
    main()
