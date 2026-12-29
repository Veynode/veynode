import { Symbols } from "../parts/Symbols";
import { Across } from "./Across";
import { Away } from "./Away";
import { Belt } from "./Belt";
import { Bench } from "./Bench";
import { Computers } from "./Computers";
import { Desktop } from "./Desktop";
import { End, Footer } from "./End";
import { Further } from "./Further";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { Questions } from "./Questions";

/** Nothing here has a state, and React is not in the browser at all: see client.ts. */
export function Home() {
  return (
    <>
      <Symbols />
      <div id="fly" aria-hidden="true" />
      <Header />
      <main>
        <Hero />
        <Desktop />
        <Computers />
        <Across />
        <Bench />
        <Away />
        <Belt />
        <Further />
        <Questions />
        <End />
      </main>
      <Footer />
    </>
  );
}
