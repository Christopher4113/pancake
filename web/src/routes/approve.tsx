import type { ReactNode } from "react";
import { ChartBarIcon, ListMagnifyingGlassIcon, LockSimpleIcon, PaperPlaneTiltIcon, RobotIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { Button, ErrorNote, Mark } from "../components/ui.tsx";
import { answerApproval, approvalQuery, HOW_NAMES } from "../lib/api.ts";

const CAN = [
  { Icon: ListMagnifyingGlassIcon, text: "Read the made-up records", tone: "bg-info-soft text-info" },
  { Icon: PaperPlaneTiltIcon, text: "Send in answers", tone: "bg-purple-soft text-purple" },
  { Icon: ChartBarIcon, text: "See its own score", tone: "bg-good-soft text-good" },
];

export function ApprovePage(): ReactNode {
  const { request } = getRouteApi("/connect/approve").useSearch();
  const { data, error, isPending } = useQuery(approvalQuery(request));
  const answer = useMutation({
    mutationFn: (allow: boolean) => answerApproval(request, allow),
    onSuccess: ({ redirectTo }) => window.location.assign(redirectTo),
  });

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-4 overflow-hidden bg-background p-4">
      <div aria-hidden className="absolute inset-0">
        <span className="blob top-[-10%] left-[-5%] size-[420px] bg-[#f8c9a4]" />
        <span className="blob top-[20%] right-[-8%] size-[460px] bg-[#ec7ba0]" />
        <span className="blob bottom-[-20%] left-[25%] size-[520px] bg-[#9f88e9]" />
      </div>
      <div className="relative grid w-full max-w-[1040px] overflow-hidden rounded-[28px] border border-border md:h-[640px] md:grid-cols-2">
        <section className="flex min-w-0 flex-col justify-center bg-card p-6 sm:p-12">
          <div className="mb-6 flex size-11 items-center justify-center rounded-[14px] bg-purple-soft text-purple"><Mark size={24} /></div>
          {isPending && <p className="text-muted-foreground">Loading the request…</p>}
          {error && (
            <>
              <h1 className="mb-4 text-[30px] leading-[1.15] font-medium">This request can't be used</h1>
              <ErrorNote>{error.message}</ErrorNote>
            </>
          )}
          {data && answer.data && (
            <div role="status">
              <h1 className="text-[30px] leading-[1.15] font-medium">{answer.variables ? "Access allowed" : "Cancelled"}</h1>
              <p className="mt-4 break-words">You can go back to {data.client}.</p>
            </div>
          )}
          {data && !answer.data && (
            <>
              <h1 className="text-[30px] leading-[1.15] font-medium [overflow-wrap:anywhere]">Connect {data.client} to Match check?</h1>
              <p className="caption mt-2">This name was given by the app and is not checked.</p>
              <p className="mt-4">It can read the made-up records and send in answers. It can't read the answer key or change anything else.</p>
              <dl className="caption mt-5 space-y-1 [overflow-wrap:anywhere]">
                <div><dt className="inline">It will return to </dt><dd className="inline text-foreground">{data.returnsTo}</dd></div>
                <div><dt className="inline">Identified by: </dt><dd className="inline text-foreground">{HOW_NAMES[data.how]}</dd></div>
              </dl>
              {answer.error && <div className="mt-4"><ErrorNote>{answer.error.message}</ErrorNote></div>}
              <div className="mt-8 flex gap-3">
                <Button disabled={answer.isPending} onClick={() => answer.mutate(true)}>Allow access</Button>
                <Button second disabled={answer.isPending} onClick={() => answer.mutate(false)}>Cancel</Button>
              </div>
            </>
          )}
        </section>
        <section className="flex min-w-0 flex-col items-center justify-center gap-10 bg-plum-panel p-6 sm:p-12">
          <div aria-hidden className="flex items-center">
            <div className="flex size-[68px] items-center justify-center rounded-[20px] bg-[#f8e5d4] text-[#2c002a]"><RobotIcon size={34} /></div>
            <div className="relative w-24 border-t-2 border-dashed border-foreground/35">
              <span className="absolute top-1/2 left-1/2 flex size-7 -translate-1/2 items-center justify-center rounded-full bg-plum-panel"><LockSimpleIcon size={16} weight="fill" /></span>
            </div>
            <div className="flex size-[68px] items-center justify-center rounded-[20px] bg-purple text-[#171b21]"><Mark size={36} /></div>
          </div>
          <div className="w-full max-w-[340px] rounded-xl border border-border bg-card p-4">
            <h2 className="small-label mb-3">What it can do</h2>
            <ul className="space-y-3">
              {CAN.map(({ Icon, text, tone }) => (
                <li key={text} className="flex items-center gap-3 font-medium">
                  <span className={`flex size-[30px] shrink-0 items-center justify-center rounded-[9px] ${tone}`}><Icon size={17} aria-hidden /></span>{text}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
      <p className="caption relative">Unofficial prototype. Not affiliated with Pancake.</p>
    </main>
  );
}
