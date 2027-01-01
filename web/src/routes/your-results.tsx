import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { Result } from "../components/result.tsx";
import { Button, Card, CardTitle, ErrorNote, PageTitle, secondaryButton, Select } from "../components/ui.tsx";
import { scoreCsv, SET_NAMES, type SetId } from "../lib/api.ts";
import { SET_IDS } from "./test.tsx";

const Code = ({ children }: { children: string }) => <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[12px]">{children}</code>;

export function YourResultsPage() {
  const [set, setSet] = useState<SetId>("practice");
  const [text, setText] = useState("");
  const [fileError, setFileError] = useState("");
  const [dragging, setDragging] = useState(false);
  const score = useMutation({ mutationFn: () => scoreCsv(set, text) });
  const fileInput = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const errorId = useId();
  const error = fileError || score.error?.message;

  useEffect(() => {
    if (!score.data) return;
    // Focusing alone would centre this tall block and hide the headline.
    results.current?.focus({ preventScroll: true });
    results.current?.scrollIntoView();
  }, [score.data]);

  const change = (value: string) => {
    setText(value);
    setFileError("");
    score.reset();
  };
  const read = (file?: File) => file?.text().then(change, () => setFileError("That file could not be read."));
  const drop = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    setDragging(false);
    read(e.dataTransfer.files[0]);
  };

  return (
    <>
      <PageTitle title="Score your own matcher">Run your matcher on the same records and see where it goes wrong.</PageTitle>
      <div className="space-y-4">
        <Card>
          <CardTitle>1. Get the records</CardTitle>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <Select label="Records" value={set} onChange={(v) => (setSet(v), score.reset())} options={SET_IDS.map((id) => ({ value: id, label: SET_NAMES[id] }))} />
            <a className={`${secondaryButton} sm:h-10`} href={`/api/sets/${set}/records.csv`} download><DownloadSimpleIcon size={16} aria-hidden /> Download CSV</a>
          </div>
        </Card>
        <Card>
          <CardTitle>2. Match them</CardTitle>
          <p className="mt-2 max-w-[65ch]">
            Match them with your own tool, then bring back three columns: <Code>record_id</Code>, <Code>person_id</Code>, <Code>company_id</Code>. Records with the same id are one person or one company. The ids can be anything.
          </p>
          <p className="caption mt-1">Leave an id empty when a record matches nothing. Other columns are ignored.</p>
        </Card>
        <Card>
          <CardTitle>3. Score the answer</CardTitle>
          <div onDragOver={(e) => (e.preventDefault(), setDragging(true))} onDragLeave={() => setDragging(false)} onDrop={drop}
            className={`mt-4 rounded-lg border border-dashed p-3 ${dragging ? "border-ring bg-accent" : "border-input"}`}>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <Button second onClick={() => fileInput.current?.click()}>Choose a file</Button>
              <span className="text-muted-foreground">or drop it here, or paste the text below.</span>
              <input ref={fileInput} type="file" accept=".csv,.tsv,.txt,text/csv" aria-label="Answer file" tabIndex={-1} className="sr-only" onChange={(e) => (read(e.target.files?.[0]), (e.target.value = ""))} />
            </div>
            <textarea value={text} onChange={(e) => change(e.target.value)} rows={8} spellCheck={false} aria-label="Your answer as CSV" aria-invalid={!!error} aria-describedby={error ? errorId : undefined}
              placeholder={"record_id,person_id,company_id\n101,p1,c1"}
              className="block w-full rounded-lg border border-input bg-background p-3 font-mono text-[12.5px] leading-5 placeholder:text-muted-foreground" />
          </div>
          {error && <div id={errorId} className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
          <Button className="mt-4" disabled={score.isPending} onClick={() => score.mutate()}>{score.isPending ? "Scoring…" : "Score it"}</Button>
        </Card>
      </div>
      {score.data && (
        <div ref={results} tabIndex={-1} className="mt-10 scroll-mt-6 outline-none">
          <Result result={score.data} noReview />
        </div>
      )}
    </>
  );
}
