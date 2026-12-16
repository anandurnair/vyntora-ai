import "@fontsource-variable/inter";
import "./style.css";
export const metadata = { title: "Vyntora | Sales overview" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('vyntora-theme')==='light')document.documentElement.dataset.theme='light'}catch{}",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
