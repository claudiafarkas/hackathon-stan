import type { ReactNode } from "react";

export function HomeScreen({ header, graph }: { header: ReactNode; graph: ReactNode }) {
  return <>
    {header}
    <main className="relative flex min-h-0 flex-1 flex-col">
      <section aria-label="Graph" className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div aria-hidden className="atmosphere-cloud pointer-events-none -left-24 top-6 h-80 w-[30rem]" />
        <div aria-hidden className="atmosphere-cloud pointer-events-none left-[24%] top-[34%] h-72 w-[34rem] bg-[#8b8b92]/[0.13]" />
        <div aria-hidden className="atmosphere-cloud pointer-events-none -bottom-20 left-[4%] h-80 w-[28rem] bg-[#a4a4aa]/[0.14]" />
        <div aria-hidden className="atmosphere-cloud pointer-events-none right-[5%] top-10 h-64 w-[26rem] bg-[#77777e]/[0.12]" />
        <div className="relative flex h-full min-h-0 w-full flex-1 flex-col px-3 py-2 sm:px-4 [@media(min-height:640px)]:sm:px-8 [@media(min-height:640px)]:sm:py-5">{graph}</div>
      </section>
    </main>
  </>;
}
