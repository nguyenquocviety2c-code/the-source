// SOI KỸ: cover trong contentMd + file ảnh tồn tại + dòng VI dịch + job step cuối
import { PrismaClient } from "@prisma/client"
import { existsSync } from "fs"
import { join } from "path"

const db = new PrismaClient()

async function main() {
  for (const code of ["IDEA-2026-11-75", "IDEA-2026-12-15", "IDEA-2026-12-16"]) {
    const p = await db.project.findUnique({ where: { code } })
    if (!p) continue
    const arts = await db.article.findMany({ where: { projectId: p.id } })
    const en = arts.find((a) => a.lang === "en" && a.parentArticleId === null)
    const vi = arts.find((a) => a.lang === "vi")
    if (!en) continue
    const md = en.contentMd ?? ""
    const imgMatch = md.match(/!\[[^\]]*\]\(([^)]+)\)/)
    console.log(`\n### ${code}`)
    console.log(`  contentMd: ${md.length} ký tự · ảnh nhúng trong md: ${imgMatch?.[1] ?? "KHÔNG CÓ"}`)
    if (imgMatch?.[1]) {
      const fp = join(process.cwd(), "public", imgMatch[1].replace(/^\//, ""))
      console.log(`  file ảnh tồn tại: ${existsSync(fp) ? "CÓ (" + fp.split("/").pop() + ")" : "KHÔNG — ẢNH DROP!"}`)
    }
    console.log(`  VI row: ${vi ? `CÓ · ${vi.status} · ${vi.contentVi?.length ?? 0} ký tự VI · titleVi: ${vi.titleVi?.slice(0, 50) ?? "—"}` : "KHÔNG CÓ — job dịch VI có thể đã chết (fix-vi cần chạy)"}`)
    // job cuối của project — xem step nào drop
    const job = await db.job.findFirst({
      where: { jobType: "research", projectId: p.id },
      orderBy: { createdAt: "desc" },
      include: { steps: { orderBy: { stepNo: "asc" } } },
    })
    if (job) {
      const steps = job.steps.map((s) => `${s.name}:${s.status}`).join(" | ")
      console.log(`  job cuối: ${job.status} · steps: ${steps.slice(0, 400)}`)
    }
  }
}

main().finally(() => db.$disconnect())
