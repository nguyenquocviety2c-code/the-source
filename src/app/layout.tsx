import type { Metadata } from "next"
import { Be_Vietnam_Pro, Lora } from "next/font/google"
import "./globals.css"
import { Toaster } from "@/components/ui/toaster"
import { ThemeProvider } from "@/components/theme-provider"

const sans = Be_Vietnam_Pro({
  variable: "--font-sans",
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700", "800"],
})

const serif = Lora({
  variable: "--font-serif",
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
})

export const metadata: Metadata = {
  title: "The Source — Research, Verified",
  description:
    "Viện nghiên cứu một người + lực lượng agent: pipeline công khai bài viết ML × Xã hội — retrieval nguồn thật, kiểm DOI, ban biên tập chấm mù, TB duyệt 3 cổng.",
  keywords: ["research", "machine learning", "social science", "The Source"],
  icons: { icon: "/logo.png" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        {/* Chống màn hình trắng khi dev server recompile làm chunk cũ 404:
            bắt lỗi tải SCRIPT/LINK → tự reload 1 lần mỗi phiên */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var k='ts_chunk_reload';window.addEventListener('error',function(e){var t=e.target&&e.target.tagName;if((t==='SCRIPT'||t==='LINK')&&!sessionStorage.getItem(k)){sessionStorage.setItem(k,'1');setTimeout(function(){location.reload();},150);}},true);}catch(_){}})();`,
          }}
        />
      </head>
      <body className={`${sans.variable} ${serif.variable} antialiased bg-background text-foreground font-sans`}>
        <noscript>Ứng dụng The Source cần JavaScript. Vui lòng bật JavaScript trong trình duyệt.</noscript>
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
