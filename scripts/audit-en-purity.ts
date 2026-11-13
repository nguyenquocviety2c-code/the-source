// THE SOURCE — AUDIT THUẦN TIẾNG ANH toàn kho (Task 4 hoàn tất · BB 27/28)
// Chạy: (set -a; source .env; set +a; DATABASE_URL=$(grep '^DATABASE_URL=' .env | cut -d= -f2-) bun scripts/audit-en-purity.ts)
// Quét MỌI bài gốc EN (lang=en, không phải bản dịch) phát hiện ký tự tiếng Việt lẫn
// trong contentMd/title/summary — chuẩn "bài EN phải thuần EN" (TB yêu cầu 13/11).
// Chỉ BÁO CÁO, không sửa — để TB/agent quyết định (bài ở Cổng 2 dùng dialog Yêu cầu sửa).
import { PrismaClient } from "@prisma/client"

const VI_RE = /[ăâêôơưĂÂÊÔƠƯĐđáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/

const db = new PrismaClient()

async function main() {
  const articles = await db.article.findMany({
    where: { lang: "en", parentArticleId: null },
    select: { id: true, slug: true, title: true, status: true, wordCount: true, contentMd: true, summary: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  })
  let clean = 0
  const dirty: { slug: string; status: string; fields: string[]; samples: string[] }[] = []
  for (const a of articles) {
    const fields: string[] = []
    const samples: string[] = []
    const check = (name: string, text: string | null) => {
      if (!text) return
      if (VI_RE.test(text)) {
        fields.push(name)
        // trích tối đa 2 đoạn 60 ký tự quanh ký tự Việt đầu tiên
        let rest = text
        for (let i = 0; i < 2 && rest; i++) {
          const at = rest.search(VI_RE)
          if (at < 0) break
          samples.push(rest.slice(Math.max(0, at - 30), at + 60).replace(/\n/g, " "))
          rest = rest.slice(at + 60)
        }
      }
    }
    check("title", a.title)
    check("summary", a.summary)
    check("contentMd", a.contentMd)
    if (fields.length > 0) dirty.push({ slug: a.slug, status: a.status, fields, samples })
    else clean++
  }
  console.log(`TỔNG bài gốc EN: ${articles.length} · thuần EN: ${clean} · phát hiện tiếng Việt: ${dirty.length}`)
  if (dirty.length > 0) {
    console.log("\n── CÁC BÀI CÓ TIẾNG VIỆT LẪN ──")
    for (const d of dirty) {
      console.log(`\n● ${d.slug} [${d.status}] — trường: ${d.fields.join(", ")}`)
      for (const s of d.samples) console.log(`   …${s}…`)
    }
  } else {
    console.log("✓ Toàn kho thuần tiếng Anh — không phát hiện ký tự tiếng Việt trong bài gốc EN.")
  }
  // đếm ảnh minh hoạ đã nhúng (UI-ILL · BB 28)
  const withImages = await db.article.count({
    where: { contentMd: { contains: "](/images/articles/" } },
  })
  console.log(`\nBài đã có ảnh minh hoạ ILLUSTRATOR: ${withImages}`)
}

main()
  .catch((e) => {
    console.error("AUDIT LỖI:", e.message)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
