// CHẠY TIẾP CHUỖI SAU-DRAFT CHO BÀI RAGS-11 (id fee4ad03) — draft 7.769 từ TRỌN VỆN
// (đủ References + Research Appendix, 11 section mạch lạc) nhưng bị guard 2×max gác
// về revision trước khi kịp factcheck/review. Chỉ thị TB 25/11: max là mốc MỀM, ưu
// tiên hoàn chỉnh bài. Guard đã bỏ (phases.ts) — script này tạo job + runner và gọi
// finishArticleChain với cùng prefix của lượt draft gốc để step key khớp chuỗi.
import { db } from "../src/lib/db"
import { createJob, makeRunner } from "../src/lib/pipeline/machine"
import { finishArticleChain } from "../src/lib/pipeline/phases"
import { hasVietnamese } from "../src/lib/standards"

const ARTICLE_ID = "fee4ad03-c799-48c6-947e-6ae755c90117"
const PROJECT_ID = "c7b39d25-5ab8-48b8-875e-4f88dca9ebda"
const PREFIX = "research:RAGS-11:a1" // trùng prefix lượt draft gốc (articles.length === 0 lúc tính)

const article = await db.article.findUniqueOrThrow({
  where: { id: ARTICLE_ID },
  select: { title: true, wordCount: true, contentMd: true, status: true },
})
const project = await db.project.findUniqueOrThrow({
  where: { id: PROJECT_ID },
  select: { id: true, code: true, productType: true },
})

console.log(`Bài: "${article.title}" · ${article.wordCount} từ · status ${article.status}`)
const viLeak = hasVietnamese(article.contentMd ?? "")
console.log(`viLeak: ${viLeak}`)

const jobId = await createJob("research", { projectId: PROJECT_ID })
const runner = await makeRunner(jobId, "research")

try {
  const result = await finishArticleChain(
    runner,
    { id: project.id, code: project.code, productType: project.productType },
    {
      articleId: ARTICLE_ID,
      prefix: PREFIX,
      wordCount: article.wordCount ?? 0,
      lengthOverride: null,
      viLeak,
    },
  )
  console.log("KẾT QUẢ:", JSON.stringify(result, null, 2))
  await runner.finishJob({ chain: "rags11-resume", result })
} catch (e) {
  console.error("CHAIN LỖI:", (e as Error).message)
  await runner.failJob((e as Error).message.slice(0, 200))
  process.exit(1)
} finally {
  await db.$disconnect()
}
