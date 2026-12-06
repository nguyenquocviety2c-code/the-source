// TRẠNG THÁI 3 ĐỀ TÀI SÁCH (theo chỉ thị TB): IDEA-2026-12-13, IDEA-2026-12-14, IDEA-2026-11-31
import { db } from "../../src/lib/db"

const CODES = ["IDEA-2026-12-13", "IDEA-2026-12-14", "IDEA-2026-11-31"]

async function main() {
  for (const code of CODES) {
    const p = await db.project.findUnique({
      where: { code },
      include: {
        chapter: { select: { order: true, title: true } },
        articles: { where: { parentArticleId: null }, select: { id: true, status: true, title: true, wordCount: true, lang: true } },
      },
    })
    if (!p) {
      console.log(`\n${code} → KHÔNG TỒN TẠI`)
      continue
    }
    console.log(`\n${code} · ${p.title?.slice(0, 90)}`)
    console.log(`  status: ${p.status} · chương ${p.chapter?.order} — ${p.chapter?.title}`)
    console.log(`  charter: ${(p.charter ?? "").slice(0, 700)}`)
    console.log(`  angles: ${p.angles ? "đã đặt (" + p.angles.length + ")" : "chưa đặt"}`)
    if (p.angles?.length) console.log(`  angle[0]: ${p.angles[0].slice(0, 300)}`)
    console.log(`  articles: ${p.articles.length}`)
    for (const a of p.articles) {
      const cover = await db.mediaAsset.findFirst({ where: { r2Key: { contains: `articles/${a.id}` } }, select: { url: true } })
      console.log(`  - [${a.lang}] ${a.title?.slice(0, 60)} · ${a.status} · ${a.wordCount} từ · ${cover ? "có cover" : "không cover"}`)
    }
    const job = await db.job.findFirst({
      where: { jobType: "research", projectId: p.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, status: true, createdAt: true, finishedAt: true },
    })
    if (job) console.log(`  job mới nhất: ${job.id.slice(0, 8)} · ${job.status} · tạo ${job.createdAt.toISOString()} · đóng ${job.finishedAt?.toISOString() ?? "—"}`)
  }
  const running = await db.job.findMany({ where: { jobType: "research", status: "running" }, select: { id: true, projectId: true } })
  if (running.length) {
    for (const j of running) {
      const rp = await db.project.findUnique({ where: { id: j.projectId ?? "" }, select: { code: true } })
      console.log(`\nJOB ĐANG CHẠY: ${j.id.slice(0, 8)} [${rp?.code ?? "?"}]`)
    }
  } else {
    console.log("\nKhông có job research nào đang chạy.")
  }
}

main().finally(() => db.$disconnect())
