import { memo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { heightOf, VirtualList, type VirtualListHandle } from "../src";
import { type MarkdownNode, markdownSample } from "../src/markdown";
import { type Answer, answers } from "./answers";

const plugins = [remarkGfm];
const parser = unified().use(remarkParse).use(plugins);

const components: Components = {
  table: ({ children }) => (
    <div className="table">
      <table>{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th>
      <div>{children}</div>
    </th>
  ),
  td: ({ children }) => (
    <td>
      <div>{children}</div>
    </td>
  ),
};

const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="answer">
      <ReactMarkdown remarkPlugins={plugins} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
});

const samples = {
  answer: markdownSample({
    draw: (text) => <Markdown text={text} />,
    parse: (text) => parser.parse(text).children as readonly MarkdownNode[],
  }),
};

/** `?count=50000` for more of them. */
const count = Number(new URLSearchParams(location.search).get("count") ?? 10_000);
const all = answers(count);
const FIRST = 500;

/** Works out how high the answers are, then draws the first of them, and says how the two compare. */
function Comparison({ width, onDone }: { width: number; onDone: (says: string) => void }) {
  const [shown, setShown] = useState<readonly Answer[]>([]);
  const sample = useRef<HTMLDivElement>(null);
  const drawn = useRef<HTMLDivElement>(null);
  const compare = (): void => {
    const by = samples.answer.read(sample.current!.firstElementChild as HTMLElement);
    const began = performance.now();
    const told = all.map((one) => by(one.text));
    const worked = performance.now() - began;
    const from = performance.now();
    flushSync(() => setShown(all.slice(0, FIRST)));
    const real = [...drawn.current!.children].map((el) => heightOf(el));
    const drew = performance.now() - from;
    flushSync(() => setShown([]));
    const known = real.filter((_, i) => told[i] !== undefined);
    const wrong = real.flatMap((px, i) => (told[i] !== undefined && Math.abs(told[i] - px) >= 0.5 ? [i] : []));
    onDone(
      `${all.length} heights worked out in ${Math.round(worked)} ms. ` +
        `The first ${FIRST} took ${Math.round(drew)} ms to draw: ${known.length} were known before, ` +
        `${known.length - wrong.length} of them right${wrong.length > 0 ? `, wrong: ${wrong.slice(0, 10).join(", ")}` : ""}.`,
    );
  };
  return (
    <>
      <button onClick={compare}>Compare</button>
      <div style={{ position: "absolute", width, height: 0, overflow: "hidden", visibility: "hidden" }}>
        <div ref={sample}>
          <div style={{ display: "flow-root" }}>{samples.answer.node}</div>
        </div>
        <div ref={drawn}>
          {shown.map((one) => (
            <div key={one.id} style={{ display: "flow-root" }}>
              <Markdown text={one.text} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function App() {
  const list = useRef<VirtualListHandle>(null);
  const area = useRef<HTMLDivElement>(null);
  const [says, setSays] = useState("");
  return (
    <div className="page">
      <div className="bar">
        <button onClick={() => list.current?.scrollTo(0, { align: "start" })}>First</button>
        <button onClick={() => list.current?.scrollTo(Math.floor(count / 2), { align: "start" })}>Middle</button>
        <button onClick={() => list.current?.scrollToEnd()}>Last</button>
        <Comparison
          width={area.current?.clientWidth ?? Math.min(innerWidth, document.body.clientWidth)}
          onDone={setSays}
        />
        <output>{says}</output>
      </div>
      <div className="area" ref={area}>
        <VirtualList ref={list} items={all} samples={samples} height={(one, _, by) => by.answer(one.text)} anchor="end">
          {(one) => <Markdown text={one.text} />}
        </VirtualList>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
