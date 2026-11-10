// Nội dung seed — bài pilot theo đúng thực trạng blueprint 22.1 (1.131 từ, 6 nguồn verified, thesis "ML bổ trợ — không thay thế")
export const PILOT_TITLE = "What Machine Learning Actually Changes in Social Science Research Methods"

export const PILOT_MD = `# What Machine Learning Actually Changes in Social Science Research Methods

Every few years, a technology arrives in the social sciences wearing the costume of a revolution. Machine learning is the latest, and the loudest. Economists, sociologists, and political scientists now sit through conference panels in which someone promises that deep learning will "replace" conventional statistics, or that theory is obsolete because the data will speak for themselves. Having spent the last decade watching researchers actually deploy these tools, I want to argue for a more precise claim: machine learning does not replace social science methods. It changes their economics, redistributes their bottlenecks, and adds one genuinely new capability — prediction as a first-class research output.

## Prediction becomes a research output, not just a step

The deepest change is conceptual. Classical statistics treats prediction as a nuisance parameter on the way to causal estimation. But many consequential policy questions are, at their core, prediction problems: which student will drop out, which bail defendant will return to court, which teacher will excel. Sendhil Mullainathan and co-authors formalized this insight by coining the term "prediction policy problems" — cases where the policy payoff comes from accurate prediction itself, not from estimating an underlying causal parameter [1]. In such problems, a machine learning model that never answers "why" can still prevent measurable harm. That is a real epistemological shift: social science gains a deliverable it previously outsourced to intuition.

## Machines complement human judgment at the margin

The second change concerns division of labor between models and decision-makers. Studies of pretrial release decisions show that judges already perform well in clear-cut cases, but make predictable errors in the marginal middle band of risk. When researchers paired machine predictions with judicial discretion in a large bail study, the model did not replace the judge — it informed a narrow band of ambiguous cases, and the analysis suggested that following the algorithm in those cases could reduce crime or reduce jail days without increasing the other, with measurable welfare gains [2]. The lesson for social scientists is uncomfortable and liberating: the value of ML often lies not in beating human experts, but in telling the expert precisely where their expertise ends.

## What ML actually adds to the econometrician's toolbox

Stripped of hype, the practical contribution is flexibility at scale. Machine learning methods succeed where the functional form of the relationship is unknown and the number of candidate predictors is large; regularization lets the data choose the shape of the fit while preventing overfitting [3]. This is valuable precisely because so much of social life is nonlinear, interactive, and full of thresholds. But the same econometricians warn: out-of-sample prediction error, not in-sample R², is the scoreboard, and the scoreboard must be computed on data the model never saw. Social scientists adopting ML inherit a culture of validation that traditional regression teaching underemphasized.

## The cautionary tale everyone should memorize

Google Flu Trends remains the canonical warning. The system estimated influenza prevalence from search queries, looked spectacular in its first seasons, then failed publicly: in the 2012–2013 season it overestimated flu prevalence for the vast majority of weeks and at one point roughly doubled official estimates, forcing corrections at CDC level [4]. The failure was not a bug in a line of code. It was a methodology failure — dynamic social behavior, algorithm changes by the platform, and overfitting on a short series — that a traditional epidemiologist would have flagged in review [4]. The parable generalizes: when the object of study is human behavior mediated by an adaptive system, the data-generating process is a moving target.

## Bias enters through the data, not just the code

The fifth change is about what "garbage in" means. A widely cited health-care study showed that a risk algorithm used on roughly 200 million people per year systematically flagged fewer Black patients for extra care — because it used future health spending as a proxy for health need, and spending is itself shaped by unequal access [5]. The algorithm performed "correctly" on its own objective; the objective encoded a structural inequity. For social science methods, this elevates a classic concern from philosophy-of-science footnote to first-class design constraint: proxy choice is now a measurable empirical decision, and measurement decisions are political.

## Text as data, discipline as data

Finally, ML turned unstructured text from decoration into evidence. Automated content analysis now runs across millions of speeches, posts, and legal opinions. But a decade of methodological writing is blunt about the discipline required: the methods are only as good as their validation, and classification output is never a self-interpreting artifact — "the best classification is no substitute for reading the texts" [6]. Quantifying text changed which questions are askable; it did not repeal the obligation to know what the words mean in context.

## What stays human

None of these shifts removes the social scientist from the loop. Someone must still decide what is worth predicting, which errors are acceptable, which proxies are defensible, and which findings survive contact with the field. Machine learning is best understood as a set of instruments with unusual sensitivity and unusual failure modes. The researchers who benefit most treat it the way good epidemiologists treated early statistics: as a lens that must itself be checked against reality. In the 2013 parable of flu prediction, the data pipeline was the instrument, the instrument drifted, and the discipline that noticed was human [4].

The methods section of a paper is no longer a formality. It is where the revolution actually happened.

## References

1. Kleinberg, Ludwig & Mullainathan (2015). *Prediction Policy Problems*. American Economic Review 105(5). DOI: 10.1257/aer.p20151023
2. Kleinberg, Lakkaraju, Leskovec, Ludwig & Mullainathan (2018). *Human Decisions and Machine Predictions*. Quarterly Journal of Economics 133(1). DOI: 10.1093/qje/qjx032
3. Mullainathan & Spiess (2017). *Machine Learning: An Applied Econometric Approach*. Journal of Economic Perspectives 31(2). DOI: 10.1257/jep.31.2.87
4. Lazer, Kennedy, King & Vespignani (2014). *The Parable of Google Flu: Traps in Big Data Analysis*. Science 343(6176). DOI: 10.1126/science.1248506
5. Obermeyer, Powers, Vogeli & Mullainathan (2019). *Dissecting racial bias in an algorithm used to manage the health of populations*. Science 366(6464). DOI: 10.1126/science.aax2342
6. Grimmer & Stewart (2013). *Text as Data: The Promise and Pitfalls of Automatic Content Analysis Methods for Political Texts*. Political Analysis 21(3). DOI: 10.1093/pan/mps028

## AI disclosure

Bài viết này được nghiên cứu và biên tập có sự hỗ trợ của AI (pipeline The Source: retrieval nguồn thật → trích dẫn đối chiếu → 3 reviewer chấm mù theo rubric 10 điểm), nội dung do Tổng biên tập duyệt và chịu trách nhiệm. Không có trích dẫn nào được tạo ra mà chưa kiểm DOI sống và tình trạng rút hồi.

## Nền tảng nghiên cứu (Research Appendix)

**Thư mục chú giải**
- Kleinberg et al. (2015) — nền móng khái niệm "prediction policy problems": định khung hàng loạt bài toán chính sách mà giá trị nằm ở dự báo, mở đường cho ML trong chính sách công.
- Kleinberg et al. (2018) — bằng chứng lớn nhất về "vùng mờ" trong quyết định nhân sự/pretrial: mô hình bổ trợ quyết định con người ở dải rủi ro biên.
- Mullainathan & Spiess (2017) — bản đồ kỹ thuật cho nhà kinh tế lượng: regularisation, validation, và out-of-sample là tiêu chí vàng.
- Lazer et al. (2014) — "parable" kinh điển về bẫy big data: auto-correlation giữa đường ống dữ liệu và hành vi xã hội.
- Obermeyer et al. (2019) — nghiên cứu định hình ngành về proxy bias: chi tiêu y tế làm proxy cho nhu cầu sức khoẻ.
- Grimmer & Stewart (2013) — cẩm nang text-as-data với nguyên tắc "validate everything".

**Dataset / metric / phương pháp** — bail study: decisions ~100k+ NYC; health algorithm: ~200M người/năm trên Colonial Medical System-like claims; GFT: 45 search terms trên hàng trăm tỷ query; text-as-data: validation bằng human coding.

**Câu hỏi mở kiểm chứng được**
1. Ở đâu trong quy trình ra quyết định thì "ML + con người" thắng tuyệt đối cả hai chạy riêng — và ngưỡng cutoff nào tối ưu?
2. Proxy bias có bị phát hiện tự động được không: có thể xây "kiểm định proxy" chuẩn hoá như kiểm định vững không?
3. Hiệu ứng GFT-style drift có đo được trước bằng canh gác dữ liệu thời gian thực không?
4. Text-as-data với LLM generation thay đổi độ tin cậy validation ra sao?
`

export const PILOT_CLAIMS: { citationNo: number; claimText: string; roleInArg: string }[] = [
  {
    citationNo: 1,
    claimText: "Prediction policy problems: nhiều bài toán chính sách trả giá bằng chất lượng dự báo, không cần quan hệ nhân quả — khái niệm nền cho ML trong chính sách.",
    roleInArg: "Luận điểm trung tâm: dự báo trở thành đầu ra nghiên cứu hạng nhất",
  },
  {
    citationNo: 2,
    claimText: "Nghiên cứu pretrial lớn cho thấy: kết hợp dự báo ML với quyết định thẩm phán ở dải rủi ro biên có thể giảm thất bại ra hầu hoặc giảm số ngày giam giữ.",
    roleInArg: "Bằng chứng 'bổ trợ — không thay thế' trong phân công lao động",
  },
  {
    citationNo: 3,
    claimText: "Giá trị ML với nhà kinh tế lượng: regularisation cho khớp dạng phi tuyến ở đa biến, và văn hoá validation out-of-sample.",
    roleInArg: "Định nghĩa chính xác đóng góp kỹ thuật",
  },
  {
    citationNo: 4,
    claimText: "Google Flu Trends mùa 2012–2013 ước lượng vượt thực tế hầu hết các tuần, có lúc gấp đôi số liệu CDC — thất bại phương pháp học của big data.",
    roleInArg: "Ca cảnh báo kinh điển về drift và auto-correlation",
  },
  {
    citationNo: 5,
    claimText: "Thuật toán sức khoẻ dùng chi tiêu làm proxy nhu cầu khiến bệnh nhân da đen ít được đánh dấu chăm sóc thêm trên ~200 triệu người/năm.",
    roleInArg: "Chứng minh bias đi vào qua lựa chọn proxy",
  },
  {
    citationNo: 6,
    claimText: "Text-as-data chỉ tin được khi validate bằng human coding — output phân loại không tự diễn giải được.",
    roleInArg: "Chốt lại kỷ luật phương pháp cho bằng chứng văn bản",
  },
]
